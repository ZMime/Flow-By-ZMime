import { createHmac } from "node:crypto";
import { z } from "zod";
import { digest } from "../../packages/auth";
import type { Bindings } from "./service";

const endpoint = z.url().refine((value) => {
  const u = new URL(value);
  return u.protocol === "https:" && !u.username && !u.password && !u.hash;
});
const destinations = z.strictObject({
  webhook: z
    .strictObject({ url: endpoint, secret: z.string().regex(/^[a-f0-9]{64}$/) })
    .optional(),
  email: z
    .strictObject({
      url: endpoint,
      token: z
        .string()
        .min(16)
        .max(1024)
        .regex(/^[!-~]+$/),
      from: z.email(),
      to: z.email(),
    })
    .optional(),
});
type Channel = "webhook" | "email";
type Targets = z.infer<typeof destinations>;
export function configured(raw: string | undefined, site: string): Targets {
  if (!raw) return {};
  try {
    const input = JSON.parse(raw);
    if (!Object.hasOwn(input, site)) return {};
    return destinations.parse(input[site]);
  } catch {
    return {};
  }
}
function fingerprint(target: NonNullable<Targets[Channel]>) {
  return digest(
    JSON.stringify([
      target.url,
      "to" in target ? target.to : null,
      "from" in target ? target.from : null,
    ]),
  );
}
export function enqueue(
  env: Bindings,
  site: string,
  submission: string,
  now: number,
) {
  const targets = configured(env.FLOW_FORM_DELIVERY, site);
  return (["webhook", "email"] as const).flatMap((channel) => {
    const target = targets[channel];
    return target
      ? [
          env.DB.prepare(
            "INSERT INTO form_delivery(site,submission,channel,destination,due) VALUES(?,?,?,?,?)",
          ).bind(site, submission, channel, fingerprint(target), now),
        ]
      : [];
  });
}
type Job = {
  site: string;
  submission: string;
  channel: Channel;
  destination: string;
  attempts: number;
  submitted: number;
  page: string;
  block: string;
  release: string;
};
export async function deliver(
  env: Bindings,
  now: number,
  send: typeof fetch = fetch,
) {
  const jobs = await env.DB.prepare(
    `SELECT d.site,d.submission,d.channel,d.destination,d.attempts,f.submitted,f.page,f.block,f.release
FROM form_delivery d JOIN form_submissions f ON f.site=d.site AND f.id=d.submission
JOIN sites s ON s.id=d.site WHERE d.state='pending' AND d.due<=? AND s.archived=0 ORDER BY d.due LIMIT 8`,
  )
    .bind(now)
    .all<Job>();
  await Promise.all(
    jobs.results.map(async (job) => {
      const {
        site,
        submission,
        channel,
        attempts,
        submitted,
        page,
        block,
        release,
      } = job;
      const claim = await env.DB.prepare(
        `UPDATE form_delivery SET attempts=attempts+1,due=? WHERE site=? AND submission=? AND channel=? AND attempts=? AND state='pending' AND due<=?`,
      )
        .bind(now + 120000, site, submission, channel, attempts, now)
        .run();
      if (!claim.meta.changes) return;
      const target = configured(env.FLOW_FORM_DELIVERY, site)[channel];
      let state = "cancelled";
      if (attempts >= 5) state = "failed";
      else if (target && fingerprint(target) === job.destination) {
        const event = {
          type: "form.submitted",
          site,
          submission,
          submitted,
          page,
          block,
          release,
        };
        const headers = new Headers({
          "Content-Type": "application/json",
          "Idempotency-Key": site + "-" + submission + "-" + channel,
        });
        let body = JSON.stringify(event);
        if ("secret" in target) {
          headers.set("X-Flow-Timestamp", String(now));
          headers.set(
            "X-Flow-Signature",
            "sha256=" +
              createHmac("sha256", Buffer.from(target.secret, "hex"))
                .update(now + "." + body)
                .digest("hex"),
          );
        } else {
          headers.set("Authorization", "Bearer " + target.token);
          body = JSON.stringify({
            from: target.from,
            to: [target.to],
            subject: "New Flow form submission",
            text:
              "Open the Flow inbox for site " +
              site +
              " to review submission " +
              submission +
              ".",
          });
        }
        state = attempts >= 4 ? "failed" : "pending";
        try {
          const response = await send(target.url, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(8000),
            headers,
            body,
          });
          if (response.ok) state = "sent";
          await response.body?.cancel();
        } catch {
          /* Response bodies and provider errors can contain secrets. */
        }
      }
      await env.DB.prepare(
        "UPDATE form_delivery SET state=?,due=? WHERE site=? AND submission=? AND channel=? AND attempts=?",
      )
        .bind(
          state,
          now + 300000 * 2 ** attempts,
          site,
          submission,
          channel,
          attempts + 1,
        )
        .run();
    }),
  );
}

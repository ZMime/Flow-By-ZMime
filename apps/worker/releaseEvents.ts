import { createHmac } from "node:crypto";
import { digest } from "../../packages/auth";
import { configured } from "./delivery";
import type { Bindings } from "./service";
import type { Registry } from "../../packages/sdk/extensions";

export function queueRelease(
  env: Bindings,
  plugins: Registry,
  site: string,
  release: string,
  now: number,
) {
  const target = configured(env.FLOW_RELEASE_WEBHOOKS, site).webhook;
  if (
    !target ||
    !plugins.items.some((entry) => entry.enabled && entry.manifest.webhook)
  )
    return [];
  return [
    env.DB.prepare(
      "INSERT INTO release_events(site,release,version,destination,due) VALUES(?,?,?,?,?)",
    ).bind(site, release, plugins.version, digest(target.url), now),
  ];
}
type EventRow = {
  site: string;
  release: string;
  attempts: number;
  destination: string;
  version: number;
  current: number;
  created: number;
};
export async function sendReleases(
  env: Bindings,
  now: number,
  send: typeof fetch = fetch,
) {
  const jobs = await env.DB.prepare(
    `SELECT e.site,e.release,e.attempts,e.destination,e.version,x.version AS current,r.created
 FROM release_events e JOIN releases r ON r.site=e.site AND r.id=e.release
 JOIN sites s ON s.id=e.site LEFT JOIN site_extensions x ON x.site=e.site
 WHERE e.state='pending' AND e.due<=? AND s.archived=0 ORDER BY e.due LIMIT 6`,
  )
    .bind(now)
    .all<EventRow>();
  await Promise.all(
    jobs.results.map(async (job) => {
      const { site, release, attempts, version, created } = job;
      const target = configured(env.FLOW_RELEASE_WEBHOOKS, site).webhook;
      if (
        !target ||
        digest(target.url) !== job.destination ||
        job.current !== version ||
        attempts >= 5
      ) {
        await env.DB.prepare(
          "UPDATE release_events SET state=? WHERE site=? AND release=? AND attempts=? AND state='pending'",
        )
          .bind(attempts >= 5 ? "failed" : "cancelled", site, release, attempts)
          .run();
        return;
      }
      const claim = await env.DB.prepare(
        `UPDATE release_events SET attempts=attempts+1,due=? WHERE site=? AND release=? AND attempts=? AND state='pending' AND due<=?
 AND EXISTS(SELECT 1 FROM site_extensions x JOIN sites s ON s.id=x.site WHERE x.site=release_events.site AND s.archived=0 AND x.version=release_events.version)`,
      )
        .bind(now + 120000, site, release, attempts, now)
        .run();
      if (!claim.meta.changes) return;
      const body = JSON.stringify({
        type: "release.built",
        site,
        release,
        created,
      });
      const signature = createHmac("sha256", Buffer.from(target.secret, "hex"))
        .update(now + "." + body)
        .digest("hex");
      let state = attempts >= 4 ? "failed" : "pending";
      try {
        const res = await send(target.url, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          body,
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": site + "-" + release,
            "X-Flow-Timestamp": String(now),
            "X-Flow-Signature": "sha256=" + signature,
          },
        });
        if (res.ok) state = "sent";
        await res.body?.cancel();
      } catch {
        /* Keep provider responses private. */
      }
      await env.DB.prepare(
        "UPDATE release_events SET state=?,due=? WHERE site=? AND release=? AND attempts=? AND state='pending'",
      )
        .bind(state, now + 300000 * 2 ** attempts, site, release, attempts + 1)
        .run();
    }),
  );
}

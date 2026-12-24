import { createHash } from "node:crypto";
import { z } from "zod";

export type DomainIdentity = { admin: string; site: string; host: string };
const day = 86400000;
export function challenge(
  { admin, site, host }: DomainIdentity,
  now = Date.now(),
) {
  const epoch = Math.floor(now / day);
  const name = "_flow-verification." + host;
  if (
    name.length > 253 ||
    !z.uuid().safeParse(site).success ||
    !admin ||
    host === admin ||
    host === "workers.dev" ||
    host.endsWith(".workers.dev") ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)
  )
    throw Error("Use a valid custom hostname for DNS verification.");
  const token = createHash("sha256")
    .update(
      JSON.stringify(["flow-dns-v1", admin.toLowerCase(), site, host, epoch]),
    )
    .digest("hex");
  return {
    name,
    value: "flow-site-verification=" + token,
    expires: (epoch + 2) * day,
  };
}
export function provesControl(
  identity: DomainIdentity,
  records: string[],
  now = Date.now(),
) {
  return [now, now - day].some((instant) =>
    records.includes(challenge(identity, instant).value),
  );
}
const answer = z.object({
  Status: z.number(),
  TC: z.literal(false),
  Question: z
    .array(z.object({ name: z.string(), type: z.literal(16) }))
    .length(1),
  Answer: z
    .array(
      z.object({ name: z.string(), type: z.int(), data: z.string().max(4096) }),
    )
    .max(128)
    .optional(),
});
const normalize = (name: string) => name.toLowerCase().replace(/\.$/, "");
// Only user-initiated lookups. Return no unrelated TXT records to clients.
export async function checkControl(
  identity: DomainIdentity,
  send: typeof fetch = fetch,
  now = Date.now(),
) {
  const { name } = challenge(identity, now);
  const url = new URL("https://cloudflare-dns.com/dns-query");
  url.searchParams.set("name", name);
  url.searchParams.set("type", "TXT");
  try {
    const response = await send(url.toString(), {
      headers: { Accept: "application/dns-json" },
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return "unavailable";
    const result = answer.parse(await response.json());
    if (normalize(result.Question[0].name) !== name) return "unavailable";
    if (result.Status === 3) return "pending";
    if (result.Status !== 0) return "unavailable";
    const values: string[] = [];
    for (const record of result.Answer ?? []) {
      if (record.type !== 16 || normalize(record.name) !== name)
        return "unavailable";
      const parts = record.data.match(/"[-a-z0-9=]*"/g);
      if (parts?.join(" ") === record.data)
        values.push(parts.map((p) => p.slice(1, -1)).join(""));
      else values.push(record.data);
    }
    return provesControl(identity, values, now) ? "verified" : "pending";
  } catch {
    return "unavailable";
  }
}

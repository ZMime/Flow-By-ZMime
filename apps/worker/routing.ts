import { z } from "zod";
export const host = z
  .string()
  .min(3)
  .max(253)
  .regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
  );
export function routing(raw: string | undefined, admin?: string) {
  const map = z.record(host, z.uuid()).parse(JSON.parse(raw || "{}"));
  // Neither a validated hostname nor its UUID can contain a colon. JSON.parse
  // silently overwrites duplicate keys, including equivalent Unicode escapes.
  if (raw && raw.split(":").length - 1 !== Object.keys(map).length)
    throw Error("Configure each website hostname only once.");
  if (admin && Object.hasOwn(map, admin.toLowerCase()))
    throw Error("Admin hostname cannot serve a site.");
  return map;
}

export function reviewHosts(
  raw: string | undefined,
  map: Record<string, string>,
): Record<string, "preview" | "staging"> {
  if (!raw) return {};
  const modes = z
    .record(host, z.enum(["preview", "staging"]))
    .parse(JSON.parse(raw));
  if (raw.split(":").length - 1 !== Object.keys(modes).length)
    throw Error("Configure each review hostname once.");
  const reserved = new Set<string>();
  for (const h of Object.keys(modes)) {
    if (!Object.hasOwn(map, h))
      throw Error("Review host missing from FLOW_DOMAINS.");
    reserved.add(map[h]);
  }
  for (const [h, id] of Object.entries(map)) {
    if (reserved.has(id) && !Object.hasOwn(modes, h))
      throw Error(
        "Use a separate site for preview and staging. Mark all its hostnames as review hosts.",
      );
  }
  return modes;
}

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

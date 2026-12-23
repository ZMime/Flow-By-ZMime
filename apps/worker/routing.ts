import { z } from "zod";
const host = z
  .string()
  .min(3)
  .max(253)
  .regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
  );
export function routing(raw: string | undefined, admin?: string) {
  const map = z.record(host, z.uuid()).parse(JSON.parse(raw || "{}"));
  if (admin && Object.hasOwn(map, admin.toLowerCase()))
    throw Error("Admin hostname cannot serve a site.");
  return map;
}

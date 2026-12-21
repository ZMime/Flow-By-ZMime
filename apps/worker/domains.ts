import { z } from "zod";
import type { C } from "./service";
import { query } from "./service";
import { pointer } from "./releases";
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
export function domainMap(c: C) {
  return routing(c.env.FLOW_DOMAINS, c.env.FLOW_ADMIN_HOST);
}
export function siteURL(c: C, id: string) {
  const map = domainMap(c);
  const primary = Object.keys(map).find((h) => map[h] === id);
  return primary
    ? "https://" + primary + "/"
    : new URL(c.req.url).origin + "/s/" + id + "/";
}
export function aliasTarget(
  map: Record<string, string>,
  url: URL,
  enabled: boolean,
) {
  if (!enabled || !Object.hasOwn(map, url.host)) return;
  const primary = Object.keys(map).find((key) => map[key] === map[url.host]);
  if (!primary || primary === url.host) return;
  const dest = new URL("https://" + primary);
  dest.pathname = url.pathname;
  dest.search = url.search;
  return dest.href;
}
export async function domainStatus(c: C, id: string) {
  const names = Object.entries(domainMap(c))
    .filter(([, target]) => target === id)
    .map(([host], i) => ({
      host,
      role:
        i === 0
          ? "primary"
          : c.env.FLOW_ALIAS_REDIRECTS === "true"
            ? "redirect"
            : "alias",
    }));
  const object = await c.env.BUCKET.get(pointer(id));
  const active = object
    ? (await object.json<{ id: string | null }>()).id
    : null;
  const published = active
    ? await query(
        c,
        "SELECT base FROM releases WHERE site=? AND id=?",
        id,
        active,
      ).first<string>("base")
    : null;
  const expected = siteURL(c, id);
  const checks: string[] = [];
  if (!names.length)
    checks.push(
      "No custom domains configured. The temporary URL uses the admin origin.",
    );
  if (!active) checks.push("No release is active.");
  else if (published !== expected)
    checks.push(
      "Published canonical URLs differ from the configured primary. Review and republish before directing traffic here.",
    );
  return { names, expected, published, active, checks, dns: null, tls: null };
}

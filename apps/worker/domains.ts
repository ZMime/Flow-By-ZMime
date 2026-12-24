import { routing, reviewHosts } from "./routing";
import type { C } from "./service";
import { query } from "./service";
import { pointer } from "./releases";
export { routing } from "./routing";
export function domainMap(c: C) {
  return routing(c.env.FLOW_DOMAINS, c.env.FLOW_ADMIN_HOST);
}
export function reviewMap(c: C, map = domainMap(c)) {
  return reviewHosts(c.env.FLOW_REVIEW_HOSTS, map);
}
export function siteURL(c: C, id: string) {
  const map = domainMap(c);
  const primary = Object.keys(map).find((h) => map[h] === id);
  return primary
    ? "https://" + primary + "/"
    : new URL(c.req.url).origin + "/s/" + id + "/";
}
export function redirectsAlias(
  primary: string,
  host: string,
  mode: boolean | string | undefined,
) {
  return (
    primary !== host &&
    (mode === true ||
      mode === "true" ||
      (mode === "www" &&
        (host === "www." + primary || primary === "www." + host)))
  );
}
export function aliasTarget(
  map: Record<string, string>,
  url: URL,
  enabled: boolean | string | undefined,
) {
  if (!enabled || !Object.hasOwn(map, url.host)) return;
  const primary = Object.keys(map).find((key) => map[key] === map[url.host]);
  if (!primary || !redirectsAlias(primary, url.host, enabled)) return;
  const dest = new URL("https://" + primary);
  dest.pathname = url.pathname;
  dest.search = url.search;
  return dest.href;
}
export function httpsTarget(
  map: Record<string, string>,
  url: URL,
  method: string,
  mode?: string,
) {
  if (
    url.protocol !== "http:" ||
    !["GET", "HEAD"].includes(method) ||
    !Object.hasOwn(map, url.host)
  )
    return;
  const dest = new URL("https://" + url.host);
  dest.pathname = url.pathname;
  dest.search = url.search;
  return aliasTarget(map, dest, mode) ?? dest.href;
}
export async function domainStatus(c: C, id: string) {
  const map = domainMap(c),
    review = reviewMap(c, map);
  const names = Object.entries(map)
    .filter(([, target]) => target === id)
    .map(([host], i, entries) => ({
      host,
      role:
        review[host] ??
        (i === 0
          ? "primary"
          : redirectsAlias(entries[0][0], host, c.env.FLOW_ALIAS_REDIRECTS)
            ? "redirect"
            : "alias"),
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
  if (names.some((n) => review[n.host]))
    checks.push(
      "Public review site. Serve only approved releases. Indexing, form submissions and page analytics are disabled.",
    );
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

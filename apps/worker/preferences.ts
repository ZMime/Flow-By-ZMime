import { getCookie, setCookie } from "hono/cookie";
import { pagePath } from "../../packages/engine/paths";
import type { C } from "./service";

const name = (site: string) => "flow_analytics_" + site;
export function optedIn(c: C, site: string) {
  return getCookie(c, name(site)) === "yes";
}
export async function preferences(c: C, site: string, root: string) {
  const url = new URL(c.req.url);
  const path = url.searchParams.get("page") ?? "";
  if (!pagePath.safeParse(path).success) return c.notFound();
  c.header("Cache-Control", "private, no-store");
  c.header("Referrer-Policy", "same-origin");
  c.header("X-Robots-Tag", "noindex");
  c.header(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  );
  if (c.req.method === "POST") {
    if (c.req.header("Origin") !== url.origin)
      return c.text("Open preferences on this site.", 403);
    const size = Number(c.req.header("content-length"));
    if (
      !(size > 0 && size <= 32) ||
      c.req.header("content-type")?.split(";")[0] !==
        "application/x-www-form-urlencoded"
    )
      return c.text("Invalid preference.", 400);
    const choice = await c.req.text();
    if (choice !== "analytics=yes" && choice !== "analytics=no")
      return c.text("Invalid preference.", 400);
    const allow = choice === "analytics=yes";
    setCookie(c, name(site), allow ? "yes" : "", {
      httpOnly: true,
      path: root,
      secure: url.protocol === "https:",
      sameSite: "Lax",
      maxAge: allow ? 15552000 : 0,
    });
    return c.redirect(new URL(root + path, url.origin).href, 303);
  }
  return c.html(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy choices</title><main style="max-width:35rem;margin:10vh auto;padding:1rem;font:18px/1.6 system-ui"><h1>Privacy choices</h1><p>Analytics permission is ' +
      (optedIn(c, site) ? "on" : "off") +
      '.</p><p>Allow this site to count page views and form submissions, grouped by page, country, device, referring site and traffic source. Permission lasts 180 days in a first-party cookie. Declining removes it. We respect Do Not Track and Global Privacy Control.</p><p>Your choice does not affect form delivery.</p><form method="post"><button name="analytics" value="yes">Allow analytics</button> <button name="analytics" value="no">Decline analytics</button></form></main></html>',
  );
}

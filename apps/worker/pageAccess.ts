import { z } from "zod";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { password } from "../../packages/core";
import { hashPassword, verify } from "../../packages/auth";
import { escape } from "../../packages/engine/render";
import {
  access,
  login,
  query,
  fail,
  throttle,
  type App,
  type Bindings,
  type C,
} from "./service";

export const pageAccess = new Hono<App>();
const protection = z.discriminatedUnion("enabled", [
  z.strictObject({
    version: z.number().int().nonnegative(),
    enabled: z.literal(true),
    password,
  }),
  z.strictObject({
    version: z.number().int().nonnegative(),
    enabled: z.literal(false),
    confirm: z.literal(true),
  }),
]);
pageAccess.post("/pages/:page/access", async (c) => {
  const s = await access(c, "manage");
  const id = z.uuid().parse(c.req.param("page"));
  const input = protection.parse(await c.req.json());
  await throttle(c, "page-access:" + s.id, 20);
  const secret = input.enabled ? hashPassword(input.password) : null;
  const [result] = await c.env.DB.batch([
    query(
      c,
      `INSERT INTO page_access(site,page,version,enabled,password)
 SELECT site,id,1,?,? FROM pages WHERE site=? AND id=? AND archived=0
 AND EXISTS(SELECT 1 FROM sites s JOIN workspace_members w ON s.workspace=w.workspace WHERE s.id=? AND s.workspace=? AND s.archived=0 AND w.user=? AND w.role IN ('owner','admin'))
 AND (?=0 OR EXISTS(SELECT 1 FROM page_access WHERE site=? AND page=? AND version=?))
 ON CONFLICT(site,page) DO UPDATE SET enabled=excluded.enabled,password=excluded.password,version=page_access.version+1
 WHERE page_access.version=?`,
      Number(input.enabled),
      secret,
      s.id,
      id,
      s.id,
      s.workspace,
      login(c).id,
      input.version,
      s.id,
      id,
      input.version,
      input.version,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      login(c).id,
      "page.access." + (input.enabled ? "protected." : "public.") + id,
      s.workspace,
      s.id,
      Date.now(),
    ),
  ]);
  if (!result.meta.changes)
    fail(409, "Page access changed. Reload before saving.");
  return c.json({ version: input.version + 1, enabled: input.enabled });
});
export async function protectedPages(env: Bindings, site: string) {
  const rows = await env.DB.prepare(
    "SELECT page,version,password IS NOT NULL ready FROM page_access WHERE site=? AND enabled=1 ORDER BY page",
  )
    .bind(site)
    .all<{ page: string; version: number; ready: number }>();
  return new Map(rows.results.map((r) => [r.page, r]));
}
export function passwordForm(action: string) {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Protected page</title><style>body{font:1rem/1.6 system-ui;margin:12vh auto;max-width:26rem;padding:1rem;color:#232234}input,button{display:block;font:inherit;padding:.7rem;width:100%;box-sizing:border-box;border:1px solid #777;border-radius:.45rem}button{background:#4625b5;color:white;margin-top:1rem}</style></head><body><main><h1>Protected page</h1><form method="post" action="' +
    escape(action) +
    '"><label>Page password<input name="password" type="password" required maxlength="256" autocomplete="off"></label><button>Open page</button></form></main></body></html>'
  );
}
export async function unlock(
  c: C,
  site: string,
  release: string,
  page: string,
) {
  if (
    c.req.header("content-type")?.split(";")[0] !==
    "application/x-www-form-urlencoded"
  )
    return c.notFound();
  await throttle(c, "unlock:" + site + ":" + page, 10);
  const secret = await query(
    c,
    "SELECT password FROM page_access WHERE site=? AND page=? AND enabled=1",
    site,
    page,
  ).first<string>("password");
  if (!secret) return c.notFound();
  const raw = await c.req.text();
  const input = new URLSearchParams(raw).get("password");
  if (!input || input.length > 256 || !verify(input, secret))
    return c.text("Unable to open this page. Go back and try again.", 403);
  const obj = await c.env.BUCKET.get(
    "sites/" + site + "/releases/" + release + "/private/" + page + ".html",
  );
  if (!obj) return c.notFound();
  return new Response(obj.body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "sandbox; default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    },
  });
}
export const limitUnlock = bodyLimit({
  maxSize: 4096,
  onError: (c) => c.text("Request too large.", 413),
});

export function copyPageAccess(
  c: C,
  site: string,
  source: string,
  copy: string,
) {
  return query(
    c,
    "INSERT INTO page_access(site,page,version,enabled,password) SELECT site,?,1,1,NULL FROM page_access WHERE site=? AND page=? AND enabled=1 AND changes()=1",
    copy,
    site,
    source,
  );
}

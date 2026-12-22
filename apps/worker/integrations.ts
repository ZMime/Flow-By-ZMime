import { Hono } from "hono";
import { z } from "zod";
import { digest, token } from "../../packages/auth";
import { name } from "../../packages/core";
import {
  access,
  audit,
  fail,
  login,
  query,
  throttle,
  type App,
  type C,
} from "./service";
import { readPage, siteUsage } from "./content";
import { metrics } from "./analytics";
import { draft } from "../../packages/engine";
import { daily } from "../../packages/core/analytics";
import { spec } from "./openapi";

export const keys = new Hono<App>();
keys.get("/keys", async (c) => {
  const s = await access(c, "manage");
  return c.json(
    (
      await query(
        c,
        "SELECT k.id,k.label,CASE WHEN k.analytics_only=1 THEN 'analytics' ELSE k.scope END AS scope,k.expires FROM integration_keys k JOIN users u ON k.actor=u.id AND k.epoch=u.epoch WHERE k.site=? AND k.expires>? ORDER BY k.expires",
        s.id,
        Date.now(),
      ).all()
    ).results,
  );
});
keys.post("/keys", async (c) => {
  const s = await access(c, "manage");
  const data = z
    .strictObject({
      label: name,
      scope: z.enum(["drafts", "usage", "analytics"]),
      days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
    })
    .parse(await c.req.json());
  const secret =
      (data.scope === "analytics" ? "flow_reports_" : "flow_") + token(),
    id = crypto.randomUUID(),
    now = Date.now();
  const result = await query(
    c,
    `INSERT INTO integration_keys(id,site,actor,epoch,digest,label,scope,expires,analytics_only)
 SELECT ?,?,u.id,u.epoch,?,?,?,?,? FROM users u JOIN workspace_members w ON u.id=w.user
 WHERE u.id=? AND w.workspace=? AND w.role IN ('owner','admin')
 AND (SELECT count(*) FROM integration_keys k JOIN users x ON k.actor=x.id AND k.epoch=x.epoch WHERE k.site=? AND k.expires>?)<10`,
    id,
    s.id,
    digest(secret),
    data.label,
    data.scope === "analytics" ? "usage" : data.scope,
    now + data.days * 86400000,
    Number(data.scope === "analytics"),
    login(c).id,
    s.workspace,
    s.id,
    now,
  ).run();
  if (!result.meta.changes)
    fail(
      409,
      "Check workspace permissions or revoke an existing key. Maximum ten active keys.",
    );
  await audit(c, "key.created." + id, s.workspace, s.id).run();
  return c.json({ id, secret }, 201);
});
keys.post("/keys/:key/revoke", async (c) => {
  const s = await access(c, "manage"),
    id = z.uuid().parse(c.req.param("key"));
  const result = await query(
    c,
    "DELETE FROM integration_keys WHERE site=? AND id=?",
    s.id,
    id,
  ).run();
  if (!result.meta.changes) fail(404, "Key unavailable.");
  await audit(c, "key.revoked." + id, s.workspace, s.id).run();
  return c.json({ revoked: true });
});

export const external = new Hono<App>();
async function authorize(c: C, scope: "usage" | "drafts" | "analytics") {
  await throttle(c, "integration", 120);
  const raw = c.req.header("Authorization") ?? "";
  if (!/^Bearer flow_(reports_)?[0-9a-f]{64}$/.test(raw))
    fail(401, "A Flow API key is required.");
  const site = z.uuid().parse(c.req.param("id"));
  const valid = await query(
    c,
    `SELECT 1 FROM integration_keys k
 JOIN users u ON u.id=k.actor AND u.epoch=k.epoch
 JOIN sites s ON s.id=k.site AND s.archived=0
 JOIN workspace_members w ON w.user=u.id AND w.workspace=s.workspace AND w.role IN ('owner','admin')
 WHERE k.digest=? AND k.site=? AND (CASE WHEN k.analytics_only=1 THEN 'analytics' ELSE k.scope END)=? AND k.expires>?`,
    digest(raw.slice(7)),
    site,
    scope,
    Date.now(),
  ).first();
  if (!valid) fail(403, "Key unavailable or missing permission.");
  return site;
}
external.get("/openapi.json", (c) => c.json(spec));
external.get("/:id/analytics", async (c) => {
  const site = await authorize(c, "analytics");
  c.header("Cache-Control", "private, no-store");
  const { days, slug } = z
    .strictObject({
      days: z.coerce.number().int().min(1).max(30).default(7),
      slug: z.union([draft.shape.slug, z.literal("_archive")]).optional(),
    })
    .parse(c.req.query());
  const data = await metrics(c, site).report(
    days,
    slug === undefined ? undefined : "/" + slug,
  );
  if (!data.enabled) fail(409, "Analytics is disabled.");
  return c.json({ ...data, trend: daily(data) });
});
external.get("/:id/usage", async (c) =>
  c.json(await siteUsage(c, await authorize(c, "usage"))),
);
external.get("/:id/pages", async (c) => {
  const site = await authorize(c, "drafts");
  const { offset, limit, kind, sort } = z
    .strictObject({
      offset: z.coerce.number().int().min(0).max(100000).default(0),
      limit: z.coerce.number().int().min(1).max(50).default(25),
      kind: z.enum(["page", "post"]).optional(),
      sort: z.enum(["slug", "recent"]).default("slug"),
    })
    .parse(c.req.query());
  const rows = (
    await query(
      c,
      "SELECT id,title,slug,version,updated,kind FROM pages WHERE site=? AND archived=0 AND (? IS NULL OR kind=?) ORDER BY " +
        (sort === "recent" ? "updated DESC,id" : "slug,id") +
        " LIMIT ? OFFSET ?",
      site,
      kind ?? null,
      kind ?? null,
      limit + 1,
      offset,
    ).all()
  ).results;
  return c.json({
    items: rows.slice(0, limit),
    next: rows.length > limit ? offset + limit : null,
  });
});
external.get("/:id/pages/:page", async (c) => {
  const page = await readPage(
    c,
    await authorize(c, "drafts"),
    z.uuid().parse(c.req.param("page")),
  );
  if (page.archived) fail(404, "Draft unavailable.");
  return c.json(page);
});

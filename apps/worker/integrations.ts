import { archivePattern } from "../../packages/engine/blog";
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
import { checkAssets, readPage, siteUsage } from "./content";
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
        "SELECT k.id,k.label,CASE WHEN k.draft_write=1 THEN 'editor' WHEN k.analytics_only=1 THEN 'analytics' ELSE k.scope END AS scope,k.expires FROM integration_keys k JOIN users u ON k.actor=u.id AND k.epoch=u.epoch WHERE k.site=? AND k.expires>? ORDER BY k.expires",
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
      scope: z.enum(["drafts", "usage", "analytics", "editor"]),
      days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
    })
    .parse(await c.req.json());
  const secret =
      (data.scope === "editor"
        ? "flow_editor_"
        : data.scope === "analytics"
          ? "flow_reports_"
          : "flow_") + token(),
    id = crypto.randomUUID(),
    now = Date.now();
  const result = await query(
    c,
    `INSERT INTO integration_keys(id,site,actor,epoch,digest,label,scope,expires,analytics_only,draft_write)
 SELECT ?,?,u.id,u.epoch,?,?,?,?,?,? FROM users u JOIN workspace_members w ON u.id=w.user
 WHERE u.id=? AND w.workspace=? AND w.role IN ('owner','admin') AND EXISTS(SELECT 1 FROM sites s WHERE s.id=? AND s.workspace=w.workspace AND s.archived=0)
 AND (SELECT count(*) FROM integration_keys k JOIN users x ON k.actor=x.id AND k.epoch=x.epoch WHERE k.site=? AND k.expires>?)<10`,
    id,
    s.id,
    digest(secret),
    data.label,
    data.scope === "editor"
      ? "drafts"
      : data.scope === "analytics"
        ? "usage"
        : data.scope,
    now + data.days * 86400000,
    Number(data.scope === "analytics"),
    Number(data.scope === "editor"),
    login(c).id,
    s.workspace,
    s.id,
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
  if (!/^Bearer flow_(reports_|editor_)?[0-9a-f]{64}$/.test(raw))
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
      slug: z
        .union([draft.shape.slug, z.string().regex(archivePattern)])
        .optional(),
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

// This route uses a bearer key only. It is mounted before the cookie API.
const draftWrite = z.strictObject({
  draft,
  target: z
    .strictObject({ id: z.uuid(), version: z.number().int().positive() })
    .optional(),
  preview: z.boolean().default(true),
});
const writer = `SELECT k.id,k.actor FROM integration_keys k JOIN sites s ON k.site=s.id
 JOIN users u ON u.id=k.actor AND u.epoch=k.epoch
 JOIN workspace_members w ON w.user=k.actor AND w.workspace=s.workspace
 WHERE k.digest=? AND k.site=? AND k.draft_write=1 AND k.scope='drafts' AND k.analytics_only=0
 AND s.archived=0 AND w.role IN ('owner','admin') AND k.expires>?`;
export async function writeDraft(c: C) {
  await throttle(c, "integration", 120);
  const raw = c.req.header("Authorization") ?? "";
  if (!/^Bearer flow_(?:reports_|editor_)?[a-f0-9]{64}$/.test(raw))
    fail(401, "A Flow API key is required.");
  const site = z.uuid().parse(c.req.param("id")),
    secret = digest(raw.slice(7));
  const key = await query(c, writer, secret, site, Date.now()).first<{
    id: string;
    actor: string;
  }>();
  if (!key) fail(403, "A draft editor key for this site is required.");
  if (c.req.header("content-type")?.split(";")[0] !== "application/json")
    fail(400, "Send JSON.");
  const { draft: page, target, preview } = draftWrite.parse(await c.req.json());
  const fingerprint = digest(JSON.stringify({ page, target }));
  const request = preview
    ? null
    : z.uuid().parse(c.req.header("Idempotency-Key"));
  const lookup = () =>
    query(
      c,
      "SELECT page AS id,version,fingerprint FROM integration_writes WHERE credential=? AND request=?",
      key.id,
      request,
    );
  type Receipt = { id: string; version: number; fingerprint: string };
  function receipt(row: Receipt | null) {
    if (!row)
      fail(409, "The draft, key or site changed. Reload before saving.");
    if (row.fingerprint !== fingerprint)
      fail(409, "Use a new idempotency key for changed input.");
    return c.json({ id: row.id, version: row.version, saved: true });
  }
  if (!preview) {
    const prior = await lookup().first<Receipt>();
    if (prior) return receipt(prior);
  }
  await checkAssets(c, site, page.document);
  const body = JSON.stringify(page.document);
  if (target) {
    const old = await readPage(c, site, target.id);
    if (old.archived || old.kind !== page.kind || (!old.slug && page.slug))
      fail(
        409,
        "Cannot change the draft kind, home address or archived pages.",
      );
  }
  if (preview) {
    const conflict = await query(
      c,
      "SELECT 1 FROM pages WHERE site=? AND slug=? AND id<>?",
      site,
      page.slug,
      target?.id ?? "",
    ).first();
    if (conflict) fail(409, "This address is already in use.");
    if (
      target &&
      !(await query(
        c,
        "SELECT 1 FROM pages WHERE site=? AND id=? AND version=? AND archived=0",
        site,
        target.id,
        target.version,
      ).first())
    )
      fail(409, "Reload the latest draft.");
    return c.json({ saved: false, version: (target?.version ?? 0) + 1 });
  }
  const id = target?.id ?? crypto.randomUUID(),
    now = Date.now();
  const guard = `EXISTS(${writer}) AND NOT EXISTS(SELECT 1 FROM integration_writes WHERE credential=? AND request=?)`;
  const params = [secret, site, now, key.id, request];
  const mutation = target
    ? query(
        c,
        `UPDATE pages SET title=?,slug=?,document=?,author=?,updated=?,version=version+1 WHERE site=? AND id=? AND archived=0 AND kind=? AND version=? AND (slug<>'' OR ?='') AND ${guard}`,
        page.title,
        page.slug,
        body,
        key.actor,
        now,
        site,
        id,
        page.kind,
        target.version,
        page.slug,
        ...params,
      )
    : query(
        c,
        `INSERT INTO pages(site,id,title,slug,kind,document,author,updated) SELECT ?,?,?,?,?,?,?,? WHERE ${guard}`,
        site,
        id,
        page.title,
        page.slug,
        page.kind,
        body,
        key.actor,
        now,
        ...params,
      );
  const result = await c.env.DB.batch([
    mutation,
    query(
      c,
      "INSERT INTO integration_writes SELECT ?,?,?,?,?,? WHERE changes()=1",
      key.id,
      request,
      fingerprint,
      id,
      (target?.version ?? 0) + 1,
      now,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,workspace,id,? FROM sites WHERE id=? AND changes()=1",
      key.actor,
      "integration.draft." + key.id + "." + id,
      now,
      site,
    ),
    lookup(),
  ]);
  return receipt((result[3].results[0] as Receipt | undefined) ?? null);
}

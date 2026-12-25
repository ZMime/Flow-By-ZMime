import { Hono } from "hono";
import { z } from "zod";
import { access, fail, query, type App } from "./service";
import { fields, parseItem, checkReferences } from "./records";

export const catalog = new Hono<App>();
const tables = [
  "collection_fields",
  "domains",
  "oauth_authorizations",
  "components",
  "component_versions",
  "component_instances",
  "design_tokens",
  "styles",
  "forms",
  "form_fields",
  "navigation_menus",
  "translations",
  "locales",
  "seo_metadata",
  "redirects",
  "fonts",
  "asset_folders",
  "plugins",
  "plugin_settings",
  "webhooks",
  "release_files",
] as const;
catalog.get("/catalog", async (c) => {
  const site = await access(c, "manage");
  // Only compile-time identifiers enter the statement. Each count uses a site-leading index.
  const sql = tables
    .map((t) => "(SELECT count(*) FROM " + t + " WHERE site=?1) AS " + t)
    .join(",");
  return c.json(
    await query(
      c,
      "SELECT pages AS retained_pages,records AS collection_items,revisions AS collection_item_versions," +
        sql +
        " FROM usage_counters WHERE site=?1",
      site.id,
    ).first(),
  );
});
const historyPath = "/collections/:collection/items/:item/versions";
const ids = z.object({ collection: z.uuid(), item: z.uuid() });
catalog.get(historyPath, async (c) => {
  const site = await access(c, "records");
  const { collection, item } = ids.parse(c.req.param());
  const before = z.coerce
    .number()
    .int()
    .positive()
    .default(Number.MAX_SAFE_INTEGER)
    .parse(c.req.query("before"));
  const rows = await query(
    c,
    "SELECT version,recorded FROM collection_item_versions WHERE site=? AND collection=? AND item=? AND version<? ORDER BY version DESC LIMIT 26",
    site.id,
    collection,
    item,
    before,
  ).all<{ version: number; recorded: number | null }>();
  return c.json({
    versions: rows.results.slice(0, 25),
    more: rows.results.length > 25,
  });
});
catalog.get(historyPath + "/:version", async (c) => {
  const site = await access(c, "records");
  const { collection, item } = ids.parse(c.req.param());
  const version = z.coerce
    .number()
    .int()
    .positive()
    .parse(c.req.param("version"));
  const row = await query(
    c,
    "SELECT data FROM collection_item_versions WHERE site=? AND collection=? AND item=? AND version=?",
    site.id,
    collection,
    item,
    version,
  ).first<string>("data");
  if (!row) fail(404, "Record revision unavailable.");
  return c.json({ version, data: JSON.parse(row) });
});
catalog.post(historyPath + "/restore", async (c) => {
  const site = await access(c, "records");
  const { collection, item } = ids.parse(c.req.param());
  const { from, version } = z
    .strictObject({
      from: z.int().positive(),
      version: z.int().positive(),
      confirm: z.literal(true),
    })
    .parse(await c.req.json());
  if (from >= version) fail(400, "Choose an older record revision.");
  const prior = await query(
    c,
    "SELECT v.data,c.fields FROM collection_item_versions v JOIN collections c ON c.site=v.site AND c.id=v.collection WHERE v.site=? AND v.collection=? AND v.item=? AND v.version=?",
    site.id,
    collection,
    item,
    from,
  ).first<{ data: string; fields: string }>();
  if (!prior) fail(404, "Record revision unavailable.");
  const schema = fields.parse(JSON.parse(prior.fields));
  const data = parseItem(schema, JSON.parse(prior.data));
  await checkReferences(c, site.id, schema, [data]);
  const [saved] = await c.env.DB.batch([
    query(
      c,
      `UPDATE collection_items SET data=?,version=version+1 WHERE site=? AND collection=? AND id=? AND version=?
 AND EXISTS(SELECT 1 FROM collections WHERE site=? AND id=? AND fields=?)`,
      JSON.stringify(data),
      site.id,
      collection,
      item,
      version,
      site.id,
      collection,
      prior.fields,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      c.get("user")!.id,
      "record.restore." + item + "." + from,
      site.workspace,
      site.id,
      Date.now(),
    ),
  ]);
  if (!saved.meta.changes)
    fail(
      409,
      "This record changed. Reload and compare versions before restoring.",
    );
  return c.json({ version: version + 1 });
});

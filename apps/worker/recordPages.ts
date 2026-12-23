import { z } from "zod";
import { draft, element } from "../../packages/engine";
import { suggestPath } from "../../packages/engine/paths";
import { fields, editBatch, parseItem } from "./records";
import { access, fail, login, query, type C } from "./service";

const column = editBatch.shape.column;
const options = z.strictObject({
  items: editBatch.shape.items,
  title: column,
  slug: column,
  body: z
    .array(column)
    .max(6)
    .refine((values) => new Set(values).size === values.length),
  pattern: z
    .string()
    .max(160)
    .refine((s) => s.split("{slug}").length === 2),
  preview: editBatch.shape.preview,
});

export async function recordPages(c: C) {
  const site = await access(c, "edit");
  const id = z.uuid().parse(c.req.param("collection"));
  const { items, title, slug, body, pattern, preview } = options.parse(
    await c.req.json(),
  );
  const raw = await query(
    c,
    "SELECT fields FROM collections WHERE site=? AND id=?",
    site.id,
    id,
  ).first<string>("fields");
  if (!raw) fail(404, "Collection unavailable.");
  const shape = fields.parse(JSON.parse(raw));
  for (const index of [title, slug, ...body]) {
    if (
      !["text", "slug", "number", "choice", "datetime-local"].includes(
        shape[index]?.type,
      )
    )
      fail(400, "Choose plain fields for page content.");
  }
  const matches = `SELECT r.data FROM json_each(?) j JOIN collection_items r ON r.site=? AND r.collection=? AND r.id=json_extract(j.value,'$.id') AND r.version=json_extract(j.value,'$.version')`;
  const args = [JSON.stringify(items), site.id, id];
  const rows = await query(c, matches, ...args).all<{ data: string }>();
  const conflict =
    "Records changed. Refresh and review the selected records again.";
  if (rows.results.length !== items.length) fail(409, conflict);
  const pages = rows.results.map(({ data }, i) => {
    const cells = parseItem(shape, JSON.parse(data));
    const heading = String(cells[title] ?? "").trim();
    const part = suggestPath(String(cells[slug] ?? ""));
    const details = body
      .filter((n) => cells[n] != null)
      .map((n) => shape[n].label + " · " + cells[n]);
    const page = draft.safeParse({
      kind: "page",
      title: heading,
      slug: pattern.replace("{slug}", part),
      document: {
        schema: 1,
        noindex: false,
        description: details.join(" ").slice(0, 320),
        blocks: [
          element("h1", heading),
          ...details.map((text) => element("p", text)),
        ],
      },
    });
    if (!part || !page.success)
      fail(
        400,
        "Check the title and path for record " +
          (i + 1) +
          ". Use a short title and a lowercase pattern like products/{slug}.",
      );
    return { ...page.data, id: crypto.randomUUID(), details };
  });
  if (new Set(pages.map((p) => p.slug)).size !== pages.length)
    fail(409, "Choose a field with unique addresses.");
  const paths = JSON.stringify(pages.map((p) => p.slug));
  const available = `(SELECT count(*) FROM pages WHERE site=? AND archived=0)+?<=25 AND NOT EXISTS (
    SELECT 1 FROM pages p LEFT JOIN json_each(p.document,'$.redirects') r ON 1=1 WHERE p.site=?
    AND (p.slug IN (SELECT value FROM json_each(?)) OR (p.archived=0 AND json_extract(r.value,'$.from') IN (SELECT value FROM json_each(?)))))`;
  const check = [site.id, items.length, site.id, paths, paths];
  const busy =
    "A path is taken or the site would exceed 25 active pages. Review pages and redirects.";
  if (!(await query(c, "SELECT 1 AS ok WHERE " + available, ...check).first()))
    fail(409, busy);
  const payload = JSON.stringify(pages.map(({ details, ...page }) => page));
  if (new TextEncoder().encode(payload).length > 240000)
    fail(400, "Select fewer records to stay under 240 KB.");
  if (preview)
    return c.json({
      pages: pages.map(({ title, slug, details }) => ({
        title,
        slug,
        details,
      })),
    });
  const actor = login(c).id;
  const [result] = await c.env.DB.batch([
    query(
      c,
      `INSERT INTO pages(site,id,title,slug,kind,document,author,updated)
    SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.title'),json_extract(value,'$.slug'),'page',json_extract(value,'$.document'),?,? FROM json_each(?)
    WHERE (SELECT count(*) FROM (${matches}))=? AND ${available} RETURNING id`,
      site.id,
      actor,
      Date.now(),
      payload,
      ...args,
      items.length,
      ...check,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=?",
      actor,
      "collection.pages." + id + "." + items.length,
      site.workspace,
      site.id,
      Date.now(),
      items.length,
    ),
  ]);
  if (result.results.length !== items.length) fail(409, conflict);
  return c.json({ ids: pages.map((p) => p.id) }, 201);
}

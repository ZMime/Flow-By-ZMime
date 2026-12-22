import { choices } from "../../packages/sdk/extensions";
import { csvCell } from "./csv";
import { resolveDocument } from "../../packages/engine/design";
import { checkLinks, designFor } from "./design";
import { Hono } from "hono";
import { z } from "zod";
import { access, audit, fail, query, type App, type C } from "./service";
import { draft, type Draft, type Doc, type Page } from "../../packages/engine";
import { name } from "../../packages/core";
import { createHash } from "node:crypto";
export const content = new Hono<App>();
export function insertPage(
  c: C,
  site: string,
  p: Draft,
  author: string,
  id = crypto.randomUUID(),
) {
  return query(
    c,
    "INSERT INTO pages(site,id,title,slug,kind,document,author,updated) VALUES(?,?,?,?,?,?,?,?)",
    site,
    id,
    p.title,
    p.slug,
    p.kind,
    JSON.stringify(p.document),
    author,
    Date.now(),
  );
}
export async function checkAssets(c: C, site: string, d: Doc) {
  if (d.blocks.some((b) => b.instance)) {
    const lib = (await designFor(c, site)).data;
    await checkLinks(c, site, d.blocks, lib);
    try {
      d = resolveDocument(d, lib).document;
    } catch {
      fail(
        400,
        "Linked component is missing or the expanded page exceeds editor limits.",
      );
    }
  }
  await checkLinks(c, site, d.blocks);
  const ids = [
    ...new Set([
      ...(d.article?.featured ? [d.article.featured] : []),
      ...d.blocks.flatMap((b) =>
        b.image ? [b.image, ...(b.smallImage ? [b.smallImage] : [])] : [],
      ),
    ]),
  ];
  if (ids.length > 30) fail(400, "Use up to 30 different images per page.");
  if (
    ids.length &&
    (await query(
      c,
      "SELECT count(*) n FROM assets WHERE site=? AND id IN (SELECT value FROM json_each(?))",
      site,
      JSON.stringify(ids),
    ).first<number>("n")) !== ids.length
  )
    fail(400, "Select images belonging to this site.");
}
export function decode(
  row: Omit<Page, "document"> & { document: string },
): Page {
  const page = { ...row, document: JSON.parse(row.document) };
  draft.parse({
    kind: page.kind,
    title: page.title,
    document: page.document,
    slug: page.slug,
  });
  return page;
}
content.get("/pages", async (c) => {
  const s = await access(c);
  return c.json(
    (
      await query(
        c,
        "SELECT id,title,slug,kind,version,archived,updated,json_extract(document,'$.language') AS language,json_extract(document,'$.translationKey') AS translationKey FROM pages WHERE site=? ORDER BY slug",
        s.id,
      ).all()
    ).results,
  );
});
content.get("/pages/:page", async (c) => {
  const s = await access(c);
  if (c.req.query("format") === "json") {
    await access(c, "edit");
    c.header("Content-Disposition", 'attachment; filename="flow-draft.json"');
    c.header("Cache-Control", "private, no-store");
  }
  return c.json(await readPage(c, s.id, c.req.param("page")));
});
export async function readPage(c: C, site: string, id: string) {
  const row = await query(
    c,
    "SELECT id,title,slug,kind,version,archived,updated,document FROM pages WHERE site=? AND id=?",
    site,
    id,
  ).first<Parameters<typeof decode>[0]>();
  if (!row) fail(404, "Page unavailable.");
  return decode(row);
}
content.post("/pages", async (c) => {
  const s = await access(c, "edit");
  const p = draft.parse(await c.req.json());
  await checkAssets(c, s.id, p.document);
  const id = crypto.randomUUID();
  await insertPage(c, s.id, p, c.get("user")!.id, id).run();
  return c.json({ id }, 201);
});
content.post("/pages/:page/duplicate", async (c) => {
  const s = await access(c, "edit");
  const input = z
    .strictObject({
      title: name,
      slug: draft.shape.slug.min(1),
      version: z.number().int().positive(),
    })
    .parse(await c.req.json());
  const source = await readPage(c, s.id, c.req.param("page"));
  if (source.version !== input.version)
    fail(409, "This draft changed. Refresh before duplicating.");
  const id = crypto.randomUUID();
  const copy = draft.parse({
    kind: source.kind,
    title: input.title,
    slug: input.slug,
    document: { ...source.document, translationKey: undefined, redirects: [] },
  });
  await insertPage(c, s.id, copy, c.get("user")!.id, id).run();
  return c.json({ id }, 201);
});
content.post("/pages/:page", async (c) => {
  const s = await access(c, "edit");
  const p = draft
    .extend({ version: z.number().int().positive(), archived: z.boolean() })
    .parse(await c.req.json());
  return c.json(await savePage(c, s.id, c.req.param("page"), p));
});
export async function savePage(
  c: C,
  site: string,
  id: string,
  p: Draft & { archived: boolean; version: number },
  libraryVersion?: number,
) {
  await checkAssets(c, site, p.document);
  const res = await query(
    c,
    "UPDATE pages SET title=?,slug=?,document=?,archived=?,version=version+1,author=?,updated=? WHERE site=? AND id=? AND version=? AND kind=? AND (slug<>'' OR (?='' AND ?=0)) AND (? IS NULL OR (SELECT version FROM site_design WHERE site=pages.site)=?)",
    p.title,
    p.slug,
    JSON.stringify(p.document),
    Number(p.archived),
    c.get("user")!.id,
    Date.now(),
    site,
    id,
    p.version,
    p.kind,
    p.slug,
    Number(p.archived),
    libraryVersion ?? null,
    libraryVersion ?? null,
  ).run();
  if (!res.meta.changes)
    fail(
      409,
      "This draft changed, or the home page address is protected. Reload before saving.",
    );
  return { version: p.version + 1 };
}
content.get("/pages/:page/versions", async (c) => {
  const s = await access(c);
  const before = z.coerce
    .number()
    .int()
    .positive()
    .parse(c.req.query("before") ?? 2147483647);
  return c.json(
    (
      await query(
        c,
        "SELECT version,created,title FROM page_versions WHERE site=? AND page=? AND version<? ORDER BY version DESC LIMIT 30",
        s.id,
        c.req.param("page"),
        before,
      ).all()
    ).results,
  );
});
content.get("/pages/:page/versions/:v", async (c) => {
  const s = await access(c);
  const row = await query(
    c,
    "SELECT title,slug,document FROM page_versions WHERE site=? AND page=? AND version=?",
    s.id,
    c.req.param("page"),
    c.req.param("v"),
  ).first<{ title: string; slug: string; document: string }>();
  if (!row) fail(404, "Revision unavailable.");
  return c.json({ ...row, document: JSON.parse(row.document) });
});
content.get("/usage", async (c) => {
  const s = await access(c, "manage");
  return c.json(await siteUsage(c, s.id));
});
export async function siteUsage(c: C, id: string) {
  return query(
    c,
    `SELECT
 (SELECT count(*) FROM pages WHERE site=? AND archived=0) pages,
 (SELECT coalesce(sum(bytes),0) FROM assets WHERE site=?)+(SELECT coalesce(sum(length(data)),0) FROM site_resources WHERE site=?) media,
 (SELECT coalesce(sum(bytes),0) FROM backups WHERE site=?) backups,
 (SELECT max(created) FROM backups WHERE site=?) latest,
 (SELECT coalesce(sum(bytes),0) FROM releases WHERE site=?) releases`,
    id,
    id,
    id,
    id,
    id,
    id,
  ).first();
}
content.get("/media", async (c) => {
  const s = await access(c);
  return c.json(await listAssets(c, s.id));
});
export async function listAssets(c: C, site: string) {
  return (
    await query(
      c,
      `SELECT a.id,name,width,height,bytes,created,coalesce(folder,'') folder,coalesce(alt,'') alt,coalesce(version,0) version,
 (SELECT count(DISTINCT p.id) FROM pages p LEFT JOIN json_each(p.document,'$.blocks') b ON 1=1 WHERE p.site=a.site AND p.archived=0 AND (json_extract(b.value,'$.image')=a.id OR json_extract(b.value,'$.smallImage')=a.id OR json_extract(p.document,'$.article.featured')=a.id)) drafts,
 (SELECT count(DISTINCT json_extract(t.value,'$.id')) FROM site_design d,json_each(d.data,'$.components') t,json_each(t.value,'$.blocks') b WHERE d.site=a.site AND (json_extract(b.value,'$.image')=a.id OR json_extract(b.value,'$.smallImage')=a.id)) components
 FROM assets a LEFT JOIN media_details m ON a.site=m.site AND a.id=m.asset WHERE a.site=? ORDER BY created DESC`,
      site,
    ).all()
  ).results;
}
content.post("/media/move", async (c) => {
  const s = await access(c, "edit");
  const { folder, items } = z
    .strictObject({
      folder: z.string().trim().max(64),
      items: z
        .array(
          z.strictObject({
            id: z.string().regex(/^[a-f0-9]{64}$/),
            version: z.number().int().nonnegative(),
          }),
        )
        .min(1)
        .max(50),
    })
    .parse(await c.req.json());
  if (new Set(items.map((i) => i.id)).size !== items.length)
    fail(400, "Choose each image once.");
  // Materialize all matching versions before updating any of them.
  const result = await query(
    c,
    `WITH matched AS MATERIALIZED (
 SELECT a.site,a.id FROM json_each(?) j
 JOIN assets a ON a.site=? AND a.id=json_extract(j.value,'$.id')
 LEFT JOIN media_details m ON m.site=a.site AND m.asset=a.id
 WHERE coalesce(m.version,0)=json_extract(j.value,'$.version')
)
INSERT INTO media_details(site,asset,folder,alt,version)
SELECT site,id,?,'',1 FROM matched WHERE (SELECT count(*) FROM matched)=?
ON CONFLICT(site,asset) DO UPDATE SET folder=excluded.folder,version=media_details.version+1`,
    JSON.stringify(items),
    s.id,
    folder,
    items.length,
  ).run();
  if (!result.meta.changes)
    fail(409, "The selection changed. Refresh and select the images again.");
  await audit(c, "media.moved." + items.length, s.workspace, s.id).run();
  return c.json({ moved: items.length });
});
content.post("/media/:asset/details", async (c) => {
  const s = await access(c, "edit");
  const id = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(c.req.param("asset"));
  const { version, folder, alt } = z
    .strictObject({
      version: z.number().int().nonnegative(),
      folder: z.string().trim().max(64),
      alt: z.string().trim().max(300),
    })
    .parse(await c.req.json());
  const result = await editAsset(c, s.id, id, version, folder, alt);
  await audit(c, "media.details", s.workspace, s.id).run();
  return c.json(result);
});
content.post("/media", async (c) => {
  const s = await access(c, "edit");
  const data = z
    .strictObject({ name, base64: z.base64().max(230000) })
    .parse(await c.req.json());
  const id = await storeImage(c, s, data, false);
  return c.json({ id });
});
content.get("/media/:asset", async (c) => {
  const s = await access(c);
  const id = z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .parse(c.req.param("asset"));
  const obj = await c.env.BUCKET.get("sites/" + s.id + "/media/" + id);
  if (!obj) return c.notFound();
  c.header("Content-Security-Policy", "default-src 'none';sandbox");
  return c.body(obj.body, 200, { "Content-Type": "image/png" });
});
export const fields = z
  .array(
    z
      .strictObject({
        label: name,
        type: z.enum([
          "text",
          "number",
          "email",
          "url",
          "boolean",
          "choice",
          "multiple",
          "datetime-local",
          "slug",
          "json",
          "color",
          "video",
        ]),
        options: choices.optional(),
        required: z.boolean(),
      })
      .refine(
        (f) => (f.type === "choice" || f.type === "multiple") === !!f.options,
      ),
  )
  .min(1)
  .max(20)
  .refine((a) => new Set(a.map((f) => f.label)).size === a.length);
content.get("/collections", async (c) => {
  const s = await access(c);
  return c.json(
    (
      await query(
        c,
        "SELECT id,name,fields FROM collections WHERE site=? ORDER BY name",
        s.id,
      ).all<{ id: string; name: string; fields: string }>()
    ).results.map((r) => ({ ...r, fields: JSON.parse(r.fields) })),
  );
});
content.post("/collections", async (c) => {
  const s = await access(c, "edit");
  const data = z.strictObject({ name, fields }).parse(await c.req.json());
  const id = crypto.randomUUID();
  await c.env.DB.batch([
    query(
      c,
      "INSERT INTO collections VALUES(?,?,?,?)",
      s.id,
      id,
      data.name,
      JSON.stringify(data.fields),
    ),
    audit(c, "collection.created", s.workspace, s.id),
  ]);
  return c.json({ id }, 201);
});
content.get("/collections/:collection", async (c) => {
  const s = await access(c);
  const format = c.req.query("format");
  if (format === "csv" || format === "json") {
    await access(c, "edit");
    const id = z.uuid().parse(c.req.param("collection"));
    const fieldRow = await query(
      c,
      "SELECT fields FROM collections WHERE site=? AND id=?",
      s.id,
      id,
    ).first<string>("fields");
    if (!fieldRow) fail(404, "Collection unavailable.");
    const columns = fields.parse(JSON.parse(fieldRow));
    const totals = await query(
      c,
      "SELECT count(*) n,coalesce(sum(length(cast(data as blob))),0) bytes FROM collection_items WHERE site=? AND collection=?",
      s.id,
      id,
    ).first<{ n: number; bytes: number }>();
    if (!totals || totals.n > 5000 || totals.bytes > 4000000)
      fail(400, "Collection export supports up to 5,000 records and 4 MB.");
    const rows = await query(
      c,
      "SELECT data FROM collection_items WHERE site=? AND collection=? ORDER BY rowid LIMIT 5001",
      s.id,
      id,
    ).all<{ data: string }>();
    if (rows.results.length !== totals.n)
      fail(409, "Collection changed. Retry the export.");
    const data = rows.results.map((row) =>
      parseItem(columns, JSON.parse(row.data)),
    );
    await audit(c, "collection.export." + id, s.workspace, s.id).run();
    if (format === "json") {
      c.header(
        "Content-Disposition",
        'attachment; filename="flow-records.json"',
      );
      c.header("Cache-Control", "private, no-store");
      return c.json(data);
    }
    const csv = [
      columns.map((f) => csvCell(f.label)).join(","),
      ...data.map((row) =>
        row
          .map((v) =>
            typeof v === "number" ? String(v) : csvCell(String(v ?? "")),
          )
          .join(","),
      ),
    ].join("\r\n");
    return c.body("\uFEFF" + csv, 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="flow-records.csv"',
      "Cache-Control": "private, no-store",
    });
  }
  const offset = z.coerce
    .number()
    .int()
    .nonnegative()
    .parse(c.req.query("offset") ?? 0);
  return c.json(
    (
      await query(
        c,
        "SELECT id,data,version FROM collection_items WHERE site=? AND collection=? ORDER BY rowid DESC LIMIT 25 OFFSET ?",
        s.id,
        c.req.param("collection"),
        offset,
      ).all<{ id: string; data: string; version: number }>()
    ).results.map((r) => ({ ...r, data: JSON.parse(r.data) })),
  );
});
content.post("/collections/:collection", async (c) => {
  const s = await access(c, "edit"),
    id = c.req.param("collection");
  const raw = await query(
    c,
    "SELECT fields FROM collections WHERE site=? AND id=?",
    s.id,
    id,
  ).first<string>("fields");
  if (!raw) fail(404, "Collection unavailable.");
  const schema = fields.parse(JSON.parse(raw));
  const input = z
    .strictObject({
      data: z.array(z.unknown()).length(schema.length),
      item: z.uuid().optional(),
      version: z.number().int().positive().optional(),
    })
    .parse(await c.req.json());
  const data = parseItem(schema, input.data);
  const item = input.item ?? crypto.randomUUID();
  const result = await (
    input.item
      ? query(
          c,
          "UPDATE collection_items SET data=?,version=version+1 WHERE site=? AND collection=? AND id=? AND version=?",
          JSON.stringify(data),
          s.id,
          id,
          item,
          input.version ?? 0,
        )
      : query(
          c,
          "INSERT INTO collection_items VALUES(?,?,?,?,1)",
          s.id,
          id,
          item,
          JSON.stringify(data),
        )
  ).run();
  if (!result.meta.changes) fail(409, "Reload this collection before saving.");
  return c.json({ id: item });
});
export function inspectPNG(bytes: Buffer) {
  if (
    bytes.length < 45 ||
    bytes.subarray(0, 16).toString("hex") !==
      "89504e470d0a1a0a0000000d49484452" ||
    bytes.subarray(-8).toString("hex") !== "49454e44ae426082"
  )
    fail(400, "Choose a valid PNG image.");
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (!width || !height || width > 2400 || height > 2400)
    fail(400, "Image dimensions exceed 2400 pixels.");

  let offset = 8,
    pixels = false;
  while (offset + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(offset),
      type = bytes.subarray(offset + 4, offset + 8).toString("latin1");
    if (
      size > bytes.length - offset - 12 ||
      !/^[a-zA-Z]{4}$/.test(type) ||
      (offset > 8 && type === "IHDR")
    )
      fail(400, "Invalid PNG structure.");
    if (type === "IDAT" && size > 0) pixels = true;
    offset += 12 + size;
    if (type === "IEND") {
      if (size !== 0 || offset !== bytes.length || !pixels)
        fail(400, "Invalid PNG ending.");
      return { width, height };
    }
  }
  return fail(400, "Truncated PNG.");
}
export function parseItem(schema: z.infer<typeof fields>, values: unknown) {
  const data = z.array(z.unknown()).length(schema.length).parse(values);
  return schema.map((f, i) => {
    const value = data[i];
    if (!f.required && value === null) return null;
    return {
      "datetime-local": z.iso
        .datetime({ local: true, precision: -1 })
        .refine((v) => !v.endsWith("Z")),
      color: z.string().regex(/^#[a-f0-9]{6}$/i),
      slug: z
        .string()
        .max(120)
        .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
      video: z.url({ protocol: /^https$/ }).max(3000),
      json: z
        .string()
        .trim()
        .max(3000)
        .refine((v) => {
          try {
            JSON.parse(v);
            return true;
          } catch {
            return false;
          }
        }),
      multiple: z
        .string()
        .max(20000)
        .refine((v) => {
          try {
            const list: unknown = JSON.parse(v);
            return (
              Array.isArray(list) &&
              list.length > 0 &&
              list.length <= 20 &&
              new Set(list).size === list.length &&
              list.every((x) => typeof x === "string" && f.options?.includes(x))
            );
          } catch {
            return false;
          }
        }),
      choice: z.string().refine((v) => f.options?.includes(v)),
      text: z.string().trim().min(1).max(3000),
      email: z.email().max(254),
      number: z.number(),
      boolean: z.boolean(),
      url: z.url({ protocol: /^https$/ }).max(3000),
    }[f.type].parse(value);
  });
}

export async function editAsset(
  c: C,
  site: string,
  id: string,
  version: number,
  folder: string,
  alt: string,
) {
  const result = await query(
    c,
    `INSERT INTO media_details(site,asset,folder,alt,version)
 SELECT site,id,?,?,1 FROM assets WHERE site=? AND id=? AND (?=0 OR EXISTS (SELECT 1 FROM media_details WHERE site=? AND asset=? AND version=?))
 ON CONFLICT(site,asset) DO UPDATE SET folder=excluded.folder,alt=excluded.alt,version=media_details.version+1 WHERE media_details.version=?
 RETURNING version`,
    folder,
    alt,
    site,
    id,
    version,
    site,
    id,
    version,
    version,
  ).first();
  if (!result)
    fail(409, "Image unavailable or changed. Refresh before editing.");
  return result;
}

export async function storeImage(
  c: C,
  s: { id: string; workspace: string },
  data: { name: string; base64: string },
  preview: boolean,
) {
  const bytes = Buffer.from(data.base64, "base64");
  const { width, height } = inspectPNG(bytes);
  const id = createHash("sha256").update(bytes).digest("hex");
  if (preview) return id;
  await c.env.BUCKET.put("sites/" + s.id + "/media/" + id, bytes);
  await c.env.DB.batch([
    query(
      c,
      "INSERT OR IGNORE INTO assets VALUES(?,?,?,?,?,?,?)",
      s.id,
      id,
      data.name,
      width,
      height,
      bytes.length,
      Date.now(),
    ),
    audit(c, "asset.added", s.workspace, s.id),
  ]);
  return id;
}

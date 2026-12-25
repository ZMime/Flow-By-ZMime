import { recordPages } from "./recordPages";
import { copyPageAccess } from "./pageAccess";
import {
  fields,
  parseItem,
  checkReferences,
  displayRows,
  listFilter,
  listRows,
  bulkEdit,
} from "./records";
export { fields, parseItem } from "./records";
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
      ...(d.search?.icon ? [d.search.icon] : []),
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
content.post("/collections/:collection/pages", recordPages);
content.get("/pages", async (c) => {
  const s = await access(c);
  return c.json(
    (
      await query(
        c,
        "SELECT id,title,slug,kind,version,archived,updated,coalesce((SELECT version FROM page_access WHERE page=pages.id AND site=pages.site),0) accessVersion,coalesce((SELECT enabled FROM page_access WHERE page=pages.id AND site=pages.site),0) locked,t.language AS language,t.group_key AS translationKey FROM pages JOIN translations t ON t.site=pages.site AND t.page=pages.id WHERE pages.site=? ORDER BY slug",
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
  await c.env.DB.batch([
    insertPage(c, s.id, copy, c.get("user")!.id, id),
    copyPageAccess(c, s.id, source.id, id),
  ]);
  return c.json({ id }, 201);
});
content.post("/pages/:page", async (c) => {
  const s = await access(c, "edit");
  const p = draft
    .extend({ version: z.number().int().positive(), archived: z.boolean() })
    .parse(await c.req.json());
  return c.json(await savePage(c, s.id, c.req.param("page"), p));
});
export type DraftReceipt = {
  tool: string;
  connection: string;
  request: string;
  fingerprint: string;
  element?: string;
  copy?: string;
};
export async function openDraftWrite(
  c: C,
  connection: string,
  tool: string,
  input: { site: string; page: string; dryRun: boolean; request?: string },
) {
  // Read the draft first so a concurrent commit is visible to the receipt lookup
  // or caught by the conditional mutation in savePage.
  const current = await readPage(c, input.site, input.page);
  const receipt =
    input.request && !input.dryRun
      ? {
          connection,
          tool,
          request: input.request,
          fingerprint: createHash("sha256")
            .update(JSON.stringify([tool, input]))
            .digest("hex"),
        }
      : undefined;
  const prior = receipt ? await replayDraft(c, receipt) : undefined;
  return { current, receipt, prior };
}
export async function replayDraft(c: C, key: DraftReceipt) {
  const prior = await query(
    c,
    "SELECT fingerprint,version,element,copy FROM mcp_draft_writes WHERE connection=? AND request=?",
    key.connection,
    key.request,
  ).first<{
    fingerprint: string;
    version: number;
    element: string | null;
    copy: string | null;
  }>();
  if (!prior) return;
  if (prior.fingerprint !== key.fingerprint)
    fail(409, "Use a new request ID for changed input.");
  return {
    version: prior.version,
    element: prior.element ?? undefined,
    copy: prior.copy ?? undefined,
  };
}
// Keep both inserts adjacent to the guarded page write. Each statement
// depends on changes() from the immediately preceding statement.
export function draftReceiptStatements(
  c: C,
  site: string,
  id: string,
  version: number,
  receipt: DraftReceipt,
) {
  return [
    query(
      c,
      "INSERT INTO mcp_draft_writes(connection,request,fingerprint,page,element,copy,version,created) SELECT ?,?,?,?,?,?,?,? WHERE changes()=1",
      receipt.connection,
      receipt.request,
      receipt.fingerprint,
      id,
      receipt.element ?? null,
      receipt.copy ?? null,
      version,
      Date.now(),
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,workspace,id,? FROM sites WHERE id=? AND changes()=1",
      c.get("user")!.id,
      "mcp.saved." +
        receipt.tool +
        "." +
        receipt.connection +
        "." +
        id +
        ".v" +
        version,
      Date.now(),
      site,
    ),
  ];
}
export async function savePage(
  c: C,
  site: string,
  id: string,
  p: Draft & { archived: boolean; version: number },
  libraryVersion?: number,
  receipt?: DraftReceipt,
) {
  await checkAssets(c, site, p.document);
  const mutation = query(
    c,
    "UPDATE pages SET title=?,slug=?,document=?,archived=?,version=version+1,author=?,updated=? WHERE site=? AND id=? AND version=? AND kind=? AND (slug<>'' OR (?='' AND ?=0)) AND (? IS NULL OR (SELECT version FROM site_design WHERE site=pages.site)=?)" +
      (receipt
        ? " AND EXISTS(SELECT 1 FROM mcp_connections m JOIN sites s ON s.id=m.site JOIN workspace_members w ON w.workspace=s.workspace AND w.user=m.user WHERE m.id=? AND m.site=pages.site AND m.user=? AND s.archived=0 AND w.role IN ('owner','admin')) AND NOT EXISTS(SELECT 1 FROM mcp_draft_writes WHERE connection=? AND request=?)"
        : ""),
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
    ...(receipt
      ? [
          receipt.connection,
          c.get("user")!.id,
          receipt.connection,
          receipt.request,
        ]
      : []),
  );
  const res = receipt
    ? (
        await c.env.DB.batch([
          mutation,
          ...draftReceiptStatements(c, site, id, p.version + 1, receipt),
        ])
      )[0]
    : await mutation.run();
  if (!res.meta.changes && receipt) {
    const previous = await replayDraft(c, receipt);
    if (previous) return previous;
  }
  if (!res.meta.changes)
    fail(
      409,
      "This draft changed, or the home page address is protected. Reload before saving.",
    );
  return {
    version: p.version + 1,
    element: receipt?.element,
    copy: receipt?.copy,
  };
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
        "SELECT version,created,title,slug FROM page_versions WHERE site=? AND page=? AND version<? ORDER BY version DESC LIMIT 30",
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
 (SELECT count(DISTINCT p.id) FROM pages p LEFT JOIN json_each(p.document,'$.blocks') b ON 1=1 WHERE p.site=a.site AND p.archived=0 AND (json_extract(b.value,'$.image')=a.id OR json_extract(b.value,'$.smallImage')=a.id OR json_extract(p.document,'$.search.icon')=a.id OR json_extract(p.document,'$.article.featured')=a.id)) drafts,
 (SELECT count(DISTINCT json_extract(t.value,'$.id')) FROM site_design d,json_each(d.data,'$.components') t,json_each(t.value,'$.blocks') b WHERE d.site=a.site AND (json_extract(b.value,'$.image')=a.id OR json_extract(b.value,'$.smallImage')=a.id)) components,
 (SELECT count(DISTINCT r.rowid) FROM collection_items r JOIN collections c ON c.site=r.site AND c.id=r.collection,json_each(c.fields) f WHERE r.site=a.site AND json_extract(f.value,'$.type') IN ('image','images') AND instr(json_extract(r.data,'$['||f.key||']'),a.id)>0) records
 FROM assets a LEFT JOIN media_details m ON a.site=m.site AND a.id=m.asset WHERE a.site=? ORDER BY created DESC,a.id`,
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
  const s = await access(c, "records");
  const data = z.strictObject({ name, fields }).parse(await c.req.json());
  await checkReferences(c, s.id, data.fields, []);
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
    await access(c, "records");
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
  const id = z.uuid().parse(c.req.param("collection"));
  const { column, order, search, exact } = c.req.query();
  const rows = await listRows(
    c,
    s.id,
    id,
    offset,
    format === "display" ? 12 : 25,
    listFilter.parse({
      column: column === undefined ? undefined : Number(column),
      search,
      order,
      exact: exact === "true",
    }),
  );
  if (format === "editor") {
    const display = await displayRows(c, s.id, id, rows, true);
    return c.json(rows.map((r, i) => ({ ...r, display: display[i].data })));
  }
  return c.json(
    format === "display" ? await displayRows(c, s.id, id, rows) : rows,
  );
});
content.post("/collections/:collection/bulk", bulkEdit);
content.post("/collections/:collection", async (c) => {
  const s = await access(c, "records"),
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
  await checkReferences(c, s.id, schema, [data]);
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

export async function formerPaths(c: C, site: string, page: string) {
  const rows = await query(
    c,
    `SELECT v.slug FROM page_versions v WHERE v.site=? AND v.page=? AND v.slug<>'' AND NOT EXISTS (SELECT 1 FROM pages p LEFT JOIN json_each(p.document,'$.redirects') r ON 1=1 WHERE p.site=v.site AND p.archived=0 AND (p.slug=v.slug OR json_extract(r.value,'$.from')=v.slug)) GROUP BY v.slug ORDER BY max(v.version) DESC LIMIT 30`,
    site,
    page,
  ).all<{ slug: string }>();
  return rows.results;
}
content.get("/pages/:page/paths", async (c) => {
  const s = await access(c);
  return c.json(await formerPaths(c, s.id, c.req.param("page")));
});

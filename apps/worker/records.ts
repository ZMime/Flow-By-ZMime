import { slugSegment } from "../../packages/engine/paths";
import { z } from "zod";
import { choices } from "../../packages/sdk/extensions";
import { name } from "../../packages/core";
import { query, fail, access, login, type C } from "./service";
import { rich } from "../../packages/engine";
const imageId = z.string().regex(/^[a-f0-9]{64}$/);
const fileId = z.string().regex(/^[a-f0-9]{64}\.(?:pdf|txt)$/);
const gallery = z
  .array(imageId)
  .min(1)
  .max(12)
  .refine((v) => new Set(v).size === v.length);
const mediaTypes = ["image", "images", "file", "clip"];
const structured = ["rich", "multiple", ...mediaTypes];
function encoded(schema: z.ZodType, max: number) {
  return z
    .string()
    .max(max)
    .refine((text) => {
      try {
        return schema.safeParse(JSON.parse(text)).success;
      } catch {
        return false;
      }
    });
}
const definition = z
  .array(
    z
      .strictObject({
        label: name,
        type: z.enum([
          "text",
          "rich",
          "image",
          "images",
          "file",
          "clip",
          "number",
          "email",
          "url",
          "boolean",
          "choice",
          "multiple",
          "reference",
          "references",
          "datetime-local",
          "slug",
          "json",
          "color",
          "video",
        ]),
        options: choices.optional(),
        target: z
          .strictObject({
            collection: z.uuid(),
            field: z.number().int().min(0).max(19),
          })
          .optional(),
        initial: z
          .union([z.boolean(), z.number(), z.string().max(3000)])
          .optional(),
        whenChecked: z.number().int().min(0).max(18).optional(),
        required: z.boolean(),
      })
      .refine(
        (f) =>
          (f.type === "reference" || f.type === "references") === !!f.target,
      )
      .refine(
        (f) => (f.type === "choice" || f.type === "multiple") === !!f.options,
      ),
  )
  .min(1)
  .max(20)
  .refine((a) => new Set(a.map((f) => f.label)).size === a.length);
type Shape = z.infer<typeof definition>;
export const fields = definition.refine(
  (shape) =>
    shape.reduce(
      (count, f) =>
        count + (f.type === "references" ? 20 : f.type === "reference" ? 1 : 0),
      0,
    ) <= 40 &&
    shape.every((field, i) => {
      const parent = field.whenChecked;
      if (
        parent !== undefined &&
        (parent >= i ||
          shape[parent].type !== "boolean" ||
          shape[parent].whenChecked !== undefined)
      )
        return false;
      if (field.initial === undefined) return true;
      if (field.target || structured.includes(field.type)) return false;
      try {
        cell(field, field.initial);
        return true;
      } catch {
        return false;
      }
    }),
  "Check defaults and conditions. Allow up to 40 linked values per record.",
);
export function parseItem(schema: Shape, values: unknown) {
  const data = z.array(z.unknown()).length(schema.length).parse(values);
  return schema.map((f, i) => {
    if (
      f.whenChecked !== undefined &&
      (data[f.whenChecked] ?? schema[f.whenChecked].initial) !== true
    ) {
      return z.null().parse(data[i]);
    }
    const value = data[i] ?? f.initial ?? null;
    if (value === null && !f.required) return null;
    return cell(f, value);
  });
}
function cell(f: Shape[number], value: unknown) {
  return {
    image: imageId,
    images: encoded(gallery, 1000),
    file: fileId,
    clip: z.string().regex(/^[a-f0-9]{64}\.mp4$/),
    rich: encoded(rich, 20000).refine((text) => {
      try {
        return rich
          .parse(JSON.parse(text))
          .content.some((p) => p.content?.some((t) => t.text.trim()));
      } catch {
        return false;
      }
    }),
    "datetime-local": z.iso
      .datetime({ local: true, precision: -1 })
      .refine((v) => !v.endsWith("Z")),
    color: z.string().regex(/^#[a-f0-9]{6}$/i),
    slug: slugSegment,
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
    reference: z.uuid(),
    references: z
      .string()
      .max(1000)
      .refine((v) => {
        try {
          const ids = z.array(z.uuid()).min(1).max(20).parse(JSON.parse(v));
          return new Set(ids).size === ids.length;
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
}
export function checkTargets(shape: Shape, schemas: Map<string, Shape>) {
  for (const { target } of shape) {
    if (!target) continue;
    const label = schemas.get(target.collection)?.[target.field];
    if (
      !label ||
      label.target ||
      label.type === "json" ||
      structured.includes(label.type)
    )
      fail(400, "Choose a simple display field in a collection on this site.");
  }
}
function idsOf(type: string, value: unknown): string[] {
  if (value == null) return [];
  return type === "references" ? JSON.parse(String(value)) : [String(value)];
}
export function links(shape: Shape, row: unknown[]) {
  return shape.flatMap(({ type, target }, i) =>
    target ? idsOf(type, row[i]).map((id) => ({ ...target, id })) : [],
  );
}
async function labels(c: C, site: string, shape: Shape, rows: unknown[][]) {
  const refs = rows.flatMap((row) => links(shape, row));
  const values = new Map<string, unknown>();
  if (!refs.length) return values;
  if (refs.length > 1000)
    fail(400, "Use at most 1,000 linked values per batch.");
  const found = await query(
    c,
    `SELECT r.key n, json_extract(i.data,'$['||json_extract(r.value,'$.field')||']') label
 FROM json_each(?) r JOIN collection_items i ON i.site=? AND i.collection=json_extract(r.value,'$.collection') AND i.id=json_extract(r.value,'$.id')`,
    JSON.stringify(refs),
    site,
  ).all<{ n: number; label: unknown }>();
  if (found.results.length !== refs.length)
    fail(400, "A linked record is missing from the selected collection.");
  for (const { n, label } of found.results)
    values.set(JSON.stringify(refs[n]), label);
  return values;
}
export function attachments(shape: Shape, row: unknown[]): string[] {
  return shape.flatMap(({ type }, i) => {
    if (row[i] == null || !mediaTypes.includes(type)) return [];
    return type === "images"
      ? gallery.parse(JSON.parse(String(row[i])))
      : [String(row[i])];
  });
}
type Attachment = { id: string; name: string; alt: string };
async function loadAttachments(
  c: C,
  site: string,
  shape: Shape,
  rows: unknown[][],
) {
  const ids = new Set(rows.flatMap((row) => attachments(shape, row)));
  const result = new Map<string, Attachment>();
  if (!ids.size) return result;
  const keys = JSON.stringify([...ids]);
  const found = await query(
    c,
    `SELECT a.id,a.name,coalesce(m.alt,'') alt FROM assets a LEFT JOIN media_details m ON a.site=m.site AND a.id=m.asset WHERE a.site=? AND a.id IN (SELECT value FROM json_each(?))
 UNION ALL SELECT id,name,'' alt FROM site_resources WHERE site=? AND id IN (SELECT value FROM json_each(?))`,
    site,
    keys,
    site,
    keys,
  ).all<Attachment>();
  for (const item of found.results) result.set(item.id, item);
  if (result.size !== ids.size)
    fail(400, "Choose images, clips and documents from this website.");
  return result;
}
export async function checkReferences(
  c: C,
  site: string,
  shape: Shape,
  rows: unknown[][],
) {
  await loadAttachments(c, site, shape, rows);
  const targets = shape.flatMap((f) => (f.target ? [f.target.collection] : []));
  if (!targets.length) return;
  const cols = await query(
    c,
    "SELECT id,fields FROM collections WHERE site=? AND id IN (SELECT value FROM json_each(?))",
    site,
    JSON.stringify(targets),
  ).all<{ id: string; fields: string }>();
  checkTargets(
    shape,
    new Map(
      cols.results.map((col) => [col.id, fields.parse(JSON.parse(col.fields))]),
    ),
  );
  await labels(c, site, shape, rows);
}
export async function displayRows(
  c: C,
  site: string,
  collection: string,
  rows: { data: unknown[] }[],
  summary = false,
) {
  if (!rows.length) return rows;
  const raw = await query(
    c,
    "SELECT fields FROM collections WHERE site=? AND id=?",
    site,
    collection,
  ).first<string>("fields");
  if (!raw) fail(404, "Collection unavailable.");
  const shape = fields.parse(JSON.parse(raw));
  const media = await loadAttachments(
    c,
    site,
    shape,
    rows.map((r) => r.data),
  );
  const values = await labels(
    c,
    site,
    shape,
    rows.map((r) => r.data),
  );
  return rows.map(({ data }) => ({
    data: data.map((v, i) => {
      const { type, target } = shape[i];
      if (v == null) return v;
      if (type === "rich") {
        const doc = rich.parse(JSON.parse(String(v)));
        return summary
          ? doc.content
              .map((p) => p.content?.map((t) => t.text).join(""))
              .join(" ")
          : { kind: "rich", doc };
      }
      if (mediaTypes.includes(type)) {
        const entries = attachments([shape[i]], [v]).map((id) =>
          media.get(id)!,
        );
        if (summary) return entries.map((x) => x.name).join(", ");
        return type === "file" || type === "clip"
          ? { kind: type, id: entries[0].id, name: entries[0].name }
          : {
              kind: "images",
              images: entries.map(({ id, alt }) => ({ id, alt })),
            };
      }
      if (type === "multiple") return JSON.parse(String(v)).join(", ");
      if (!target) return v;
      return idsOf(type, v)
        .map((id) => values.get(JSON.stringify({ ...target, id })))
        .join(", ");
    }),
  }));
}
export const filters = {
  search: z.string().trim().max(100).default(""),
  column: z.number().int().min(0).max(19).optional(),
  order: z
    .enum(["newest", "oldest", "ascending", "descending"])
    .default("newest"),
  exact: z.boolean().default(false),
};
export const listFilter = z.object(filters);
export async function listRows(
  c: C,
  site: string,
  id: string,
  offset: number,
  limit: number,
  filter: z.infer<typeof listFilter>,
) {
  const { search, column, order, exact } = filter;
  const sort = order === "ascending" || order === "descending";
  if (sort && column === undefined) fail(400, "Choose a field to sort by.");
  const path = column === undefined ? null : "$[" + column + "]";
  if (!search && !sort) {
    const page = await query(
      c,
      `SELECT id,data,version FROM collection_items WHERE site=? AND collection=? ORDER BY rowid ${order === "oldest" ? "ASC" : "DESC"} LIMIT ? OFFSET ?`,
      site,
      id,
      limit,
      offset,
    ).all<{ id: string; version: number; data: string }>();
    return page.results.map((row) => ({
      ...row,
      data: JSON.parse(row.data) as unknown[],
    }));
  }
  const results = await query(
    c,
    `SELECT id,data,version FROM collection_items WHERE site=? AND collection=?
 AND (?='' OR EXISTS(SELECT 1 FROM json_each(data) WHERE (? IS NULL OR key=?) AND
 CASE WHEN ? THEN lower(CAST(value AS TEXT))=lower(?) ELSE instr(lower(CAST(value AS TEXT)),lower(?))>0 END))
 ORDER BY CASE WHEN ?='ascending' THEN json_extract(data,?) END COLLATE NOCASE ASC,
 CASE WHEN ?='descending' THEN json_extract(data,?) END COLLATE NOCASE DESC,
 CASE WHEN ?='oldest' THEN rowid END ASC,rowid DESC LIMIT ? OFFSET ?`,
    site,
    id,
    search,
    column ?? null,
    column ?? null,
    Number(exact),
    search,
    search,
    order,
    path,
    order,
    path,
    order,
    limit,
    offset,
  ).all<{ id: string; data: string; version: number }>();
  return results.results.map((r) => ({
    ...r,
    data: JSON.parse(r.data) as unknown[],
  }));
}

export const editBatch = z.strictObject({
  items: z
    .array(
      z.strictObject({ id: z.uuid(), version: z.number().int().positive() }),
    )
    .min(1)
    .max(25)
    .refine((items) => new Set(items.map((r) => r.id)).size === items.length),
  column: z.number().int().min(0).max(19),
  value: z.union([z.string().max(20000), z.boolean(), z.number(), z.null()]),
  preview: z.boolean().default(true),
});
export async function bulkEdit(c: C) {
  const site = await access(c, "records");
  const id = z.uuid().parse(c.req.param("collection"));
  return c.json(
    await changeRecords(c, site, id, editBatch.parse(await c.req.json())),
  );
}
export async function changeRecords(
  c: C,
  site: { id: string; workspace: string },
  id: string,
  input: z.infer<typeof editBatch>,
) {
  const { items, column, value, preview } = input;
  const raw = await query(
    c,
    "SELECT fields FROM collections WHERE site=? AND id=?",
    site.id,
    id,
  ).first<string>("fields");
  if (!raw) fail(404, "Collection unavailable.");
  const shape = fields.parse(JSON.parse(raw));
  if (!shape[column]) fail(400, "Select a collection field.");
  const matches = `SELECT r.id,r.version,r.data FROM json_each(?) j JOIN collection_items r ON r.site=? AND r.collection=? AND r.id=json_extract(j.value,'$.id') AND r.version=json_extract(j.value,'$.version')`;
  const args = [JSON.stringify(items), site.id, id];
  const result = await query(c, matches, ...args).all<{
    id: string;
    version: number;
    data: string;
  }>();
  const conflict =
    "A selected record changed. Refresh and review the selection again.";
  if (result.results.length !== items.length) fail(409, conflict);
  const changes = result.results.map((row) => {
    const prior = JSON.parse(row.data) as unknown[];
    const next = prior.slice();
    next[column] = value;
    if ((value ?? shape[column].initial) !== true)
      shape.forEach((field, i) => {
        if (field.whenChecked === column) next[i] = null;
      });
    return { id: row.id, prior, data: parseItem(shape, next) };
  });
  await checkReferences(
    c,
    site.id,
    shape,
    changes.map((row) => row.data),
  );
  const encoded = JSON.stringify(
    changes.map(({ id, data }) => ({ id, data: JSON.stringify(data) })),
  );
  if (new TextEncoder().encode(encoded).length > 240000)
    fail(400, "Choose fewer records to keep this change under 240 KB.");
  if (preview) return { changes };
  // Materialize the matching versions before touching any rows, including those shared by concurrent selections.
  const [saved] = await c.env.DB.batch([
    query(
      c,
      `WITH current AS MATERIALIZED (${matches})
 UPDATE collection_items SET data=json_extract(p.value,'$.data'), version=collection_items.version+1
 FROM json_each(?) p WHERE site=? AND collection=? AND collection_items.id=json_extract(p.value,'$.id')
 AND (SELECT count(*) FROM current)=? RETURNING id`,
      ...args,
      encoded,
      site.id,
      id,
      items.length,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=?",
      login(c).id,
      "collection.bulk." + id + "." + items.length,
      site.workspace,
      site.id,
      Date.now(),
      items.length,
    ),
  ]);
  // Triggered revision inserts can contribute to D1 metadata. Count only the rows returned by this UPDATE.
  if (saved.results.length !== items.length) fail(409, conflict);
  return { saved: items.length };
}

import { z } from "zod";
import { Hono } from "hono";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Permit, Output } from "./workflows";
import { name } from "../../packages/core";
import { collectionEdit } from "./collectionWrites";
import { digest } from "../../packages/auth";
import {
  fields,
  parseItem,
  checkReferences,
  changeRecords,
  editBatch,
  filters,
  listRows,
} from "./records";
import { access, login, audit, query, fail, type App, type C } from "./service";

const site = z.uuid(),
  collection = z.uuid(),
  item = z.uuid(),
  request = z.uuid(),
  dryRun = z.boolean().default(true);
const row = z
  .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
  .min(1)
  .max(20);
const batch = z.strictObject({
  request,
  rows: z.array(row).min(1).max(40),
  dryRun,
});
async function schema(c: C, site: string, id: string) {
  const result = await query(
    c,
    "SELECT fields FROM collections WHERE site=? AND id=?",
    site,
    id,
  ).first<string>("fields");
  if (!result) fail(404, "Collection unavailable.");
  return fields.parse(JSON.parse(result));
}
async function insert(
  c: C,
  s: { id: string; workspace: string },
  id: string,
  input: z.infer<typeof batch>,
) {
  const shape = await schema(c, s.id, id);
  const rows = input.rows.map((r, i) => {
    try {
      return parseItem(shape, r);
    } catch {
      fail(400, "Check required fields and types in row " + (i + 1) + ".");
    }
  });
  await checkReferences(c, s.id, shape, rows);
  if (input.dryRun) return { saved: false, rows };
  const actor = login(c).id;
  const fingerprint = digest(JSON.stringify([id, rows]));
  const previous = async () => {
    const record = await query(
      c,
      "SELECT ids,fingerprint FROM collection_imports WHERE site=? AND actor=? AND request=?",
      s.id,
      actor,
      input.request,
    ).first<{ ids: string; fingerprint: string }>();
    if (!record) return;
    if (record.fingerprint !== fingerprint)
      fail(409, "Use a new request ID for a different import.");
    return { saved: true, ids: JSON.parse(record.ids) as string[] };
  };
  const done = await previous();
  if (done) return done;
  const ids = rows.map(() => crypto.randomUUID());
  try {
    await c.env.DB.batch([
      query(
        c,
        "INSERT INTO collection_imports VALUES(?,?,?,?,?,?)",
        s.id,
        actor,
        input.request,
        id,
        fingerprint,
        JSON.stringify(ids),
      ),
      ...rows.map((r, i) =>
        query(
          c,
          "INSERT INTO collection_items VALUES(?,?,?,?,1)",
          s.id,
          id,
          ids[i],
          JSON.stringify(r),
        ),
      ),
      audit(c, "collection.import." + rows.length, s.workspace, s.id),
    ]);
  } catch (error) {
    const committed = await previous();
    if (committed) return committed;
    throw error;
  }
  return { saved: true, ids };
}
export const imports = new Hono<App>();
imports.post("/collections/:collection/import", async (c) => {
  const s = await access(c, "records");
  return c.json(
    await insert(
      c,
      s,
      collection.parse(c.req.param("collection")),
      batch.parse(await c.req.json()),
    ),
  );
});
export function collectionTools(
  c: C,
  server: McpServer,
  permit: Permit,
  output: Output,
) {
  const allowed = (site: string, tool: string) =>
    permit(site, tool, "collections");
  server.registerTool(
    "list_collections",
    {
      description:
        "Read field definitions in this website. Requires collection access.",
      inputSchema: z.strictObject({
        site,
        offset: z.number().int().nonnegative().default(0),
        limit: z.number().int().min(1).max(25).default(25),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ site, offset, limit }) => {
      await allowed(site, "list_collections");
      const rows = await query(
        c,
        "SELECT id,name,fields FROM collections WHERE site=? ORDER BY name,id LIMIT ? OFFSET ?",
        site,
        limit + 1,
        offset,
      ).all<{ id: string; name: string; fields: string }>();
      return output(
        rows.results.map((r) => ({ ...r, fields: JSON.parse(r.fields) })),
        { offset, limit },
      );
    },
  );
  server.registerTool(
    "create_collection",
    {
      description:
        "Preview or create a typed collection. Supply a fresh collection UUID and reuse the optional request UUID on retries.",
      inputSchema: z.strictObject({
        site,
        collection,
        name,
        fields,
        request: request.optional(),
        dryRun,
      }),
    },
    async ({ site, collection, name, fields, request, dryRun }) => {
      const s = await allowed(site, "create_collection");
      const result = { collection };
      return output(
        await collectionEdit(
          c,
          s,
          collection,
          dryRun ? undefined : request,
          ["create", name, fields],
          [],
          result,
          async (writer) => {
            await checkReferences(c, site, fields, []);
            if (dryRun) return { collection, name, fields };
            await writer.commit(
              query(
                c,
                `INSERT INTO collections(site,id,name,fields) SELECT ?,?,?,? WHERE 1${writer.guard} RETURNING id`,
                site,
                collection,
                name,
                JSON.stringify(fields),
                ...writer.args,
              ),
              "collection.created",
            );
            return result;
          },
        ),
      );
    },
  );
  server.registerTool(
    "update_collection",
    {
      description:
        "Rename a collection if its name is unchanged. Reuse the optional request UUID on retries.",
      inputSchema: z.strictObject({
        site,
        collection,
        name,
        previous: name,
        request: request.optional(),
        dryRun,
      }),
    },
    async ({ site, collection, name, previous, request, dryRun }) => {
      const s = await allowed(site, "update_collection");
      const result = { collection, name, previous, saved: !dryRun };
      return output(
        await collectionEdit(
          c,
          s,
          collection,
          dryRun ? undefined : request,
          ["rename", previous, name],
          [],
          result,
          async (writer) => {
            if (dryRun) {
              const current = await query(
                c,
                "SELECT name FROM collections WHERE site=? AND id=?",
                site,
                collection,
              ).first<string>("name");
              if (current !== previous) throw Error("Reload the collection.");
            } else {
              await writer.commit(
                query(
                  c,
                  `UPDATE collections SET name=? WHERE site=? AND id=? AND name=?${writer.guard} RETURNING id`,
                  name,
                  site,
                  collection,
                  previous,
                  ...writer.args,
                ),
                "collection.renamed",
              );
            }
            return result;
          },
        ),
      );
    },
  );
  server.registerTool(
    "list_collection_items",
    {
      description:
        "Read typed collection rows with versions. Newest inserts first.",
      annotations: { readOnlyHint: true },
      inputSchema: z.strictObject({
        site,
        collection,
        ...filters,
        offset: z.number().int().nonnegative().default(0),
        limit: z.number().int().min(1).max(25).default(10),
      }),
    },
    async ({ site, collection, offset, limit, ...filter }) => {
      await allowed(site, "list_collection_items");
      await schema(c, site, collection);
      return output(
        await listRows(c, site, collection, offset, limit + 1, filter),
        { offset, limit },
      );
    },
  );
  server.registerTool(
    "create_collection_item",
    {
      description:
        "Preview or append values in field order. Reuse request UUID on retries.",
      inputSchema: z.strictObject({
        site,
        collection,
        request,
        data: row,
        dryRun,
      }),
    },
    async ({ site, collection, request, data, dryRun }) =>
      output(
        await insert(
          c,
          await allowed(site, "create_collection_item"),
          collection,
          { request, rows: [data], dryRun },
        ),
      ),
  );
  server.registerTool(
    "import_collection_items",
    {
      description:
        "Preview or atomically append up to 40 rows in field order. Reuse request UUID on retries.",
      inputSchema: z.strictObject({ site, collection, ...batch.shape }),
    },
    async ({ site, collection, ...input }) =>
      output(
        await insert(
          c,
          await allowed(site, "import_collection_items"),
          collection,
          input,
        ),
      ),
  );
  server.registerTool(
    "bulk_update_collection_items",
    {
      description:
        "Preview changing one column for up to 25 records. Supply each item ID and version. Review hidden field clearing before committing with dryRun=false. Reuse the optional request UUID on retries.",
      inputSchema: z.strictObject({
        site,
        collection,
        request: request.optional(),
        items: editBatch.shape.items,
        column: editBatch.shape.column,
        value: editBatch.shape.value,
        dryRun,
      }),
    },
    async ({ site, collection, request, dryRun, ...body }) => {
      const granted = await allowed(site, "bulk_update_collection_items");
      return output(
        await collectionEdit(
          c,
          granted,
          collection,
          dryRun ? undefined : request,
          ["bulk", body.items, body.column, body.value],
          body.items.map((i) => i.id),
          { saved: body.items.length },
          (writer) =>
            changeRecords(
              c,
              granted,
              collection,
              { ...body, preview: dryRun },
              writer,
            ),
        ),
      );
    },
  );
  server.registerTool(
    "update_collection_item",
    {
      description:
        "Preview or replace one record at its current revision. Reuse the optional request UUID on retries.",
      inputSchema: z.strictObject({
        site,
        collection,
        item,
        request: request.optional(),
        version: z.number().int().positive(),
        data: row,
        dryRun,
      }),
    },
    async ({ site, collection, item, version, data, request, dryRun }) => {
      const s = await allowed(site, "update_collection_item");
      const result = { item, version: version + 1 };
      return output(
        await collectionEdit(
          c,
          s,
          collection,
          dryRun ? undefined : request,
          ["item", item, version, data],
          [item],
          result,
          async (writer) => {
            const shape = await schema(c, site, collection);
            const next = parseItem(shape, data);
            await checkReferences(c, site, shape, [next]);
            if (dryRun) {
              const before = await query(
                c,
                "SELECT data FROM collection_items WHERE site=? AND collection=? AND id=? AND version=?",
                site,
                collection,
                item,
                version,
              ).first<string>("data");
              if (!before) throw Error("Reload the record.");
              return { previous: JSON.parse(before), next, version };
            }
            await writer.commit(
              query(
                c,
                `UPDATE collection_items SET data=?,version=version+1 WHERE site=? AND collection=? AND id=? AND version=?${writer.guard} RETURNING id`,
                JSON.stringify(next),
                site,
                collection,
                item,
                version,
                ...writer.args,
              ),
              "collection.item.updated",
            );
            return result;
          },
        ),
      );
    },
  );
}

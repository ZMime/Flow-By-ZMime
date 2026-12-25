import { z } from "zod";
import { Hono } from "hono";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Permit, Output } from "./workflows";
import { name } from "../../packages/core";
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
        "Preview or create a typed collection. Supply a fresh UUID as collection.",
      inputSchema: z.strictObject({ site, collection, name, fields, dryRun }),
    },
    async ({ site, collection, name, fields, dryRun }) => {
      const s = await allowed(site, "create_collection");
      await checkReferences(c, site, fields, []);
      if (dryRun) return output({ collection, name, fields });
      await c.env.DB.batch([
        query(
          c,
          "INSERT INTO collections VALUES(?,?,?,?)",
          site,
          collection,
          name,
          JSON.stringify(fields),
        ),
        audit(c, "collection.created", s.workspace, site),
      ]);
      return output({ collection });
    },
  );
  server.registerTool(
    "update_collection",
    {
      description:
        "Rename a collection if its name is unchanged. Existing field positions stay intact.",
      inputSchema: z.strictObject({
        site,
        collection,
        name,
        previous: name,
        dryRun,
      }),
    },
    async ({ site, collection, name, previous, dryRun }) => {
      await allowed(site, "update_collection");
      const current = await query(
        c,
        "SELECT name FROM collections WHERE site=? AND id=?",
        site,
        collection,
      ).first<string>("name");
      if (current !== previous) throw Error("Reload the collection.");
      if (
        !dryRun &&
        !(
          await query(
            c,
            "UPDATE collections SET name=? WHERE site=? AND id=? AND name=?",
            name,
            site,
            collection,
            previous,
          ).run()
        ).meta.changes
      )
        throw Error("Reload the collection.");
      return output({ collection, name, previous, saved: !dryRun });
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
        "Preview changing one column for up to 25 records. Supply each item ID and version. Review hidden field clearing before committing with dryRun=false.",
      inputSchema: z.strictObject({
        site,
        collection,
        items: editBatch.shape.items,
        column: editBatch.shape.column,
        value: editBatch.shape.value,
        dryRun,
      }),
    },
    async ({ site, collection, dryRun, ...body }) => {
      const granted = await allowed(site, "bulk_update_collection_items");
      return output(
        await changeRecords(c, granted, collection, {
          ...body,
          preview: dryRun,
        }),
      );
    },
  );
  server.registerTool(
    "update_collection_item",
    {
      description: "Preview or replace one record at its current revision.",
      inputSchema: z.strictObject({
        site,
        collection,
        item,
        version: z.number().int().positive(),
        data: row,
        dryRun,
      }),
    },
    async ({ site, collection, item, version, data, dryRun }) => {
      await allowed(site, "update_collection_item");
      const shape = await schema(c, site, collection);
      const next = parseItem(shape, data);
      await checkReferences(c, site, shape, [next]);
      const before = await query(
        c,
        "SELECT data FROM collection_items WHERE site=? AND collection=? AND id=? AND version=?",
        site,
        collection,
        item,
        version,
      ).first<string>("data");
      if (!before) throw Error("Reload the record.");
      if (dryRun)
        return output({ previous: JSON.parse(before), next, version });
      const saved = await query(
        c,
        "UPDATE collection_items SET data=?,version=version+1 WHERE site=? AND collection=? AND id=? AND version=?",
        JSON.stringify(next),
        site,
        collection,
        item,
        version,
      ).run();
      if (!saved.meta.changes) throw Error("Reload the record.");
      return output({ item, version: version + 1 });
    },
  );
}

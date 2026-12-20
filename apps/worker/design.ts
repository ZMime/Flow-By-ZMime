import { Hono } from "hono";
import { z } from "zod";
import { query, access, fail, login, type App, type C } from "./service";
import {
  initial,
  library,
  type Design,
  type Library,
  type RecordsByCollection,
} from "../../packages/engine/design";
import type { Block } from "../../packages/engine";
export const designs = new Hono<App>();
export async function designFor(c: C, site: string): Promise<Design> {
  const row = await query(
    c,
    "SELECT version,data FROM site_design WHERE site=?",
    site,
  ).first<{ version: number; data: string }>();
  return row
    ? { version: row.version, data: library.parse(JSON.parse(row.data)) }
    : initial;
}
export function validateLinks(
  blocks: Block[],
  lib: Library,
  fields: Map<string, number>,
) {
  for (const b of blocks) {
    if (
      b.instance &&
      !lib.components.some((t) => t.id === b.instance?.component)
    )
      fail(400, "Choose components from this website.");
    if (b.classes?.some((id) => !lib.classes.some((c) => c.id === id)))
      fail(400, "Choose styles from this website.");
    if (b.binding) {
      const count = fields.get(b.binding.collection);
      if (
        b.tag !== "collection" ||
        !count ||
        b.binding.fields.some((n) => n >= count)
      )
        fail(400, "Choose fields from a collection on this website.");
    }
  }
}
export async function checkLinks(
  c: C,
  site: string,
  blocks: Block[],
  lib?: Library,
) {
  if (!blocks.some((b) => b.instance || b.binding || b.classes?.length)) return;
  const collections = (
    await query(
      c,
      "SELECT id,json_array_length(fields) n FROM collections WHERE site=?",
      site,
    ).all<{ id: string; n: number }>()
  ).results;
  validateLinks(
    blocks,
    lib ?? (await designFor(c, site)).data,
    new Map(collections.map((r) => [r.id, r.n])),
  );
}
export async function getRecords(c: C, site: string, blocks: Block[]) {
  const ids = [
    ...new Set(
      blocks.flatMap((b) => (b.binding ? [b.binding.collection] : [])),
    ),
  ];
  if (ids.length > 8)
    fail(400, "Use at most eight collections in this release.");
  const result: RecordsByCollection = {};
  for (const id of ids) {
    const rows = (
      await query(
        c,
        "SELECT data FROM collection_items WHERE site=? AND collection=? ORDER BY rowid DESC LIMIT 12",
        site,
        id,
      ).all<{ data: string }>()
    ).results;
    result[id] = rows.map((row) => ({ data: JSON.parse(row.data) }));
  }
  return result;
}
designs.get("/design", async (c) => {
  const s = await access(c);
  return c.json(await designFor(c, s.id));
});
designs.get("/design/versions", async (c) => {
  const s = await access(c);
  return c.json(
    (
      await query(
        c,
        "SELECT version,updated FROM design_history WHERE site=? ORDER BY version DESC LIMIT 30",
        s.id,
      ).all()
    ).results,
  );
});
designs.get("/design/versions/:version", async (c) => {
  const s = await access(c),
    version = z.coerce.number().int().positive().parse(c.req.param("version"));
  const row = await query(
    c,
    "SELECT data FROM design_history WHERE site=? AND version=?",
    s.id,
    version,
  ).first<string>("data");
  if (!row) fail(404, "Library revision not found.");
  return c.json({ version, data: library.parse(JSON.parse(row)) });
});
designs.post("/design", async (c) => {
  const s = await access(c, "edit"),
    user = login(c).id;
  const { version, data } = z
    .strictObject({ version: z.number().int().nonnegative(), data: library })
    .parse(await c.req.json());
  const current = await designFor(c, s.id);
  if (current.version !== version)
    fail(409, "The design library changed. Reload before editing.");
  if (
    current.data.classes.some(
      (old) => !data.classes.some((item) => old.id === item.id),
    )
  )
    fail(400, "Existing shared styles must be preserved.");
  if (
    current.data.components.some(
      (old) => !data.components.some((item) => old.id === item.id),
    )
  )
    fail(400, "Keep existing components so linked pages can still render.");
  const blocks = data.components.flatMap((item) => item.blocks);
  await checkLinks(c, s.id, blocks, data);
  const images = [
    ...new Set(blocks.flatMap((b) => (b.image ? [b.image] : []))),
  ];
  if (
    images.length &&
    (await query(
      c,
      "SELECT count(*) n FROM assets WHERE site=? AND id IN (SELECT value FROM json_each(?))",
      s.id,
      JSON.stringify(images),
    ).first<number>("n")) !== images.length
  )
    fail(400, "Select images belonging to this site.");
  const text = JSON.stringify(data);
  const result = await (
    version === 0
      ? query(
          c,
          "INSERT INTO site_design VALUES(?,1,?,?,?) ON CONFLICT(site) DO NOTHING",
          s.id,
          text,
          user,
          Date.now(),
        )
      : query(
          c,
          "UPDATE site_design SET data=?,version=version+1,author=?,updated=? WHERE site=? AND version=?",
          text,
          user,
          Date.now(),
          s.id,
          version,
        )
  ).run();
  if (!result.meta.changes)
    fail(409, "Another designer saved first. Reload the library.");
  return c.json({ version: version + 1, data });
});

import { checkWebP, checkAvif } from "./imageFormats";
import { checkWave, checkClip, clipResponse } from "./clips";
import { Hono } from "hono";
import { z } from "zod";
import { createHash } from "node:crypto";
import { name } from "../../packages/core";
import type { Block } from "../../packages/engine";
import { access, audit, query, fail, type App, type C } from "./service";
export const resources = new Hono<App>();
const id = z
  .string()
  .regex(/^[a-f0-9]{64}\.(woff2|pdf|txt|mp4|wav|webp|avif)$/);
import { copyLimits } from "../../packages/core/capacity";
export const resourceLimit = copyLimits.fileBytes;
const file = z.strictObject({
  name,
  data: z.base64().min(4).max(1333336),
  format: z.enum(["woff2", "pdf", "txt", "mp4", "wav", "webp", "avif"]),
});
export const resourceBackup = file.extend({ id });
export function inspectResource(input: z.infer<typeof file>) {
  const large =
    input.format === "webp" ||
    input.format === "avif" ||
    input.format === "mp4" ||
    input.format === "wav";
  if (!large && input.data.length > 230000)
    fail(400, "Choose a document or font up to 170 KB.");
  const bytes = Buffer.from(input.data, "base64");
  if (large && bytes.length > 1000000)
    fail(400, "Choose an image or clip up to 1 MB.");
  if (input.format === "webp") checkWebP(bytes);
  else if (input.format === "avif") checkAvif(bytes);
  else if (input.format === "wav") checkWave(bytes);
  else if (input.format === "mp4") checkClip(bytes);
  else if (input.format === "woff2") {
    if (
      bytes.length < 48 ||
      bytes.toString("ascii", 0, 4) !== "wOF2" ||
      bytes.readUInt32BE(8) !== bytes.length ||
      !bytes.readUInt16BE(12) ||
      bytes.readUInt32BE(16) > 8000000
    )
      fail(400, "Choose a WOFF2 font.");
  } else if (input.format === "pdf") {
    if (
      bytes.toString("latin1", 0, 5) !== "%PDF-" ||
      !bytes.subarray(-1024).includes("%%EOF")
    )
      fail(400, "Choose a PDF document.");
  } else {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      fail(400, "Choose UTF-8 text.");
    }
    if (bytes.includes(0)) fail(400, "Choose plain text.");
  }
  return {
    bytes,
    id: createHash("sha256").update(bytes).digest("hex") + "." + input.format,
  };
}
export const references = (blocks: Block[]) =>
  new Set(
    blocks.flatMap((b) => [
      ...(b.modernImage ? [b.modernImage] : []),
      ...(b.fontFile ? [b.fontFile] : []),
      ...(b.clip ? [b.clip] : []),
      ...(b.download ? [b.download] : []),
    ]),
  );
export async function checkResources(
  c: C,
  site: string,
  blocks: Block[],
  additional: Iterable<string> = [],
) {
  const ids = references(blocks);
  for (const id of additional) ids.add(id);
  if (!ids.size) return [];
  const rows = await query(
    c,
    "SELECT id,length(data) AS bytes FROM site_resources WHERE site=? AND id IN (SELECT value FROM json_each(?))",
    site,
    JSON.stringify([...ids]),
  ).all<{ id: string; bytes: number }>();
  if (rows.results.length !== ids.size)
    fail(400, "Select images, fonts, clips and documents from this website.");
  return rows.results;
}
export function resourceHeaders(
  key: string,
  live = false,
): Record<string, string> {
  if (key.endsWith(".webp")) return { "Content-Type": "image/webp" };
  if (key.endsWith(".avif")) return { "Content-Type": "image/avif" };
  if (key.endsWith(".wav"))
    return { "Content-Type": "audio/wav", "Accept-Ranges": "bytes" };
  if (key.endsWith(".mp4"))
    return { "Content-Type": "video/mp4", "Accept-Ranges": "bytes" };
  return key.endsWith(".woff2")
    ? {
        "Content-Type": "font/woff2",
        ...(live ? { "Access-Control-Allow-Origin": "*" } : {}),
      }
    : {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": 'attachment; filename="' + key + '"',
      };
}
resources.get("/files", async (c) => {
  const site = await access(c);
  return c.json(
    (
      await query(
        c,
        "SELECT id,name,created,version,length(data) AS bytes FROM site_resources WHERE site=? ORDER BY created DESC",
        site.id,
      ).all()
    ).results,
  );
});
resources.get("/files/:file", async (c) => {
  const s = await access(c),
    key = id.parse(c.req.param("file"));
  const row = await query(
    c,
    "SELECT data FROM site_resources WHERE site=? AND id=?",
    s.id,
    key,
  ).first<{ data: number[] }>();
  if (!row) return c.notFound();
  const headers = {
    ...resourceHeaders(key),
    "Content-Security-Policy": "sandbox; default-src 'none'",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const bytes = new Uint8Array(row.data);
  return key.endsWith(".mp4") || key.endsWith(".wav")
    ? clipResponse(bytes, new Headers(headers), c.req.header("Range"))
    : c.body(bytes, 200, headers);
});
resources.post("/files", async (c) => {
  const s = await access(c, "edit"),
    input = file.parse(await c.req.json());
  const { bytes, id } = inspectResource(input);
  const saved = await query(
    c,
    `INSERT OR IGNORE INTO site_resources(site,id,name,data,created)
SELECT ?,?,?,?,? WHERE (SELECT count(*)<${copyLimits.files} AND coalesce(sum(length(data)),0)+?<=? FROM site_resources WHERE site=?)`,
    s.id,
    id,
    input.name,
    new Uint8Array(bytes),
    Date.now(),
    bytes.length,
    resourceLimit,
    s.id,
  ).run();
  if (
    !saved.meta.changes &&
    !(await query(
      c,
      "SELECT 1 FROM site_resources WHERE site=? AND id=?",
      s.id,
      id,
    ).first())
  )
    fail(409, "Use up to twelve files totaling 2.1 MB per site.");
  if (saved.meta.changes)
    await audit(c, "resource.added." + id, s.workspace, s.id).run();
  return c.json({ id }, saved.meta.changes ? 201 : 200);
});
resources.post("/files/:file", async (c) => {
  const s = await access(c, "edit"),
    key = id.parse(c.req.param("file"));
  const input = z
    .strictObject({ name, version: z.number().int().positive() })
    .parse(await c.req.json());
  const saved = await query(
    c,
    "UPDATE site_resources SET name=?, version=version+1 WHERE site=? AND id=? AND version=?",
    input.name,
    s.id,
    key,
    input.version,
  ).run();
  if (!saved.meta.changes) fail(409, "Refresh the file list before renaming.");
  await audit(c, "resource.renamed." + key, s.workspace, s.id).run();
  return c.json({ version: input.version + 1 });
});

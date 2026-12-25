import { Hono } from "hono";
import { z } from "zod";
import { access, audit, fail, query, type App, type C } from "./service";
import {
  applyExtension,
  operation,
  registry,
  type Registry,
} from "../../packages/sdk/extensions";
export async function extensionsFor(c: C, site: string): Promise<Registry> {
  const row = await query(
    c,
    "SELECT version,registry FROM site_extensions WHERE site=?",
    site,
  ).first<{ version: number; registry: string }>();
  return row
    ? { version: row.version, items: registry.parse(JSON.parse(row.registry)) }
    : { version: 0, items: [] };
}
export const extensions = new Hono<App>();
extensions.get("/extensions", async (c) => {
  const site = await access(c);
  if (site.role !== "content") await access(c, "edit");
  return c.json(await extensionsFor(c, site.id));
});
extensions.post("/extensions", async (c) => {
  const site = await access(c, "manage");
  const { version, change } = z
    .strictObject({
      version: z.number().int().nonnegative(),
      change: operation,
    })
    .parse(await c.req.json());
  const data = await extensionsFor(c, site.id);
  if (version !== data.version)
    fail(409, "Refresh the extension list before changing it.");
  let next: Registry;
  try {
    next = applyExtension(data, change);
  } catch {
    fail(400, "Check the extension ID, version and limit of 12 extensions.");
  }
  const saved = await query(
    c,
    `INSERT INTO site_extensions VALUES(?,?,?) ON CONFLICT(site) DO UPDATE SET version=excluded.version,registry=excluded.registry WHERE site_extensions.version=?`,
    site.id,
    next.version,
    JSON.stringify(next.items),
    version,
  ).run();
  if (!saved.meta.changes)
    fail(409, "Extensions changed. Refresh before retrying.");
  await audit(
    c,
    "extension." +
      change.action +
      "." +
      (change.action === "install" ? change.manifest.id : change.id),
    site.workspace,
    site.id,
  ).run();
  return c.json(next);
});

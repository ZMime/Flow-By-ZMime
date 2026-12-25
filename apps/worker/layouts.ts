import { name } from "../../packages/core";
import { portableLibrary } from "../../packages/engine/design";
import { designFor } from "./design";
import { Hono } from "hono";
import { z } from "zod";
import { layout } from "../../packages/engine/template";
import { type App, type C, access, query, login, audit, fail } from "./service";

export const layouts = new Hono<App>();
async function manager(c: C) {
  const s = await access(c, "manage");
  if (
    s.archived ||
    !(await query(
      c,
      "SELECT 1 FROM workspace_members WHERE workspace=? AND user=? AND role IN ('owner','admin')",
      s.workspace,
      login(c).id,
    ).first())
  )
    fail(404, "Workspace unavailable.");
  return s;
}
layouts.get("/layouts", async (c) => {
  const s = await manager(c);
  return c.json(
    (
      await query(
        c,
        "SELECT t.id,t.title,t.revision,l.created FROM page_templates t JOIN workspace_layouts l USING(workspace,id) WHERE t.workspace=? ORDER BY t.title,t.revision DESC",
        s.workspace,
      ).all()
    ).results,
  );
});
layouts.get("/layouts/:layout", async (c) => {
  const s = await manager(c);
  const row = await query(
    c,
    "SELECT data FROM workspace_layouts WHERE workspace=? AND id=?",
    s.workspace,
    z.uuid().parse(c.req.param("layout")),
  ).first<{ data: string }>();
  if (!row) fail(404, "Template unavailable.");
  return c.json(layout(JSON.parse(row.data)));
});
layouts.post("/layouts", async (c) => {
  const s = await manager(c);
  const raw = await c.req.json();
  let value: ReturnType<typeof layout>;
  try {
    value = layout(raw);
  } catch {
    fail(400, "Choose a valid portable Flow layout.");
  }
  const data = JSON.stringify(value);
  if (new TextEncoder().encode(data).length > 85000)
    fail(
      400,
      "Workspace layouts must fit in 85 KB. Export a local file instead.",
    );
  const id = crypto.randomUUID();
  const result = await query(
    c,
    `INSERT INTO workspace_layouts(workspace,id,title,revision,data,created)
SELECT ?,?,?,?,?,?
WHERE (SELECT count(*) FROM workspace_layouts WHERE workspace=?)<100
AND (SELECT coalesce(max(revision),0) FROM workspace_layouts WHERE workspace=? AND title=?)+1=?`,
    s.workspace,
    id,
    value.title,
    value.revision,
    data,
    Date.now(),
    s.workspace,
    s.workspace,
    value.title,
    value.revision,
  ).run();
  if (!result.meta.changes)
    fail(
      409,
      "Refresh templates and choose the next revision. Each workspace stores up to 100 revisions.",
    );
  await audit(c, "layout.saved." + id, s.workspace, s.id).run();
  return c.json({ id, revision: value.revision }, 201);
});

layouts.get("/libraries", async (c) => {
  const site = await manager(c);
  const list = await query(
    c,
    "SELECT id,title,revision,created FROM workspace_libraries WHERE workspace=? ORDER BY title,revision DESC",
    site.workspace,
  ).all();
  return c.json(list.results);
});
layouts.get("/libraries/:revision", async (c) => {
  const site = await manager(c);
  const raw = await query(
    c,
    "SELECT data FROM workspace_libraries WHERE workspace=? AND id=?",
    site.workspace,
    z.uuid().parse(c.req.param("revision")),
  ).first<string>("data");
  if (!raw) fail(404, "Library revision unavailable.");
  return c.json(portableLibrary(JSON.parse(raw)));
});
layouts.post("/libraries", async (c) => {
  const s = await manager(c);
  const { title, revision, version } = z
    .strictObject({
      title: name,
      revision: z.number().int().positive(),
      version: z.number().int().positive(),
    })
    .parse(await c.req.json());
  const source = await designFor(c, s.id);
  if (source.version !== version)
    fail(409, "Reload the latest site library before sharing.");
  const snapshot = { format: "flow-library", schema: 1, data: source.data };
  try {
    portableLibrary(snapshot);
  } catch {
    fail(
      400,
      "Remove site-specific media, downloads and collections before sharing a library of up to 245 KB.",
    );
  }
  const id = crypto.randomUUID();
  const saved = await query(
    c,
    `INSERT INTO workspace_libraries(workspace,id,title,revision,data,created)
 SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM workspace_libraries WHERE workspace=?)<100
 AND (SELECT coalesce(max(revision),0) FROM workspace_libraries WHERE workspace=? AND title=?)+1=?
 AND EXISTS(SELECT 1 FROM site_design WHERE site=? AND version=?)`,
    s.workspace,
    id,
    title,
    revision,
    JSON.stringify(snapshot),
    Date.now(),
    s.workspace,
    s.workspace,
    title,
    revision,
    s.id,
    version,
  ).run();
  if (!saved.meta.changes)
    fail(
      409,
      "Refresh the library and use the next revision. A workspace supports 100 snapshots.",
    );
  await audit(c, "library.shared." + id, s.workspace, s.id).run();
  return c.json({ id, revision }, 201);
});

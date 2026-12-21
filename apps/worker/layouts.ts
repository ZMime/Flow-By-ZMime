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
        "SELECT id,title,revision,created FROM workspace_layouts WHERE workspace=? ORDER BY title,revision DESC",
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

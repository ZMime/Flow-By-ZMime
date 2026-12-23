import { z } from "zod";
import { access, fail, login, query, type Bindings, type C } from "./service";

export async function policy(env: Bindings, site: string) {
  const row = await env.DB.prepare(
    "SELECT p.version,p.strict,p.budget FROM sites s LEFT JOIN performance_policy p ON p.workspace=s.workspace WHERE s.id=?",
  )
    .bind(site)
    .first<{
      version: number | null;
      strict: number | null;
      budget: number | null;
    }>();
  if (!row) fail(404, "Website unavailable.");
  return {
    version: row.version ?? 0,
    strict: row.strict === 1,
    budget: row.budget ?? 200000,
  };
}
export async function changePolicy(c: C) {
  const site = await access(c, "manage");
  const input = z
    .strictObject({
      workspace: z.uuid(),
      version: z.number().int().nonnegative(),
      strict: z.boolean(),
      budget: z.number().int().min(1000).max(200000),
    })
    .parse(await c.req.json());
  if (input.workspace !== site.workspace)
    fail(409, "Workspace changed. Refresh the website.");
  const sql =
    input.version === 0
      ? "INSERT INTO performance_policy(workspace,strict,budget,version) SELECT s.workspace,?,?,1 FROM sites s JOIN workspace_members m ON m.workspace=s.workspace WHERE s.id=? AND s.workspace=? AND m.user=? AND s.archived=0 ON CONFLICT(workspace) DO NOTHING"
      : "UPDATE performance_policy SET strict=?,budget=?,version=version+1 WHERE workspace=(SELECT s.workspace FROM sites s JOIN workspace_members m ON m.workspace=s.workspace WHERE s.id=? AND s.workspace=? AND m.user=? AND s.archived=0) AND version=?";
  const [result] = await c.env.DB.batch([
    query(
      c,
      sql,
      Number(input.strict),
      input.budget,
      site.id,
      site.workspace,
      login(c).id,
      ...(input.version ? [input.version] : []),
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      login(c).id,
      "performance." + (input.strict ? "strict" : "warn") + "." + input.budget,
      site.workspace,
      site.id,
      Date.now(),
    ),
  ]);
  if (result.meta.changes !== 1)
    fail(409, "Performance policy changed. Reopen release review.");
  return c.json({ ok: true });
}

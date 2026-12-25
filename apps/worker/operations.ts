import { Hono } from "hono";
import { z } from "zod";
import { access, fail, login, query, type App, type C } from "./service";

export const operations = new Hono<App>();

async function requireOwner(c: C) {
  const id = login(c).id;
  if (
    !(await query(c, "SELECT 1 FROM installations WHERE owner=?", id).first())
  )
    fail(404, "Installation owner required.");
  return id;
}
operations.get("/installation/settings", async (c) => {
  await requireOwner(c);
  const row = await query(
    c,
    `SELECT s.version,s.announcement,i.enabled invitations,m.enabled connections
    FROM installation_settings s JOIN feature_flags i ON i.installation=s.installation AND i.feature='invitations'
    JOIN feature_flags m ON m.installation=s.installation AND m.feature='connections' WHERE s.installation=1`,
  ).first();
  if (!row) fail(503, "Check installation settings and migrations.");
  return c.json({
    ...row,
    invitations: !!row.invitations,
    connections: !!row.connections,
  });
});
operations.post("/installation/settings", async (c) => {
  const actor = await requireOwner(c);
  const input = z
    .strictObject({
      version: z.int().positive(),
      announcement: z.string().trim().max(240),
      invitations: z.boolean(),
      connections: z.boolean(),
    })
    .parse(await c.req.json());
  // The first write must win the version race. Each following statement
  // depends on the previous row count within the same D1 transaction.
  const [saved] = await c.env.DB.batch([
    query(
      c,
      `UPDATE installation_settings SET version=version+1,announcement=?
      WHERE installation=1 AND version=? AND EXISTS(SELECT 1 FROM installations WHERE owner=?)
      AND (SELECT count(*) FROM feature_flags WHERE installation=1)=2 RETURNING version`,
      input.announcement,
      input.version,
      actor,
    ),
    ...(["invitations", "connections"] as const).map((feature) =>
      query(
        c,
        "UPDATE feature_flags SET enabled=? WHERE installation=1 AND feature=? AND changes()=1",
        Number(input[feature]),
        feature,
      ),
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,created) SELECT ?,'installation.settings',? WHERE changes()=1",
      actor,
      Date.now(),
    ),
  ]);
  if (!saved.results.length)
    fail(409, "Settings changed. Reload before saving again.");
  return c.json({ version: input.version + 1 });
});

export const beforeId = z.coerce
  .number()
  .int()
  .positive()
  .default(Number.MAX_SAFE_INTEGER);
operations.get("/sites/:id/jobs", async (c) => {
  const site = await access(c, "manage");
  const before = beforeId.parse(c.req.query("before"));
  const rows = await query(
    c,
    "SELECT id,release,state,due,recorded FROM publishing_jobs WHERE site=? AND id<? ORDER BY id DESC LIMIT 21",
    site.id,
    before,
  ).all();
  return c.json({
    items: rows.results.slice(0, 20),
    more: rows.results.length > 20,
  });
});

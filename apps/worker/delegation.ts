import { Hono } from "hono";
import { z } from "zod";
import { email } from "../../packages/core";
import {
  access,
  fail,
  login,
  query,
  throttle,
  type App,
  type C,
} from "./service";
import { readPage, savePage } from "./content";
import { draft } from "../../packages/engine";
export const delegation = new Hono<App>();
async function authority(c: C) {
  const actor = login(c).id;
  const scope = z
    .union([z.literal("installation"), z.uuid()])
    .parse(c.req.param("scope"));
  const installation = scope === "installation";
  const permitted = installation
    ? query(c, "SELECT 1 FROM installations WHERE owner=?", actor)
    : query(
        c,
        "SELECT 1 FROM workspace_members WHERE workspace=? AND user=? AND role='owner'",
        scope,
        actor,
      );
  if (!(await permitted.first())) fail(404, "Owner access required.");
  return { scope, actor, installation };
}
delegation.get("/administrators/:scope", async (c) => {
  const { scope, installation } = await authority(c);
  const list = installation
    ? query(
        c,
        "SELECT u.id,u.name,u.email FROM super_admins a JOIN users u ON u.id=a.user ORDER BY u.id",
      )
    : query(
        c,
        "SELECT u.id,u.name,u.email FROM workspace_members m JOIN users u ON u.id=m.user WHERE m.workspace=? AND m.role='admin' ORDER BY u.id",
        scope,
      );
  c.header("Cache-Control", "private, no-store");
  return c.json((await list.all()).results);
});
delegation.post("/administrators/:scope", async (c) => {
  const { scope, actor, installation } = await authority(c);
  const input = z
    .strictObject({
      user: z.uuid(),
      email,
      action: z.enum(["grant", "revoke"]),
      confirm: z.literal(true),
    })
    .parse(await c.req.json());
  if (actor === input.user) fail(400, "You cannot change your own ownership.");
  const grant = input.action === "grant",
    now = Date.now();
  const update = installation
    ? grant
      ? query(
          c,
          `INSERT INTO super_admins(user,granted_by,created)
 SELECT u.id,i.owner,? FROM installations i JOIN users u ON u.id=? AND u.email=? WHERE i.owner=?
 ON CONFLICT DO NOTHING`,
          now,
          input.user,
          input.email,
          actor,
        )
      : query(
          c,
          "DELETE FROM super_admins WHERE user=? AND user IN (SELECT id FROM users WHERE email=?) AND EXISTS(SELECT 1 FROM installations WHERE owner=?)",
          input.user,
          input.email,
          actor,
        )
    : grant
      ? query(
          c,
          `INSERT INTO workspace_members(workspace,user,role)
 SELECT m.workspace,u.id,'admin' FROM workspace_members m JOIN users u ON u.id=? AND u.email=?
 WHERE m.workspace=? AND m.user=? AND m.role='owner' ON CONFLICT DO NOTHING`,
          input.user,
          input.email,
          scope,
          actor,
        )
      : query(
          c,
          `DELETE FROM workspace_members WHERE workspace=? AND user=? AND role='admin' AND user IN (SELECT id FROM users WHERE email=?)
 AND EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace=? AND m.user=? AND m.role='owner')`,
          scope,
          input.user,
          input.email,
          scope,
          actor,
        );
  const [saved] = await c.env.DB.batch([
    update,
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,created) SELECT ?,?,?,? WHERE changes()=1",
      actor,
      (installation ? "super_admin." : "workspace_admin.") +
        input.action +
        "." +
        input.user,
      installation ? null : scope,
      now,
    ),
  ]);
  if (!saved.meta.changes)
    fail(
      409,
      "Check the account ID, email and current administrator list. No change was made.",
    );
  return c.json({ ok: true });
});

const pagePath = "/sites/:id/pages/:page";
const version = z.int().positive();
const copy = z.strictObject({
  version,
  title: draft.shape.title,
  changes: z
    .array(z.strictObject({ id: z.uuid(), text: z.string().max(20000) }))
    .max(150),
});
const metadata = z.strictObject({
  version,
  title: z.string().trim().max(120),
  description: z.string().max(320),
  noindex: z.boolean(),
});
import { textTags } from "../../packages/core";
delegation.post(pagePath + "/copy", async (c) => {
  const site = await access(c, "copy");
  const input = copy.parse(await c.req.json());
  const p = await readPage(c, site.id, z.uuid().parse(c.req.param("page")));
  if (p.version !== input.version || p.archived)
    fail(409, "This draft changed. Reopen it before editing.");
  const ids = new Set<string>();
  for (const change of input.changes) {
    const block = p.document.blocks.find((b) => b.id === change.id);
    if (
      !block ||
      block.instance ||
      block.rich ||
      !textTags.includes(block.tag) ||
      ids.has(change.id)
    )
      fail(400, "Choose editable text on this draft.");
    ids.add(change.id);
    block.text = change.text;
  }
  const data = draft.parse({
    kind: p.kind,
    slug: p.slug,
    title: input.title,
    document: p.document,
  });
  return c.json(
    await savePage(c, site.id, p.id, {
      ...data,
      version: input.version,
      archived: false,
    }),
  );
});
delegation.post(pagePath + "/metadata", async (c) => {
  const site = await access(c, "metadata");
  const input = metadata.parse(await c.req.json());
  const p = await readPage(c, site.id, z.uuid().parse(c.req.param("page")));
  if (p.version !== input.version || p.archived)
    fail(409, "This draft changed. Reopen it before editing.");
  const document = {
    ...p.document,
    description: input.description,
    noindex: input.noindex,
    search: { ...p.document.search, title: input.title || undefined },
  };
  const data = draft.parse({
    kind: p.kind,
    slug: p.slug,
    title: p.title,
    document,
  });
  return c.json(
    await savePage(c, site.id, p.id, {
      ...data,
      version: input.version,
      archived: false,
    }),
  );
});
delegation.get(pagePath + "/notes", async (c) => {
  const site = await access(c, "review");
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(10000)
    .default(0)
    .parse(c.req.query("offset"));
  const own = site.role === "client";
  const rows = await query(
    c,
    `SELECT n.id,n.revision,n.body,n.created,n.resolved,u.name FROM review_notes n JOIN users u ON u.id=n.author
 WHERE n.site=? AND n.page=?` +
      (own ? " AND n.author=?" : "") +
      " ORDER BY n.created DESC,n.id DESC LIMIT 26 OFFSET ?",
    site.id,
    z.uuid().parse(c.req.param("page")),
    ...(own ? [login(c).id] : []),
    offset,
  ).all();
  c.header("Cache-Control", "private, no-store");
  return c.json({
    notes: rows.results.slice(0, 25),
    more: rows.results.length > 25,
  });
});
delegation.post(pagePath + "/notes", async (c) => {
  const site = await access(c, "review");
  const input = z
    .strictObject({ version, body: z.string().trim().min(1).max(1000) })
    .parse(await c.req.json());
  await throttle(c, "note:" + login(c).id, 30);
  const id = crypto.randomUUID();
  const result = await query(
    c,
    `INSERT INTO review_notes(site,page,revision,id,author,body,created)
 SELECT site,id,version,?,?,?,? FROM pages WHERE site=? AND id=? AND version=? AND archived=0`,
    id,
    login(c).id,
    input.body,
    Date.now(),
    site.id,
    z.uuid().parse(c.req.param("page")),
    input.version,
  ).run();
  if (!result.meta.changes)
    fail(
      409,
      "This draft changed. Review the latest version before commenting.",
    );
  return c.json({ id }, 201);
});
delegation.post(pagePath + "/notes/:note/resolve", async (c) => {
  const site = await access(c, "edit");
  const result = await query(
    c,
    "UPDATE review_notes SET resolved=? WHERE site=? AND page=? AND id=? AND resolved IS NULL",
    Date.now(),
    site.id,
    z.uuid().parse(c.req.param("page")),
    c.req.param("note"),
  ).run();
  if (!result.meta.changes) fail(409, "Note unavailable or already resolved.");
  return c.json({ ok: true });
});

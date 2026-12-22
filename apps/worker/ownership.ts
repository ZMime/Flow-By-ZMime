import { Hono } from "hono";
import { z } from "zod";
import { access, fail, login, query, type App, type C } from "./service";
import { domainMap } from "./domains";
export const ownership = new Hono<App>();
const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("offer"), user: z.uuid() }),
  z.strictObject({
    action: z.enum(["cancel", "decline", "accept"]),
    id: z.uuid(),
  }),
]);
function checkBindings(c: C, site: string) {
  if (
    Object.values(domainMap(c)).includes(site) ||
    Object.hasOwn(JSON.parse(c.env.FLOW_RELEASE_WEBHOOKS || "{}"), site) ||
    Object.hasOwn(JSON.parse(c.env.FLOW_FORM_DELIVERY || "{}"), site)
  )
    fail(
      409,
      "Disconnect custom domains, release webhooks and form delivery before transferring this site.",
    );
}
const ready = `NOT EXISTS(SELECT 1 FROM scheduled_publications WHERE site=? AND state IN ('pending','running'))`;
ownership.get("/ownership", async (c) => {
  const s = await access(c),
    actor = login(c).id;
  const offer = await query(
    c,
    `SELECT id,expires,recipient FROM site_transfers WHERE site=? AND source=? AND state='pending' AND expires>? AND (recipient=? OR sender=?)`,
    s.id,
    s.workspace,
    Date.now(),
    actor,
    actor,
  ).first();
  return c.json({ offer });
});
ownership.post("/ownership", async (c) => {
  const s = await access(c),
    actor = login(c).id,
    data = input.parse(await c.req.json()),
    now = Date.now();
  if (data.action === "offer") {
    if (s.role !== "owner" || actor === data.user)
      fail(404, "Owner access required.");
    checkBindings(c, s.id);
    const id = crypto.randomUUID();
    const [, result] = await c.env.DB.batch([
      query(
        c,
        "UPDATE site_transfers SET state='cancelled' WHERE site=? AND state='pending' AND expires<=?",
        s.id,
        now,
      ),
      query(
        c,
        `INSERT INTO site_transfers(id,site,source,sender,recipient,expires)
 SELECT ?,s.id,s.workspace,w.user,m.user,? FROM sites s JOIN workspace_members w ON w.workspace=s.workspace JOIN site_members m ON m.site=s.id
 WHERE s.id=? AND s.workspace=? AND s.archived=0 AND w.role='owner' AND w.user=? AND m.user=? AND ${ready}
 ON CONFLICT DO NOTHING`,
        id,
        now + 86400000,
        s.id,
        s.workspace,
        actor,
        data.user,
        s.id,
      ),
      query(
        c,
        "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
        actor,
        "transfer.offered." + id,
        s.workspace,
        s.id,
        now,
      ),
    ]);
    if (!result.meta.changes)
      fail(
        409,
        "Check the collaborator, pending offers and publishing schedule.",
      );
    return c.json({ id }, 201);
  }
  if (data.action === "accept") {
    checkBindings(c, s.id);
    const destination = crypto.randomUUID();
    const [result] = await c.env.DB.batch([
      query(
        c,
        `UPDATE site_transfers SET state='accepted',destination=?
 WHERE id=? AND site=? AND source=? AND recipient=? AND state='pending' AND expires>?
 AND EXISTS(SELECT 1 FROM sites s JOIN workspace_members w ON w.workspace=s.workspace JOIN site_members m ON m.site=s.id
 WHERE s.id=site_transfers.site AND s.workspace=site_transfers.source AND s.archived=0 AND w.role='owner' AND w.user=site_transfers.sender AND m.user=site_transfers.recipient)
 AND ${ready}`,
        destination,
        data.id,
        s.id,
        s.workspace,
        actor,
        now,
        s.id,
      ),
      ...["mcp_connections", "integration_keys", "site_members"].map((table) =>
        query(
          c,
          `DELETE FROM ${table} WHERE site=? AND EXISTS(SELECT 1 FROM site_transfers WHERE id=? AND destination=? AND state='accepted')`,
          s.id,
          data.id,
          destination,
        ),
      ),
    ]);
    if (!result.meta.changes)
      fail(
        409,
        "Offer unavailable. Check the publishing schedule and refresh.",
      );
    return c.json({ workspace: destination });
  }
  const cancel = data.action === "cancel";
  const [result] = await c.env.DB.batch([
    query(
      c,
      `UPDATE site_transfers SET state=? WHERE site=? AND source=? AND id=? AND ${cancel ? "sender" : "recipient"}=? AND state='pending' AND expires>?`,
      cancel ? "cancelled" : "declined",
      s.id,
      s.workspace,
      data.id,
      actor,
      now,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      actor,
      "transfer." + data.action + "." + data.id,
      s.workspace,
      s.id,
      now,
    ),
  ]);
  if (!result.meta.changes) fail(409, "Offer unavailable.");
  return c.json({ ok: true });
});

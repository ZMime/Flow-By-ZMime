import { Hono } from "hono";
import { z } from "zod";
import { digest } from "../../packages/auth";
import { access, fail, login, query, throttle, type App } from "./service";
export const team = new Hono<App>();
import { collaborator as role, legacyRole } from "../../packages/core";
team.get("/sites/:id/invitations", async (c) => {
  const s = await access(c, "team");
  const rows = await query(
    c,
    "SELECT digest,coalesce(r.role,i.role) role,expires FROM invitations i LEFT JOIN invitation_roles r USING(digest) WHERE site=? AND claimed IS NULL AND expires>? ORDER BY expires DESC LIMIT 100",
    s.id,
    Date.now(),
  ).all<{ digest: string; role: string; expires: number }>();
  return c.json(
    rows.results.map(({ digest: key, ...info }) => ({
      ...info,
      id: digest("invitation:" + key),
    })),
  );
});
team.post("/sites/:id/invitations/revoke", async (c) => {
  const s = await access(c, "team");
  const { id } = z
    .strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/) })
    .parse(await c.req.json());
  const now = Date.now();
  const list = await query(
    c,
    "SELECT digest FROM invitations WHERE site=? AND claimed IS NULL AND expires>? ORDER BY expires DESC LIMIT 100",
    s.id,
    now,
  ).all<{ digest: string }>();
  const key = list.results.find(
    (r) => digest("invitation:" + r.digest) === id,
  )?.digest;
  if (!key) fail(404, "Invitation unavailable.");
  const [row] = await c.env.DB.batch([
    query(
      c,
      "UPDATE invitations SET expires=0 WHERE site=? AND digest=? AND claimed IS NULL AND expires>?",
      s.id,
      key,
      now,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,'invitation.revoked',?,?,? WHERE changes()=1",
      login(c).id,
      s.workspace,
      s.id,
      now,
    ),
  ]);
  if (!row.meta.changes) fail(409, "Invitation already used or revoked.");
  return c.json({ ok: true });
});
team.post("/sites/:id/members/role", async (c) => {
  const s = await access(c, "team");
  const input = z
    .strictObject({ user: z.uuid(), previous: role, role })
    .parse(await c.req.json());
  if (input.previous === input.role) fail(400, "Choose a different role.");
  const [changed] = await c.env.DB.batch([
    query(
      c,
      "UPDATE site_members SET role=? WHERE site=? AND user=? AND coalesce((SELECT r.role FROM collaborator_roles r WHERE r.site=site_members.site AND r.user=site_members.user),role)=? AND NOT EXISTS(SELECT 1 FROM workspace_members w WHERE w.workspace=? AND w.user=site_members.user)",
      legacyRole(input.role),
      s.id,
      input.user,
      input.previous,
      s.workspace,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      login(c).id,
      "member." + input.user + "." + input.previous + "." + input.role,
      s.workspace,
      s.id,
      Date.now(),
    ),
    ...(legacyRole(input.role) === input.role
      ? []
      : [
          query(
            c,
            "INSERT INTO collaborator_roles SELECT ?,?,? WHERE changes()=1",
            s.id,
            input.user,
            input.role,
          ),
        ]),
  ]);
  if (!changed.meta.changes)
    fail(409, "Membership changed. Refresh the list before trying again.");
  return c.json({ ok: true });
});
team.post("/invitation", async (c) => {
  const user = login(c);
  await throttle(c, "invitation", 20);
  const input = z
    .strictObject({
      code: z.string().regex(/^[a-f0-9]{64}$/),
      accept: z.boolean(),
    })
    .parse(await c.req.json());
  const key = digest(input.code);
  const invitation = await query(
    c,
    `SELECT s.id,s.name,s.workspace,coalesce(r.role,i.role) role,i.expires FROM invitations i LEFT JOIN invitation_roles r USING(digest) JOIN sites s ON i.site=s.id
 WHERE i.digest=? AND i.claimed IS NULL AND i.expires>? AND s.archived=0
 AND NOT EXISTS(SELECT 1 FROM site_members sm WHERE sm.site=s.id AND sm.user=?)
 AND NOT EXISTS(SELECT 1 FROM workspace_members w WHERE w.workspace=s.workspace AND w.user=?)`,
    key,
    Date.now(),
    user.id,
    user.id,
  ).first<{
    id: string;
    name: string;
    workspace: string;
    role: string;
    expires: number;
  }>();
  if (!invitation)
    fail(409, "This invitation is unavailable or you already have access.");
  if (!input.accept) return c.json(invitation);
  const now = Date.now();
  const [claim] = await c.env.DB.batch([
    query(
      c,
      `UPDATE invitations SET claimed=? WHERE digest=? AND claimed IS NULL AND expires>? AND site=?
 AND EXISTS(SELECT 1 FROM sites WHERE id=? AND archived=0 AND workspace=?)
 AND NOT EXISTS(SELECT 1 FROM site_members WHERE site=? AND user=?)
 AND NOT EXISTS(SELECT 1 FROM workspace_members WHERE workspace=? AND user=?)`,
      user.id,
      key,
      now,
      invitation.id,
      invitation.id,
      invitation.workspace,
      invitation.id,
      user.id,
      invitation.workspace,
      user.id,
    ),
    query(
      c,
      "INSERT INTO site_members(site,user,role) SELECT site,claimed,role FROM invitations WHERE digest=? AND claimed=? AND changes()=1",
      key,
      user.id,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      user.id,
      "invitation.accepted." + invitation.role,
      invitation.workspace,
      invitation.id,
      now,
    ),
    query(
      c,
      "INSERT INTO collaborator_roles SELECT i.site,i.claimed,r.role FROM invitations i JOIN invitation_roles r USING(digest) WHERE i.digest=? AND i.claimed=? AND changes()=1",
      key,
      user.id,
    ),
  ]);
  if (!claim.meta.changes) fail(409, "This invitation is no longer available.");
  return c.json({ id: invitation.id });
});

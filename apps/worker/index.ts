import { reserveLogin, resetLogin } from "./loginLimit";
import { monitor } from "../../packages/core/cloudflare";
import { operations } from "./operations";
import { searchContent, notifications, acknowledge } from "./navigation";
import { pageAccess, limitUnlock } from "./pageAccess";
import { domainMap, httpsTarget, reviewMap } from "./domains";
import { mediaOrigin } from "../../packages/core/importMedia";
import { ownership } from "./ownership";
export { SiteInsights } from "./insights";
import { hostingPlan, selectedSites } from "../../packages/core/hosting";
import { collaborator, legacyRole } from "../../packages/core";
import { delegation } from "./delegation";
import { catalog } from "./catalog";
import { version } from "../../package.json";
import { budget } from "./usage";
import { imports } from "./collectionTools";
import { extensions } from "./extensions";
import { approvals } from "./publicationTools";
import { resources } from "./resources";
import { layouts } from "./layouts";
import { keys, external, writeDraft } from "./integrations";
import { federatedRoutes } from "./federated";
import { accountEmail } from "./accountEmail";
import { challenge } from "./challenge";
import { passkeyRoutes } from "./passkeys";
import { factors, requireFactor } from "./authenticator";
import { analytics } from "./analytics";
import { notices, dailyCheck } from "./notices";
import { expireSubmissions } from "./retention";
import { submissions } from "./forms";
import { designs } from "./design";
import {
  dailyBackup,
  cleanRetired,
  backups,
  importSite,
  exportWorkspace,
} from "./backups";
import { team } from "./team";
import { oauth, consent } from "./oauth";
import { connections, mcp, discovery } from "./mcp";
import { publishing, publicRoute } from "./publishing";
import { content } from "./content";
import { site } from "./createSite";
import { proposals } from "./provision";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { getCookie, setCookie } from "hono/cookie";
import { bodyLimit } from "hono/body-limit";
import { workerMetrics } from "./workerMetrics";
import { formKeys } from "./formChallenge";
import { z } from "zod";
import {
  access,
  audit,
  fail,
  login,
  query,
  sitesFor,
  throttle,
  type App,
  type C,
} from "./service";
import {
  digest,
  equal,
  hashPassword,
  token,
  verify,
} from "../../packages/auth";
import {
  email,
  identity,
  name,
  password,
  setup,
  siteInput,
  type User,
} from "../../packages/core";
const app = new Hono<App>();
const api = new Hono<App>();
const uuid = () => crypto.randomUUID();
const local = (url: URL) => ["localhost", "127.0.0.1"].includes(url.hostname);
const cookieName = (c: C) =>
  local(new URL(c.req.url)) ? "flow-local" : "__Host-flow";
function cookie(c: C, value: string) {
  setCookie(c, cookieName(c), value, {
    httpOnly: true,
    path: "/",
    sameSite: "Lax",
    secure: !local(new URL(c.req.url)),
    maxAge: value ? 86400 : 0,
  });
}
function session(c: C, secret: string, user: string, epoch = 0) {
  return query(
    c,
    "INSERT INTO sessions VALUES(?,?,?,?)",
    digest(secret),
    user,
    epoch,
    Date.now() + 86400000,
  );
}
function newUser(c: C, user: string, data: z.infer<typeof identity>) {
  return query(
    c,
    "INSERT INTO users(id,name,email,password) VALUES(?,?,?,?)",
    user,
    data.name,
    data.email,
    hashPassword(data.password),
  );
}
function workspace(c: C, id: string, label: string, user: string) {
  return [
    query(c, "INSERT INTO workspaces VALUES(?,?)", id, label),
    query(c, "INSERT INTO workspace_members VALUES(?,?,'owner')", id, user),
    audit(c, "workspace.created", id, null, user),
  ];
}
async function storage(c: C) {
  try {
    await c.env.BUCKET.head("_health");
    return true;
  } catch {
    return false;
  }
}
app.onError((e, c) => {
  if (e instanceof HTTPException) return c.json({ error: e.message }, e.status);
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return c.json(
      {
        error:
          "Check your entries. " +
          (e instanceof z.ZodError
            ? e.issues[0].path.join(" ") + " is invalid."
            : "Expected JSON."),
      },
      400,
    );
  if (e.message.includes("flow_invites_paused"))
    return c.json(
      {
        error:
          "The installation owner paused new invitations. Existing links are unchanged.",
      },
      409,
    );
  if (e.message.includes("flow_connections_paused"))
    return c.json(
      {
        error:
          "The installation owner paused new MCP connections. Existing access is unchanged.",
      },
      409,
    );
  if (/UNIQUE constraint|FOREIGN KEY constraint/.test(e.message))
    return c.json(
      {
        error:
          "Already in use or changed in another window. Refresh and try again.",
      },
      409,
    );
  return c.json(
    {
      error:
        "Service unavailable. Check your database migrations and storage connection, then retry.",
    },
    503,
  );
});
app.use("*", (c, next) =>
  c.req.method === "POST" && c.req.path.includes("/_unlock/")
    ? limitUnlock(c, next)
    : next(),
);
app.use("*", async (c, next) => {
  const url = new URL(c.req.url);
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Cache-Control", "private,no-store");
  const turnstile = c.env.FLOW_TURNSTILE_KEY
    ? " https://challenges.cloudflare.com"
    : "";
  c.header(
    "Content-Security-Policy",
    "default-src 'self';script-src 'self'" +
      turnstile +
      ";style-src 'self' 'unsafe-inline';img-src 'self' data: blob:;frame-src 'self' blob:" +
      turnstile +
      ";object-src 'none';base-uri 'none';form-action 'self';frame-ancestors 'none'",
  );
  if (
    /^\/assets\/(?:mediaDownload|domainProbe)-[a-zA-Z0-9_-]+\.js$/.test(
      url.pathname,
    )
  ) {
    const origin = mediaOrigin(url.searchParams.get("source") || "");
    if (!origin) return c.notFound();
    c.header(
      "Content-Security-Policy",
      "default-src 'none';connect-src " + origin + ";frame-ancestors 'none'",
    );
  }
  if (!local(url) && url.protocol !== "https:") {
    const map = domainMap(c);
    const target = httpsTarget(
      map,
      url,
      c.req.method,
      reviewMap(c, map)[url.host] ? undefined : c.env.FLOW_ALIAS_REDIRECTS,
    );
    return target ? c.redirect(target, 308) : c.notFound();
  }
  const published = await publicRoute(c);
  if (published) return published;
  if (
    c.env.FLOW_ADMIN_HOST
      ? url.host !== c.env.FLOW_ADMIN_HOST
      : !local(url) &&
        !/^[-a-z0-9]+\.[-a-z0-9]+\.workers\.dev$/.test(url.hostname)
  )
    return c.notFound();
  const origin = await query(
    c,
    "SELECT origin FROM installations WHERE singleton=1",
  ).first<string>("origin");
  if (origin && url.origin !== origin) return c.notFound();
  c.set("origin", origin);
  await next();
});
api.use("*", (c, next) =>
  bodyLimit({
    maxSize:
      c.req.path === "/api/v1/imports"
        ? 8100000
        : /^\/api\/v1\/sites\/[a-f0-9-]{36}\/files$/.test(c.req.path)
          ? 1340000
          : 256000,
    onError: (c) => c.json({ error: "Request too large." }, 413),
  })(c, next),
);
api.use("*", async (c, next) => {
  if (c.req.method !== "GET") {
    if (
      c.req.header("Origin") !== new URL(c.req.url).origin ||
      c.req.header("content-type")?.split(";")[0] !== "application/json"
    )
      fail(403, "Use the original Flow window and try again.");
    await throttle(c, "write", 180);
  }
  const secret = getCookie(c, cookieName(c));
  c.set("session", digest(secret || ""));
  c.set(
    "user",
    secret
      ? await query(
          c,
          "SELECT u.name,u.email,u.id FROM sessions s JOIN users u ON s.user=u.id AND s.epoch=u.epoch WHERE s.digest=? AND expires>?",
          digest(secret),
          Date.now(),
        ).first<User>()
      : null,
  );
  await next();
});
api.post("/search", searchContent);
api.get("/notifications", notifications);
api.post("/notifications/read", acknowledge);
api.route("/", operations);
api.get("/state", async (c) => {
  const user = c.get("user");
  return c.json({
    version,
    installed: !!c.get("origin"),
    account: user
      ? await query(
          c,
          "SELECT a.last_login AS lastLogin,a.method,s.announcement FROM accounts a CROSS JOIN installation_settings s WHERE a.user=? AND s.installation=1",
          user.id,
        ).first()
      : null,
    brand: z.string().trim().min(1).max(32).safeParse(c.env.FLOW_BRAND).data,
    federated: !!c.env.FLOW_LOGIN_OIDC,
    challengeKey: c.env.FLOW_TURNSTILE_KEY,
    accountEmail: !!c.env.FLOW_ACCOUNT_EMAIL,
    verifiedEmail:
      !!c.env.FLOW_ACCOUNT_EMAIL &&
      !!user &&
      !!(await query(
        c,
        "SELECT 1 FROM verified_addresses WHERE user=? AND email=?",
        user.id,
        user.email,
      ).first()),
    superAdmin:
      !!user &&
      !!(await query(
        c,
        "SELECT 1 FROM super_admins WHERE user=?",
        user.id,
      ).first()),
    installationOwner:
      !!user &&
      !!(await query(
        c,
        "SELECT 1 FROM installations WHERE owner=?",
        user.id,
      ).first()),
    host: new URL(c.req.url).host,
    database:
      (await query(
        c,
        "SELECT count(*) n FROM sqlite_schema WHERE type='table' AND name IN ('installations','pages','releases','mcp_connections','backups','site_design','release_contents','scheduled_publications','release_forms','form_submissions','mcp_design_grants','mcp_workflow_grants','mcp_draft_requests','mcp_library_grants','collection_item_versions','collaborator_roles','usage_counters','feature_flags','publishing_jobs')",
      ).first<number>("n")) === 19,
    ready: z.string().min(32).max(256).safeParse(c.env.FLOW_SETUP_KEY).success,
    storage: await storage(c),
    user,
    workspaces: user
      ? (
          await query(
            c,
            "SELECT w.*,m.role FROM workspaces w JOIN workspace_members m ON w.id=m.workspace WHERE m.user=? ORDER BY w.rowid",
            user.id,
          ).all()
        ).results
      : [],
    sites: user ? await sitesFor(c) : [],
  });
});
api.get("/infrastructure", async (c) => {
  if (
    !(await query(
      c,
      "SELECT 1 FROM installations WHERE owner=? OR EXISTS(SELECT 1 FROM super_admins WHERE user=?)",
      login(c).id,
      login(c).id,
    ).first())
  )
    fail(404, "Owner access required.");
  let routing: { hosts: number; inactive: number } | null = null;
  try {
    const targets = Object.values(domainMap(c));
    const inactive = targets.length
      ? await query(
          c,
          "SELECT count(*) n FROM json_each(?) h LEFT JOIN sites s ON h.value=s.id WHERE s.id IS NULL OR s.archived=1",
          JSON.stringify(targets),
        ).first<number>("n")
      : 0;
    routing = { hosts: targets.length, inactive: inactive ?? 0 };
  } catch {
    /* A malformed mapping should not hide other checks. */
  }
  const measured = await query(
    c,
    `SELECT
    (SELECT count(*) FROM sites WHERE archived=0) sites,
    (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('collection_item_versions','collaborator_roles')) catalogTables,
    (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('backup_schedules','integration_writes','page_access','performance_policy','mcp_draft_writes')) recentTables,
    (SELECT count(*) FROM sqlite_schema WHERE type='table' AND name IN ('release_events','site_transfers','workspace_libraries')) versionTables,
    (SELECT count(*) FROM sites s WHERE s.archived=0 AND NOT EXISTS(SELECT 1 FROM backups b WHERE b.site=s.id)) unprotected,
    (SELECT max(created) FROM backups) latest,
    (SELECT coalesce(sum(bytes),0) FROM backups) snapshots,
    (SELECT coalesce(sum(bytes),0) FROM assets) originals,
    (SELECT coalesce(sum(bytes),0) FROM assets)+(SELECT coalesce(sum(length(data)),0) FROM site_resources) media,
    (SELECT coalesce(sum(bytes),0) FROM releases) releases,
    (SELECT count(*) FROM scheduled_publications WHERE state IN ('running','pending')) queued`,
  ).all<Record<string, number>>();
  const stats = measured.results[0];
  const delivery =
    stats.versionTables === 3
      ? await query(
          c,
          `SELECT (SELECT count(*) FROM release_events WHERE state='failed') failedReleases,
    (SELECT count(*) FROM release_events WHERE state='pending') pendingReleases,
    (SELECT count(*) FROM form_delivery WHERE state='failed') failedAlerts,
    (SELECT count(*) FROM form_delivery WHERE state='pending') pendingAlerts`,
        ).first()
      : null;
  const errors = await query(
    c,
    "SELECT state,updated FROM scheduled_publications WHERE state IN ('conflict','revoked','failed') ORDER BY updated DESC LIMIT 10",
  ).all();
  const now = Date.now(),
    week = 7 * 86400000;
  return c.json({
    stats,
    publicationIssues: (
      await query(
        c,
        "SELECT action,created FROM (SELECT id,action,created FROM audit_logs ORDER BY id DESC LIMIT 1000) WHERE action IN ('publication.issue.files','publication.issue.database','publication.issue.activation') ORDER BY id DESC LIMIT 10",
      ).all()
    ).results,
    integrationKeys:
      stats.recentTables === 5
        ? await query(
            c,
            `SELECT
 count(CASE WHEN k.expires<=? THEN 1 END) expired,
 count(CASE WHEN k.expires>? THEN 1 END) expiring
 FROM sites s JOIN integration_keys k ON k.site=s.id JOIN users u ON k.actor=u.id AND k.epoch=u.epoch
 WHERE s.archived=0 AND k.expires>? AND k.expires<=?`,
            now,
            now,
            now - week,
            now + week,
          ).first()
        : null,
    schedules:
      stats.recentTables === 5
        ? await query(
            c,
            `SELECT count(*) enabled,
    count(CASE WHEN last_failure>coalesce(last_success,0) THEN 1 END) failed,
    count(CASE WHEN due<? THEN 1 END) overdue FROM backup_schedules WHERE enabled=1`,
            Date.now() - 3600000,
          ).first()
        : null,
    deployments: await monitor(c.env.FLOW_CLOUDFLARE_READ, (api) =>
      api.history(),
    ),
    builds: await monitor(
      c.env.FLOW_WORKER_TAG ? c.env.FLOW_CLOUDFLARE_READ : undefined,
      (api) => api.builds(c.env.FLOW_WORKER_TAG!),
    ),
    worker: await workerMetrics(c.env.FLOW_WORKER_METRICS),
    formProtection: formKeys(c.env)
      ? "configured"
      : c.env.FLOW_FORM_TURNSTILE_KEY || c.env.FLOW_FORM_TURNSTILE_SECRET
        ? "incomplete"
        : "disabled",
    routing,
    delivery,
    version,
    databaseBudget: budget(
      measured.meta.size_after,
      c.env.FLOW_DATABASE_BUDGET,
    ),
    storageBudget: budget(
      stats.originals + stats.releases + stats.snapshots,
      c.env.FLOW_STORAGE_BUDGET,
    ),
    errors: errors.results,
    storage: await storage(c),
    timestamp: Date.now(),
    https: new URL(c.req.url).protocol === "https:",
    analytics: !!c.env.INSIGHTS,
  });
});
api.post("/setup", async (c) => {
  if (c.get("origin")) fail(409, "Setup is complete. Sign in instead.");
  await throttle(c, "claim", 10);
  const input = setup.parse(await c.req.json());
  if (!c.env.FLOW_SETUP_KEY || !equal(input.key, c.env.FLOW_SETUP_KEY))
    fail(403, "The setup key does not match the one saved at deployment.");
  if (!(await storage(c))) fail(503, "Connect file storage and retry setup.");
  const u = uuid(),
    w = uuid(),
    s = uuid(),
    secret = token();
  await c.env.DB.batch([
    newUser(c, u, input),
    query(
      c,
      "INSERT INTO installations VALUES(1,?,?,?)",
      u,
      new URL(c.req.url).origin,
      Date.now(),
    ),
    ...workspace(c, w, input.workspace, u),
    ...site(c, w, s, input.site, u),
    session(c, secret, u),
  ]);
  cookie(c, secret);
  return c.json({ id: s }, 201);
});
passkeyRoutes(api, session, cookie);
federatedRoutes(api, session, cookie);
api.post("/login", async (c) => {
  await challenge(c);
  await throttle(c, "login", 12);
  const data = z
    .strictObject({
      email,
      password,
      otp: z
        .string()
        .regex(/^[0-9]{6}$/)
        .optional(),
    })
    .parse(await c.req.json());
  const releaseAttempt = await reserveLogin(c, data.email);
  const user = await query(
    c,
    "SELECT id,password,epoch FROM users WHERE email=?",
    data.email,
  ).first<{ id: string; password: string; epoch: number }>();
  if (!verify(data.password, user?.password ?? "s1$unused$none") || !user)
    fail(401, "Check your email and password or use a recovery code.");
  await requireFactor(c, user.id, data.otp);
  const secret = token();
  await c.env.DB.batch([
    session(c, secret, user.id, user.epoch),
    audit(c, "login", null, null, user.id),
    releaseAttempt,
  ]);
  cookie(c, secret);
  return c.json({ ok: true });
});
api.post("/logout", async (c) => {
  await query(c, "DELETE FROM sessions WHERE digest=?", c.get("session")).run();
  cookie(c, "");
  return c.json({ ok: true });
});
async function activeSessions(c: C) {
  const sessions = await query(
    c,
    `SELECT s.digest,s.expires FROM sessions s JOIN users u ON s.user=u.id AND s.epoch=u.epoch
 WHERE s.user=? AND s.expires>? ORDER BY s.expires DESC`,
    login(c).id,
    Date.now(),
  ).all<{ digest: string; expires: number }>();
  return sessions.results.map((row) => ({
    ...row,
    id: digest("session-reference:" + row.digest),
    current: row.digest === c.get("session"),
  }));
}
api.get("/sessions", async (c) =>
  c.json(
    (await activeSessions(c)).map(({ id, current, expires }) => ({
      id,
      current,
      expires,
    })),
  ),
);
api.post("/sessions/:ref/revoke", async (c) => {
  const ref = z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .parse(c.req.param("ref"));
  const target = (await activeSessions(c)).find(
    (s) => s.id === ref && !s.current,
  );
  if (!target) fail(404, "Other session unavailable.");
  const result = await query(
    c,
    "DELETE FROM sessions WHERE digest=? AND user=?",
    target.digest,
    login(c).id,
  ).run();
  if (!result.meta.changes) fail(404, "Session is already closed.");
  await audit(c, "session.revoked").run();
  return c.json({ ok: true });
});
api.post("/security", async (c) => {
  const user = login(c);
  await throttle(c, "security", 8);
  const input = z
    .discriminatedUnion("action", [
      z.strictObject({
        password,
        otp: z
          .string()
          .regex(/^[0-9]{6}$/)
          .optional(),
        action: z.literal("password"),
        next: password,
      }),
      z.strictObject({
        password,
        otp: z
          .string()
          .regex(/^[0-9]{6}$/)
          .optional(),
        action: z.enum(["recovery", "revoke"]),
      }),
    ])
    .parse(await c.req.json());
  const record = await query(
    c,
    "SELECT password FROM users WHERE id=?",
    user.id,
  ).first<string>("password");
  if (!record || !verify(input.password, record))
    fail(403, "Check your current password.");
  await requireFactor(c, user.id, input.otp);
  if (input.action === "password") {
    if (input.password === input.next)
      fail(400, "Choose a different password.");
    const [, updated] = await c.env.DB.batch([
      query(
        c,
        "DELETE FROM passkeys WHERE user=(SELECT id FROM users WHERE id=? AND password=?)",
        user.id,
        record,
      ),
      query(
        c,
        "UPDATE users SET password=?,epoch=epoch+1,recovery=NULL WHERE id=? AND password=?",
        hashPassword(input.next),
        user.id,
        record,
      ),
    ]);
    if (!updated.meta.changes)
      fail(409, "Your password changed. Sign in again.");
    cookie(c, "");
    await audit(c, "password.changed").run();
    return c.json({ code: null });
  }
  const code = token();
  const revoke = input.action === "revoke";
  const [result] = await c.env.DB.batch([
    revoke
      ? query(
          c,
          "UPDATE users SET epoch=epoch+1 WHERE id=? AND password=?",
          user.id,
          record,
        )
      : query(
          c,
          "UPDATE users SET recovery=? WHERE id=? AND password=?",
          digest(code),
          user.id,
          record,
        ),
    audit(c, input.action),
  ]);
  if (!result.meta.changes) fail(409, "Your account changed. Sign in again.");
  if (revoke) cookie(c, "");
  return c.json({ code: revoke ? null : code });
});
api.post("/recover", async (c) => {
  await challenge(c);
  await throttle(c, "recover", 8);
  const input = z
    .strictObject({ email, password, code: z.string().length(64) })
    .parse(await c.req.json());
  const [, , reset] = await c.env.DB.batch<{ id: string }>([
    query(
      c,
      "DELETE FROM passkeys WHERE user=(SELECT id FROM users WHERE email=? AND recovery=?)",
      input.email,
      digest(input.code),
    ),
    query(
      c,
      "DELETE FROM authenticators WHERE user=(SELECT id FROM users WHERE email=? AND recovery=?)",
      input.email,
      digest(input.code),
    ),
    query(
      c,
      "UPDATE users SET password=?,epoch=epoch+1,recovery=NULL WHERE email=? AND recovery=? RETURNING id",
      hashPassword(input.password),
      input.email,
      digest(input.code),
    ),
  ]);
  const res = reset.results[0]?.id;
  if (!res) fail(403, "Check your email and recovery code.");
  await c.env.DB.batch([
    resetLogin(c, input.email),
    audit(c, "password.reset", null, null, res),
  ]);
  cookie(c, "");
  return c.json({ ok: true });
});
api.get("/workspaces/:workspace/export", exportWorkspace);
api.get("/workspaces/:workspace/hosting", async (c) => {
  const user = login(c);
  const workspace = z.uuid().parse(c.req.param("workspace"));
  const ids = selectedSites(c.req.queries("site"));
  const rows = await query(
    c,
    `
 SELECT s.id FROM sites s JOIN workspace_members m ON m.workspace=s.workspace
 WHERE m.user=? AND m.role IN ('owner','admin') AND s.workspace=? AND s.archived=0
 AND s.id IN (SELECT value FROM json_each(?))`,
    user.id,
    workspace,
    JSON.stringify(ids),
  ).all<{ id: string }>();
  if (rows.results.length !== ids.length)
    fail(404, "Website selection unavailable.");
  c.header("Cache-Control", "private, no-store");
  return c.json(
    hostingPlan(
      workspace,
      rows.results.map((r) => r.id),
      version,
    ),
  );
});
api.post("/imports", importSite);
api.post("/workspaces", async (c) => {
  const user = login(c),
    id = uuid();
  const input = z.strictObject({ name }).parse(await c.req.json());
  await c.env.DB.batch(workspace(c, id, input.name, user.id));
  return c.json({ id }, 201);
});
api.post("/sites", async (c) => {
  const user = login(c),
    id = uuid();
  const data = siteInput
    .extend({ workspace: z.uuid() })
    .parse(await c.req.json());
  if (
    !(await query(
      c,
      "SELECT 1 FROM workspace_members WHERE workspace=? AND user=?",
      data.workspace,
      user.id,
    ).first())
  )
    fail(404, "Workspace unavailable.");
  await c.env.DB.batch(site(c, data.workspace, id, data, user.id));
  return c.json({ id }, 201);
});
api.post("/sites/:id/archive", async (c) => {
  const s = await access(c, "manage");
  const { archived } = z
    .strictObject({ archived: z.boolean() })
    .parse(await c.req.json());
  await c.env.DB.batch([
    query(c, "UPDATE sites SET archived=? WHERE id=?", Number(archived), s.id),
    audit(c, archived ? "site.archived" : "site.restored", s.workspace, s.id),
  ]);
  return c.json({ ok: true });
});
api.post("/sites/:id/invite", async (c) => {
  const s = await access(c, "team"),
    code = token();
  const input = z
    .strictObject({ role: collaborator })
    .parse(await c.req.json());
  await c.env.DB.batch([
    query(
      c,
      "INSERT INTO invitations VALUES(?,?,?,?,NULL)",
      digest(code),
      s.id,
      legacyRole(input.role),
      Date.now() + 86400000,
    ),
    ...(legacyRole(input.role) === input.role
      ? []
      : [
          query(
            c,
            "INSERT INTO invitation_roles VALUES(?,?)",
            digest(code),
            input.role,
          ),
        ]),
    audit(c, "invited." + input.role, s.workspace, s.id),
  ]);
  return c.json({ code });
});
api.post("/join", async (c) => {
  await challenge(c);
  await throttle(c, "join", 10);
  const data = identity
    .extend({ code: z.string().length(64) })
    .parse(await c.req.json());
  const invite = digest(data.code);
  if (
    !(await query(
      c,
      "SELECT site FROM invitations WHERE digest=? AND claimed IS NULL AND expires>? AND site IN (SELECT id FROM sites WHERE archived=0)",
      invite,
      Date.now(),
    ).first())
  )
    fail(403, "Link expired or already used. Request another invitation.");
  const user = uuid(),
    secret = token();
  await c.env.DB.batch([
    newUser(c, user, data),
    query(
      c,
      "UPDATE invitations SET claimed=? WHERE digest=? AND claimed IS NULL AND expires>? AND site IN (SELECT id FROM sites WHERE archived=0)",
      user,
      invite,
      Date.now(),
    ),
    query(
      c,
      "INSERT INTO site_members VALUES((SELECT site FROM invitations WHERE digest=? AND claimed=?),?,(SELECT role FROM invitations WHERE digest=?))",
      invite,
      user,
      user,
      invite,
    ),
    query(
      c,
      "INSERT INTO collaborator_roles SELECT i.site,i.claimed,r.role FROM invitations i JOIN invitation_roles r USING(digest) WHERE i.digest=? AND i.claimed=?",
      invite,
      user,
    ),
    session(c, secret, user),
    audit(c, "joined", null, null, user),
  ]);
  cookie(c, secret);
  return c.json({ ok: true });
});
api.get("/sites/:id/members", async (c) => {
  const s = await access(c, "team");
  return c.json(
    (
      await query(
        c,
        "SELECT u.name,u.email,u.id,coalesce(r.role,m.role) AS role FROM users u JOIN site_members m ON m.user=u.id LEFT JOIN collaborator_roles r ON r.site=m.site AND r.user=m.user WHERE m.site=?",
        s.id,
      ).all()
    ).results,
  );
});
api.post("/sites/:id/remove", async (c) => {
  const s = await access(c, "team");
  const { user } = z.strictObject({ user: z.uuid() }).parse(await c.req.json());
  await c.env.DB.batch([
    query(c, "DELETE FROM site_members WHERE site=? AND user=?", s.id, user),
    audit(c, "removed." + user, s.workspace, s.id),
  ]);
  return c.json({ ok: true });
});
api.get("/sites/:id/history", async (c) => {
  const s = await access(c);
  const { before, category, limit } = z
    .strictObject({
      before: z.coerce.number().int().positive().optional(),
      category: z.enum(["all", "mcp", "saved"]).default("all"),
      limit: z.coerce.number().int().min(1).max(50).default(50),
    })
    .parse(c.req.query());
  const filter =
    category === "saved"
      ? " AND a.action GLOB 'mcp.saved.*'"
      : category === "mcp"
        ? " AND (a.action GLOB 'mcp.*' OR a.action GLOB 'oauth.*')"
        : "";
  return c.json(
    (
      await query(
        c,
        "SELECT a.id,u.name,a.action,a.created FROM audit_logs a JOIN users u ON u.id=a.actor WHERE a.site=? AND a.id<?" +
          filter +
          " ORDER BY a.id DESC LIMIT ?",
        s.id,
        before ?? Number.MAX_SAFE_INTEGER,
        limit,
      ).all()
    ).results,
  );
});
app.route("/", oauth);
api.route("/", consent);
api.route("/", team);
api.route("/", delegation);
api.route("/sites/:id", ownership);
app.get("/.well-known/oauth-protected-resource/mcp", discovery);
app.all("/mcp", bodyLimit({ maxSize: 64000 }), async (c) => {
  await throttle(c, "mcp", 120);
  return mcp(c);
});
api.route("/integrations", external);
api.route("/sites/:id", imports);
api.route("/sites/:id", extensions);
api.route("/sites/:id", keys);
api.route("/", accountEmail);
api.route("/", factors);
api.route("/", notices);
api.route("/", analytics);
api.route("/sites/:id", submissions);
api.route("/sites/:id", connections);
api.route("/sites/:id", designs);
api.route("/sites/:id", backups);
api.route("/sites/:id", approvals);
api.route("/sites/:id", proposals);
api.route("/sites/:id", resources);
api.route("/sites/:id", layouts);
api.route("/sites/:id", pageAccess);
api.route("/sites/:id", catalog);
api.route("/sites/:id", content);
api.route("/sites/:id", publishing);
app.post(
  "/api/v1/integrations/:id/drafts",
  bodyLimit({
    maxSize: 256000,
    onError: (c) => c.json({ error: "Request too large." }, 413),
  }),
  writeDraft,
);
app.route("/api/v1", api);
app.get("*", (c) => c.env.ASSETS.fetch(c.req.raw));
import { sendReleases } from "./releaseEvents";
import { deliver } from "./delivery";
import { runScheduled } from "./releases";
import type { Bindings } from "./service";
export default {
  fetch: app.fetch,
  scheduled: async (event: ScheduledController, env: Bindings) => {
    await Promise.all([
      runScheduled(env),
      dailyBackup(env, Date.now()).then(() => cleanRetired(env)),
      sendReleases(env, Date.now()),
      ...(env.FLOW_MCP_CLIENTS
        ? [
            env.DB.prepare(
              "DELETE FROM mcp_connections WHERE id IN (SELECT connection FROM oauth_sessions WHERE expires<=? LIMIT 100)",
            )
              .bind(Date.now())
              .run(),
          ]
        : []),
      env.DB.prepare(expireSubmissions)
        .bind(Date.now())
        .run()
        .then(() => deliver(env, Date.now())),
      dailyCheck(env, event.scheduledTime),
    ]);
  },
};

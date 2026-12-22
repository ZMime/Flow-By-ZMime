import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { digest, token } from "../../packages/auth";
import { grantStatements } from "./grants";
import {
  login,
  fail,
  query,
  sitesFor,
  throttle,
  type App,
  type C,
} from "./service";

const capabilities = z.enum([
  "read",
  "edit",
  "design",
  "author",
  "analytics",
  "provision",
  "publication",
  "editorial",
  "collections",
  "library",
  "export",
]);
export const scopesSupported = capabilities.options.map((p) => "flow:" + p);
const registration = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9._-]{1,128}$/),
  name: z.string().trim().min(1).max(80),
  redirect: z.url().refine((raw) => {
    const u = new URL(raw);
    return (
      !u.username &&
      !u.password &&
      !raw.includes("#") &&
      !raw.includes("?") &&
      (u.protocol === "https:" ||
        (u.protocol === "http:" &&
          ["127.0.0.1", "[::1]", "localhost"].includes(u.hostname)))
    );
  }),
  permissions: z.array(capabilities).min(1).max(10),
});
export function clients(c: C) {
  if (!c.env.FLOW_MCP_CLIENTS) return [];
  try {
    return z
      .array(registration)
      .max(40)
      .refine((rows) => new Set(rows.map((r) => r.id)).size === rows.length)
      .parse(JSON.parse(c.env.FLOW_MCP_CLIENTS));
  } catch {
    fail(503, "Check the MCP client registry.");
  }
}
function single(params: URLSearchParams) {
  const entries = Array.from(params);
  if (entries.length !== new Set(params.keys()).size)
    fail(400, "Duplicate OAuth parameter.");
  return Object.fromEntries(entries);
}
const authorize = z.strictObject({
  client_id: registration.shape.id,
  redirect_uri: z.string().max(2048),
  response_type: z.literal("code"),
  resource: z.string(),
  scope: z.string().default("flow:read"),
  state: z.string().min(1).max(1024),
  code_challenge_method: z.literal("S256"),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
function validate(c: C, raw: string) {
  const request = authorize.parse(single(new URLSearchParams(raw)));
  const client = clients(c).find((r) => r.id === request.client_id);
  if (
    !client ||
    client.redirect !== request.redirect_uri ||
    !c.get("origin") ||
    request.resource !== c.get("origin") + "/mcp"
  )
    fail(400, "Unregistered client, redirect or resource.");
  const scopes = request.scope.split(" ");
  const extra = scopes.filter((s) => s !== "flow:read");
  if (
    !scopes.includes("flow:read") ||
    scopes.length !== new Set(scopes).size ||
    extra.length > 1 ||
    extra.some((s) => !scopesSupported.includes(s))
  )
    fail(400, "Request flow:read and at most one additional site permission.");
  const permission = capabilities.parse(
    extra.length ? extra[0].slice(5) : "read",
  );
  if (
    !client.permissions.includes(permission) ||
    !client.permissions.includes("read")
  )
    fail(403, "This client cannot request that permission.");
  return { client, request, permission };
}
export const oauth = new Hono<App>();
oauth.get("/.well-known/oauth-authorization-server", (c) => {
  const issuer = c.get("origin");
  if (!issuer || !clients(c).length) return c.notFound();
  return c.json({
    issuer,
    authorization_endpoint: issuer + "/oauth/authorize",
    token_endpoint: issuer + "/oauth/token",
    revocation_endpoint: issuer + "/oauth/revoke",
    scopes_supported: scopesSupported,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  });
});
oauth.get("/oauth/authorize", (c) => {
  const raw = new URL(c.req.url).search.slice(1);
  if (raw.length > 8192) fail(400, "OAuth request too large.");
  validate(c, raw);
  return c.redirect("/#mcp=" + encodeURIComponent(raw), 302);
});
export const consent = new Hono<App>();
consent.post("/oauth/consent", async (c) => {
  const user = login(c);
  const input = z
    .strictObject({
      request: z.string().max(8192),
      decision: z.enum(["review", "allow", "deny"]),
      site: z.uuid().optional(),
    })
    .parse(await c.req.json());
  const { client, request, permission } = validate(c, input.request);
  const sites = (await sitesFor(c)).filter(
    (s) => !s.archived && ["admin", "owner"].includes(s.role),
  );
  if (input.decision === "review")
    return c.json({
      client,
      scope: request.scope,
      permission,
      sites: sites.map(({ id, name }) => ({ id, name })),
    });
  const redirect = new URL(client.redirect);
  redirect.searchParams.set("state", request.state);
  redirect.searchParams.set("iss", c.get("origin")!);
  if (input.decision === "deny")
    redirect.searchParams.set("error", "access_denied");
  else {
    const site = sites.find((s) => s.id === input.site);
    if (!site) fail(404, "Select an active website you manage.");
    await throttle(c, "oauth-consent", 20);
    const id = crypto.randomUUID(),
      code = token(),
      now = Date.now();
    const epoch = await query(
      c,
      "SELECT u.epoch FROM users u JOIN sessions s ON s.user=u.id AND u.epoch=s.epoch WHERE u.id=? AND s.digest=? AND s.expires>?",
      user.id,
      c.get("session"),
      now,
    ).first<number>("epoch");
    if (epoch === null) fail(401, "Sign in again.");
    await c.env.DB.batch([
      ...grantStatements(c, site, id, c.get("origin")!, {
        subject: id,
        client: client.id,
        permission,
      }),
      query(
        c,
        "INSERT INTO oauth_sessions(connection,client,registration,consent,resource,scope,epoch,challenge,code,expires) VALUES(?,?,?,?,?,?,?,?,?,?)",
        id,
        client.id,
        digest(JSON.stringify(client)),
        digest(
          JSON.stringify([
            client.id,
            user.id,
            request.state,
            request.code_challenge,
          ]),
        ),
        request.resource,
        request.scope,
        epoch,
        request.code_challenge,
        digest(code),
        now + 120000,
      ),
    ]);
    redirect.searchParams.set("code", code);
  }
  return c.json({ url: redirect.href });
});

const live = `EXISTS(SELECT 1 FROM mcp_connections m JOIN users u ON u.id=m.user JOIN sites s ON s.id=m.site
 JOIN workspace_members w ON w.workspace=s.workspace AND w.user=m.user
 WHERE m.id=oauth_sessions.connection AND s.archived=0 AND w.role IN ('owner','admin') AND u.epoch=oauth_sessions.epoch)`;
export async function localIdentity(c: C, bearer: string) {
  const registry = clients(c);
  if (!registry.length || !/^flow_mcp_[a-f0-9]{64}$/.test(bearer)) return null;
  const row = await query(
    c,
    `SELECT connection AS sub,client AS client_id,scope,registration FROM oauth_sessions
 WHERE access_hash=? AND resource=? AND access_until>? AND expires>? AND ${live}`,
    digest(bearer),
    c.get("origin") + "/mcp",
    Date.now(),
    Date.now(),
  ).first<{
    sub: string;
    client_id: string;
    scope: string;
    registration: string;
  }>();
  const client = registry.find((r) => r.id === row?.client_id);
  return row && client && digest(JSON.stringify(client)) === row.registration
    ? { payload: row }
    : null;
}
const common = { client_id: registration.shape.id, resource: z.string() };
const grants = z.discriminatedUnion("grant_type", [
  z.strictObject({
    ...common,
    grant_type: z.literal("authorization_code"),
    code: z.string().regex(/^[a-f0-9]{64}$/),
    redirect_uri: z.string(),
    code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
  }),
  z.strictObject({
    ...common,
    grant_type: z.literal("refresh_token"),
    refresh_token: z.string().regex(/^flow_refresh_[a-f0-9]{64}$/),
    scope: z.string().optional(),
  }),
]);
oauth.post("/oauth/:action", bodyLimit({ maxSize: 12000 }), async (c) => {
  const action = c.req.param("action"),
    origin = c.get("origin");
  if (!origin || !["token", "revoke"].includes(action) || !clients(c).length)
    return c.notFound();
  const error = (error: string) => c.json({ error }, 400);
  c.header("Pragma", "no-cache");
  if (
    c.req.header("Authorization") ||
    c.req.header("Content-Type")?.split(";")[0] !==
      "application/x-www-form-urlencoded"
  )
    return error("invalid_request");
  await throttle(c, "oauth-" + action, 60);
  const params = new URLSearchParams(await c.req.text());
  if (Array.from(params).length !== new Set(params.keys()).size)
    return error("invalid_request");
  const client = clients(c).find((r) => r.id === params.get("client_id"));
  if (!client) return error("invalid_client");
  if (action === "revoke") {
    const value = params.get("token");
    if (!value) return error("invalid_request");
    const hash = digest(value);
    await query(
      c,
      `DELETE FROM mcp_connections WHERE id IN (SELECT connection FROM oauth_sessions WHERE client=? AND (access_hash=? OR refresh_hash=? OR connection IN (SELECT connection FROM oauth_spent WHERE digest=?)))`,
      client.id,
      hash,
      hash,
      hash,
    ).run();
    return c.body(null, 200);
  }
  const parsed = grants.safeParse(single(params));
  if (!parsed.success) return error("invalid_request");
  const data = parsed.data;
  if (data.resource !== origin + "/mcp") return error("invalid_target");
  const now = Date.now(),
    access = "flow_mcp_" + token(),
    refresh = "flow_refresh_" + token();
  const registered = digest(JSON.stringify(client));
  const first = data.grant_type === "authorization_code";
  if (first && data.redirect_uri !== client.redirect)
    return error("invalid_grant");
  const hash = digest(first ? data.code : data.refresh_token);
  const condition = first
    ? "code=? AND challenge=? AND refresh_hash IS NULL"
    : "refresh_hash=? AND (? IS NULL OR scope=?)";
  const check = first
    ? [
        hash,
        Buffer.from(digest(data.code_verifier), "hex").toString("base64url"),
      ]
    : [hash, data.scope ?? null, data.scope ?? null];
  const replay = first
    ? "code=? AND refresh_hash IS NOT NULL"
    : "connection IN (SELECT connection FROM oauth_spent WHERE digest=?)";
  const [, issued] = await c.env.DB.batch<{ scope: string; expires: number }>([
    query(
      c,
      `DELETE FROM mcp_connections WHERE id IN (SELECT connection FROM oauth_sessions WHERE client=? AND ${replay})`,
      client.id,
      hash,
    ),
    query(
      c,
      `UPDATE oauth_sessions SET access_hash=?,refresh_hash=?,access_until=?,expires=${first ? "?" : "expires"} WHERE client=? AND registration=? AND resource=? AND expires>? AND ${condition} AND ${live} RETURNING scope,expires`,
      digest(access),
      digest(refresh),
      now + 900000,
      ...(first ? [now + 30 * 86400000] : []),
      client.id,
      registered,
      data.resource,
      now,
      ...check,
    ),
  ]);
  const result = issued.results[0];
  if (!result) return error("invalid_grant");
  return c.json({
    access_token: access,
    refresh_token: refresh,
    token_type: "Bearer",
    expires_in: Math.min(900, Math.floor((result.expires - now) / 1000)),
    scope: result.scope,
  });
});

// Pending approvals must still have a live authorizing connection at decision time.
export const activeApproval = `(
  (m.issuer=? AND NOT EXISTS(SELECT 1 FROM oauth_sessions o WHERE o.connection=m.id))
  OR EXISTS(SELECT 1 FROM oauth_sessions o JOIN users u ON u.id=m.user
    WHERE o.connection=m.id AND o.epoch=u.epoch AND o.expires>? AND o.resource=?
    AND o.registration IN (SELECT value FROM json_each(?)))
)`;
export function approvalBindings(c: C) {
  return [
    c.env.FLOW_MCP_JWKS ? (c.env.FLOW_MCP_ISSUER ?? null) : null,
    Date.now(),
    c.get("origin") + "/mcp",
    JSON.stringify(clients(c).map((client) => digest(JSON.stringify(client)))),
  ];
}

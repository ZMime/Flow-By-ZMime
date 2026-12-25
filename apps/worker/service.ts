import { digest } from "../../packages/auth";
import { HTTPException } from "hono/http-exception";
import { drizzle } from "drizzle-orm/d1";
import { sql } from "drizzle-orm";
import { can, type Site, type User } from "../../packages/core";
import type { Context } from "hono";
export type Bindings = {
  INSIGHTS?: DurableObjectNamespace<import("./insights").SiteInsights>;
  DB: D1Database;
  BUCKET: R2Bucket;
  ASSETS: Fetcher;
  FLOW_MCP_CLIENTS?: string;
  FLOW_MCP_ISSUER?: string;
  FLOW_MCP_JWKS?: string;
  FLOW_REPORT_PROVIDERS?: string;
  FLOW_FORM_DELIVERY?: string;
  FLOW_RELEASE_WEBHOOKS?: string;
  FLOW_CLOUDFLARE_READ?: string;
  FLOW_WORKER_TAG?: string;
  FLOW_WORKER_METRICS?: string;
  FLOW_FORM_TURNSTILE_KEY?: string;
  FLOW_FORM_TURNSTILE_SECRET?: string;
  FLOW_TURNSTILE_KEY?: string;
  FLOW_TURNSTILE_SECRET?: string;
  FLOW_ACCOUNT_EMAIL?: string;
  FLOW_LOGIN_OIDC?: string;
  FLOW_BRAND?: string;
  FLOW_DATABASE_BUDGET?: string;
  FLOW_STORAGE_BUDGET?: string;
  FLOW_MFA_KEY?: string;
  FLOW_SETUP_KEY?: string;
  FLOW_ADMIN_HOST?: string;
  FLOW_DOMAINS?: string;
  FLOW_REVIEW_HOSTS?: string;
  FLOW_ALIAS_REDIRECTS?: string;
  FLOW_RELEASE_PUBLIC_KEY?: string;
  FLOW_RELEASE_CHECKS?: string;
  FLOW_CHANNEL?: string;
};
export type App = {
  Bindings: Bindings;
  Variables: { user: User | null; origin: string | null; session: string };
};
export type C = Context<App>;
export function fail(
  status: 400 | 401 | 403 | 404 | 409 | 429 | 503,
  message: string,
): never {
  throw new HTTPException(status, { message });
}
export const login = (c: C) =>
  c.get("user") ?? fail(401, "Sign in to continue.");
export const query = (c: Pick<C, "env">, q: string, ...args: unknown[]) =>
  c.env.DB.prepare(q).bind(...args);
export const audit = (
  c: C,
  action: string,
  workspace: string | null = null,
  site: string | null = null,
  actor = login(c).id,
) =>
  query(
    c,
    "INSERT INTO audit_logs(actor,action,workspace,site,created) VALUES(?,?,?,?,?)",
    actor,
    action,
    workspace,
    site,
    Date.now(),
  );
export async function sitesFor(c: C, id?: string) {
  const user = login(c).id;
  return drizzle(c.env.DB)
    .all<Site>(sql`SELECT s.*,coalesce(w.role,r.role,m.role) AS role FROM sites s
 LEFT JOIN workspace_members w ON w.workspace=s.workspace AND w.user=${user}
 LEFT JOIN site_members m ON m.site=s.id AND m.user=${user}
 LEFT JOIN collaborator_roles r ON r.site=m.site AND r.user=m.user AND m.role='viewer'
 WHERE (s.workspace IN (SELECT workspace FROM workspace_members WHERE user=${user}) OR s.id IN (SELECT site FROM site_members WHERE user=${user}))
 ${id ? sql`AND s.id=${id}` : sql``} ORDER BY s.created DESC`);
}
export async function access(c: C, op: Parameters<typeof can>[1] = "read") {
  const site = (
    await sitesFor(c, c.req.param("id") || fail(404, "Unknown site."))
  )[0];
  if (!site || !can(site.role, op) || (site.archived && op !== "manage"))
    fail(404, "Website unavailable or permission missing.");
  return site;
}

export async function throttle(c: C, bucket: string, max: number) {
  const now = Date.now(),
    key = digest(
      bucket +
        ":" +
        (c.req.header("cf-connecting-ip") || "local") +
        ":" +
        Math.floor(now / 600000),
    );
  const count = await query(
    c,
    "INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count",
    key,
    now + 600000,
  ).first<number>("count");
  if (!count || count > max) {
    const seconds = Math.ceil((600000 - (now % 600000)) / 1000);
    c.header("Retry-After", String(seconds));
    fail(429, "Too many attempts. Try again in " + seconds + " seconds.");
  }
  if (count === 1)
    await c.env.DB.batch([
      query(c, "DELETE FROM attempts WHERE until<?", now),
      query(c, "DELETE FROM sessions WHERE expires<?", now),
    ]);
}

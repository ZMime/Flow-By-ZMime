import type { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { createLocalJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { token, digest } from "../../packages/auth";
import { query, audit, fail, throttle, type App, type C } from "./service";
import { requireFactor } from "./authenticator";
import { challenge } from "./challenge";

const endpoint = z.url().refine((raw) => {
  const u = new URL(raw);
  return (
    u.protocol === "https:" &&
    !u.username &&
    !u.password &&
    !u.hash &&
    !u.search
  );
});
const configuration = z.strictObject({
  issuer: endpoint,
  authorization: endpoint,
  token: endpoint,
  clientId: z.string().min(1).max(512),
  clientSecret: z.string().min(1).max(4096),
  keys: z
    .array(
      z.looseObject({ kty: z.enum(["RSA", "EC"]), d: z.never().optional() }),
    )
    .min(1),
  accounts: z.record(z.string().min(1), z.uuid()),
});
type Settings = z.infer<typeof configuration>;
function settings(c: C) {
  if (!c.get("origin") || !c.env.FLOW_LOGIN_OIDC)
    fail(404, "Single sign-on unavailable.");
  try {
    return configuration.parse(JSON.parse(c.env.FLOW_LOGIN_OIDC));
  } catch {
    fail(503, "Check the single sign-on configuration.");
  }
}
export function authorizationUrl(
  s: Settings,
  origin: string,
  state: string,
  nonce: string,
  verifier: string,
) {
  const url = new URL(s.authorization);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: s.clientId,
    redirect_uri: origin + "/",
    scope: "openid",
    state,
    nonce,
    code_challenge: Buffer.from(digest(verifier), "hex").toString("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return url.href;
}
export async function exchangeIdentity(
  s: Settings,
  origin: string,
  code: string,
  nonce: string,
  verifier: string,
  send: typeof fetch = fetch,
) {
  const response = await send(s.token, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      client_id: s.clientId,
      client_secret: s.clientSecret,
      redirect_uri: origin + "/",
    }),
  });
  if (!response.ok) throw Error("Identity provider rejected sign-in.");
  const { id_token } = z
    .object({ id_token: z.string().max(16384) })
    .parse(await response.json());
  const { payload } = await jwtVerify(
    id_token,
    createLocalJWKSet({ keys: s.keys }),
    {
      issuer: s.issuer,
      audience: s.clientId,
      algorithms: ["RS256", "ES256"],
      requiredClaims: ["exp", "iat", "sub", "nonce"],
      maxTokenAge: "5m",
      clockTolerance: 5,
    },
  );
  if (
    payload.nonce !== nonce ||
    typeof payload.sub !== "string" ||
    !Object.hasOwn(s.accounts, payload.sub) ||
    (Array.isArray(payload.aud) &&
      payload.aud.length > 1 &&
      payload.azp !== s.clientId) ||
    (payload.azp !== undefined && payload.azp !== s.clientId)
  )
    throw Error("Unexpected identity.");
  return s.accounts[payload.sub];
}
const cookieName = "__Host-flow-login";
export const consumeLogin =
  "DELETE FROM login_requests WHERE state=? AND browser=? AND config=? AND expires>? RETURNING nonce,verifier";
export function federatedRoutes(
  api: Hono<App>,
  session: (
    c: C,
    secret: string,
    id: string,
    epoch: number,
  ) => D1PreparedStatement,
  cookie: (c: C, v: string) => void,
) {
  api.post("/oidc/start", async (c) => {
    const s = settings(c);
    await throttle(c, "oidc-start", 12);
    await challenge(c);
    const browser = token(),
      state = token(),
      nonce = token(),
      verifier = token(),
      now = Date.now();
    await c.env.DB.batch([
      query(c, "DELETE FROM login_requests WHERE expires<=?", now),
      query(
        c,
        "INSERT INTO login_requests VALUES(?,?,?,?,?,?)",
        digest(state),
        digest(browser),
        digest(c.env.FLOW_LOGIN_OIDC!),
        nonce,
        verifier,
        now + 300000,
      ),
    ]);
    setCookie(c, cookieName, browser, {
      secure: true,
      httpOnly: true,
      path: "/",
      sameSite: "Lax",
      maxAge: 300,
    });
    return c.json({
      url: authorizationUrl(s, c.get("origin")!, state, nonce, verifier),
    });
  });
  api.post("/oidc/complete", async (c) => {
    const s = settings(c);
    await throttle(c, "oidc-finish", 12);
    const input = z
      .strictObject({
        code: z.string().min(1).max(4096),
        state: z.string().regex(/^[a-f0-9]{64}$/),
        iss: z.string().optional(),
        otp: z
          .string()
          .regex(/^\d{6}$/)
          .optional(),
      })
      .parse(await c.req.json());
    const browser = getCookie(c, cookieName);
    if (!browser || (input.iss !== undefined && input.iss !== s.issuer))
      fail(403, "Restart single sign-on.");
    const ticket = await query(
      c,
      consumeLogin,
      digest(input.state),
      digest(browser),
      digest(c.env.FLOW_LOGIN_OIDC!),
      Date.now(),
    ).first<{ nonce: string; verifier: string }>();
    if (!ticket)
      fail(403, "Sign-in expired or completed. Restart single sign-on.");
    const id = await exchangeIdentity(
      s,
      c.get("origin")!,
      input.code,
      ticket.nonce,
      ticket.verifier,
    ).catch(() =>
      fail(403, "Check your linked account and restart single sign-on."),
    );
    const user = await query(
      c,
      "SELECT epoch FROM users WHERE id=?",
      id,
    ).first<{ epoch: number }>();
    if (!user) fail(403, "No linked account.");
    await requireFactor(c, id, input.otp);
    const secret = token();
    await c.env.DB.batch([
      session(c, secret, id, user.epoch),
      audit(c, "login.oidc", null, null, id),
    ]);
    cookie(c, secret);
    return c.json({ ok: true });
  });
}

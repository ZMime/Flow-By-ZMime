import { Secret, TOTP } from "otpauth";
import { CompactEncrypt, compactDecrypt } from "jose";
import { Hono } from "hono";
import { z } from "zod";
import { password } from "../../packages/core";
import { digest, token, verify } from "../../packages/auth";
import {
  login,
  query,
  audit,
  fail,
  throttle,
  type C,
  type App,
} from "./service";

const configured = (c: C) => /^[0-9a-f]{64}$/.test(c.env.FLOW_MFA_KEY ?? "");
function key(c: C) {
  if (!configured(c))
    fail(503, "Authenticator service unavailable. Check the installation key.");
  return Buffer.from(c.env.FLOW_MFA_KEY!, "hex");
}
async function seal(c: C, data: object) {
  return new CompactEncrypt(new TextEncoder().encode(JSON.stringify(data)))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(key(c));
}
async function open(c: C, value: string) {
  const k = key(c);
  try {
    const result = await compactDecrypt(value, k, {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    return JSON.parse(new TextDecoder().decode(result.plaintext));
  } catch {
    fail(
      403,
      "Authenticator verification unavailable. Check the installation key or recover your account.",
    );
  }
}
const otp = z.string().regex(/^[0-9]{6}$/);
export function validStep(
  secret: string,
  code: string,
  last: number,
  now = Date.now(),
) {
  const totp = new TOTP({
    secret: Secret.fromBase32(secret),
    period: 30,
    digits: 6,
    algorithm: "SHA1",
  });
  const delta = totp.validate({
    token: code,
    timestamp: now,
    window: 1,
    afterCounter: last,
  });
  const step = Math.floor(now / 30000) + (delta ?? 0);
  if (delta === null || step <= last)
    fail(401, "Use a fresh authenticator code.");
  return step;
}
export async function requireFactor(c: C, user: string, code?: string) {
  const row = await query(
    c,
    "SELECT sealed,last_step FROM authenticators WHERE user=?",
    user,
  ).first<{ sealed: string; last_step: number }>();
  if (!row) return false;
  if (!code) fail(401, "Enter your authenticator code.");
  const data = await open(c, row.sealed);
  if (data.type !== "active" || data.user !== user)
    fail(401, "Invalid authenticator.");
  const step = validStep(data.secret, code, row.last_step);
  const saved = await query(
    c,
    "UPDATE authenticators SET last_step=? WHERE user=? AND sealed=? AND last_step<?",
    step,
    user,
    row.sealed,
    step,
  ).run();
  if (!saved.meta.changes) fail(401, "Use a fresh authenticator code.");
  return true;
}
export const factors = new Hono<App>();
factors.get("/authenticator", async (c) =>
  c.json({
    configured: configured(c),
    enabled: !!(await query(
      c,
      "SELECT 1 FROM authenticators WHERE user=?",
      login(c).id,
    ).first()),
  }),
);
factors.post("/authenticator", async (c) => {
  const user = login(c);
  await throttle(c, "authenticator", 10);
  const data = z
    .discriminatedUnion("action", [
      z.strictObject({ action: z.literal("begin"), password }),
      z.strictObject({
        action: z.literal("enable"),
        ticket: z.string().max(2048),
        otp,
        saved: z.literal(true),
      }),
      z.strictObject({ action: z.literal("disable"), password, otp }),
    ])
    .parse(await c.req.json());
  const record = await query(
    c,
    "SELECT password,epoch FROM users WHERE id=?",
    user.id,
  ).first<{ password: string; epoch: number }>();
  if (!record) fail(401, "Sign in again.");
  if (data.action === "enable") {
    const setup = await open(c, data.ticket);
    if (
      setup.type !== "pending" ||
      setup.user !== user.id ||
      setup.session !== c.get("session") ||
      setup.epoch !== record.epoch ||
      setup.expires <= Date.now()
    )
      fail(403, "Restart authenticator setup.");
    const step = validStep(setup.secret, data.otp, -1);
    const sealed = await seal(c, {
      type: "active",
      user: user.id,
      secret: setup.secret,
    });
    const [enabled] = await c.env.DB.batch([
      query(
        c,
        "INSERT OR IGNORE INTO authenticators SELECT id,?,? FROM users WHERE id=? AND epoch=?",
        sealed,
        step,
        user.id,
        record.epoch,
      ),
      query(
        c,
        "UPDATE users SET recovery=? WHERE id=? AND EXISTS(SELECT 1 FROM authenticators WHERE user=? AND sealed=?)",
        setup.recovery,
        user.id,
        user.id,
        sealed,
      ),
    ]);
    if (!enabled.meta.changes) fail(409, "Account settings changed.");
  } else {
    if (!verify(data.password, record.password))
      fail(403, "Check your current password.");
    if (data.action === "begin") {
      if (
        await query(
          c,
          "SELECT 1 FROM authenticators WHERE user=?",
          user.id,
        ).first()
      )
        fail(409, "An authenticator is already active.");
      const secret = new Secret({ size: 20 }).base32,
        recovery = token();
      const ticket = await seal(c, {
        type: "pending",
        secret,
        user: user.id,
        epoch: record.epoch,
        session: c.get("session"),
        expires: Date.now() + 600000,
        recovery: digest(recovery),
      });
      return c.json({ secret, recovery, ticket });
    }
    if (!(await requireFactor(c, user.id, data.otp)))
      fail(409, "No authenticator active.");
    const result = await query(
      c,
      "DELETE FROM authenticators WHERE user=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND epoch=?)",
      user.id,
      user.id,
      record.epoch,
    ).run();
    if (!result.meta.changes) fail(409, "Account settings changed.");
  }
  await audit(c, "authenticator." + data.action).run();
  return c.json({ ok: true });
});

import { challenge } from "./challenge";
import { Hono } from "hono";
import { z } from "zod";
import { token, digest, hashPassword } from "../../packages/auth";
import { email, password } from "../../packages/core";
import {
  throttle,
  query,
  audit,
  login,
  fail,
  type C,
  type App,
} from "./service";
import { requireFactor } from "./authenticator";

const code = z.string().regex(/^[0-9a-f]{32}$/);
const config = z.strictObject({
  url: z.url().refine((raw) => {
    const u = new URL(raw);
    return u.protocol === "https:" && !u.username && !u.password && !u.hash;
  }),
  token: z.string().regex(/^[!-~]{32,512}$/),
});
function delivery(c: C) {
  try {
    return config.parse(JSON.parse(c.env.FLOW_ACCOUNT_EMAIL || ""));
  } catch {
    fail(503, "Account email delivery is unavailable.");
  }
}

export const createChallenge = `INSERT INTO address_challenges(user,email,purpose,epoch,digest,expires)
 SELECT id,email,?,epoch,?,? FROM users WHERE email=? AND
 (?='verify' OR EXISTS(SELECT 1 FROM verified_addresses v WHERE v.user=users.id AND v.email=users.email))
 ON CONFLICT(user,purpose) DO UPDATE SET email=excluded.email,epoch=excluded.epoch,digest=excluded.digest,expires=excluded.expires
 WHERE address_challenges.expires<=? OR address_challenges.epoch<>excluded.epoch`;
export const consumeVerification = `DELETE FROM address_challenges WHERE user=? AND purpose='verify' AND digest=? AND expires>?
 AND EXISTS(SELECT 1 FROM users u WHERE u.id=address_challenges.user AND u.email=address_challenges.email AND u.epoch=address_challenges.epoch) RETURNING email`;
const eligibility = `email=? AND EXISTS(SELECT 1 FROM address_challenges a JOIN verified_addresses v ON v.user=a.user AND v.email=a.email
 WHERE a.user=users.id AND a.email=users.email AND a.epoch=users.epoch AND a.purpose='reset' AND a.digest=? AND a.expires>?)`;
export const resetAccount = `UPDATE users SET password=?,epoch=epoch+1,recovery=NULL WHERE ${eligibility} RETURNING id`;

async function issue(
  c: C,
  address: string,
  purpose: "reset" | "verify",
  settings: z.infer<typeof config>,
) {
  const value = token().slice(0, 32),
    now = Date.now(),
    expires = now + 900000;
  const result = await query(
    c,
    createChallenge,
    purpose,
    digest(value),
    expires,
    address,
    purpose,
    now,
  ).run();
  if (!result.meta.changes) return;
  try {
    const res = await fetch(settings.url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + settings.token,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        purpose,
        to: address,
        code: value,
        expires,
        origin: c.get("origin"),
      }),
    });
    if (!res.ok) throw Error();
  } catch {
    await query(
      c,
      "DELETE FROM address_challenges WHERE digest=?",
      digest(value),
    ).run();
    fail(503, "Email delivery failed. Try again later.");
  }
}
export const accountEmail = new Hono<App>();
accountEmail.post("/email/send", async (c) => {
  const user = login(c);
  await throttle(c, "address-proof", 5);
  await issue(c, user.email, "verify", delivery(c));
  return c.json({ ok: true });
});
accountEmail.post("/email/confirm", async (c) => {
  const user = login(c);
  await throttle(c, "address-confirm", 8);
  const input = z.strictObject({ code }).parse(await c.req.json());
  const row = await query(
    c,
    consumeVerification,
    user.id,
    digest(input.code),
    Date.now(),
  ).first<{ email: string }>();
  if (!row)
    fail(
      403,
      "Check the verification code or request a fresh one after 15 minutes.",
    );
  await c.env.DB.batch([
    query(
      c,
      "INSERT OR REPLACE INTO verified_addresses VALUES(?,?,?)",
      user.id,
      row.email,
      Date.now(),
    ),
    audit(c, "email.verified"),
  ]);
  return c.json({ ok: true });
});
accountEmail.post("/email/request", async (c) => {
  await challenge(c);
  await throttle(c, "email-request", 5);
  const input = z.strictObject({ email }).parse(await c.req.json());
  const settings = delivery(c);
  c.executionCtx.waitUntil(
    issue(c, input.email, "reset", settings).catch(() =>
      console.warn("Account email could not be delivered."),
    ),
  );
  return c.json({ ok: true }, 202);
});
accountEmail.post("/email/reset", async (c) => {
  await challenge(c);
  await throttle(c, "email-reset", 8);
  delivery(c);
  const input = z
    .strictObject({
      email,
      code,
      password,
      otp: z
        .string()
        .regex(/^\d{6}$/)
        .optional(),
    })
    .parse(await c.req.json());
  const values = [input.email, digest(input.code)] as const;
  const id = await query(
    c,
    "SELECT id FROM users WHERE " + eligibility,
    ...values,
    Date.now(),
  ).first<string>("id");
  if (!id)
    fail(
      403,
      "Check your address and reset code. Codes expire after 15 minutes.",
    );
  await requireFactor(c, id, input.otp);
  const row = await query(
    c,
    resetAccount,
    hashPassword(input.password),
    ...values,
    Date.now(),
  ).first<{ id: string }>();
  if (!row) fail(409, "This code has expired or was already used.");
  await audit(c, "password.email.reset", null, null, id).run();
  return c.json({ ok: true });
});

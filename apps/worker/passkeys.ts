import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { z } from "zod";
import { password, name } from "../../packages/core";
import { token, verify } from "../../packages/auth";
import { requireFactor } from "./authenticator";
import {
  query,
  login,
  audit,
  fail,
  throttle,
  type C,
  type App,
} from "./service";
import type { Hono } from "hono";

function relyingParty(c: C) {
  const origin = c.get("origin");
  if (!origin || origin !== new URL(c.req.url).origin)
    fail(403, "Use the installed account origin.");
  const rpID = new URL(origin).hostname;
  if (rpID === "127.0.0.1")
    fail(400, "Passkeys require a domain name or localhost.");
  return { origin, rpID };
}
const otp = z
  .string()
  .regex(/^\d{6}$/)
  .optional();
const proof = z.strictObject({ password, otp });
const credentialId = z.string().regex(/^[A-Za-z0-9_-]{1,2048}$/);
const assertion = z.strictObject({
  ticket: z.uuid(),
  response: z
    .object({
      id: credentialId,
      type: z.literal("public-key"),
      response: z.looseObject({ clientDataJSON: z.string().max(8192) }),
    })
    .loose(),
});
async function authorize(c: C, data: z.infer<typeof proof>) {
  const user = login(c);
  const hash = await query(
    c,
    "SELECT password FROM users WHERE id=?",
    user.id,
  ).first<string>("password");
  if (!hash || !verify(data.password, hash)) fail(401, "Check your password.");
  await requireFactor(c, user.id, data.otp);
  return user;
}
async function issue(c: C, purpose: string, challenge: string) {
  const ticket = crypto.randomUUID(),
    now = Date.now();
  await c.env.DB.batch([
    query(c, "DELETE FROM passkey_challenges WHERE expires<=?", now),
    query(
      c,
      "INSERT INTO passkey_challenges VALUES(?,?,?,?,?)",
      ticket,
      challenge,
      purpose,
      c.get("session"),
      now + 180000,
    ),
  ]);
  return ticket;
}
async function consume(
  c: C,
  purpose: string,
  input: z.infer<typeof assertion>,
) {
  const row = await query(
    c,
    "DELETE FROM passkey_challenges WHERE id=? AND purpose=? AND session=? AND expires>? RETURNING challenge",
    input.ticket,
    purpose,
    c.get("session"),
    Date.now(),
  ).first<{ challenge: string }>();
  if (!row) fail(401, "Start a fresh passkey request.");
  const client = JSON.parse(
    Buffer.from(input.response.response.clientDataJSON, "base64url").toString(),
  );
  if (client.crossOrigin || client.topOrigin) fail(403, "Open Flow directly.");
  const { origin, rpID } = relyingParty(c);
  return {
    expectedChallenge: row.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  };
}
export function passkeyRoutes(
  api: Hono<App>,
  session: (
    c: C,
    secret: string,
    user: string,
    epoch: number,
  ) => D1PreparedStatement,
  cookie: (c: C, secret: string) => void,
) {
  api.get("/passkeys", async (c) =>
    c.json(
      (
        await query(
          c,
          "SELECT id,label,created FROM passkeys WHERE user=? ORDER BY created DESC",
          login(c).id,
        ).all()
      ).results,
    ),
  );
  api.post("/passkeys/register", async (c) => {
    await throttle(c, "key-management", 10);
    const user = await authorize(c, proof.parse(await c.req.json()));
    const { rpID } = relyingParty(c);
    const keys = await query(
      c,
      "SELECT id FROM passkeys WHERE user=?",
      user.id,
    ).all<{ id: string }>();
    if (keys.results.length >= 10)
      fail(409, "Remove an existing passkey first.");
    const options = await generateRegistrationOptions({
      rpName: "Flow by ZMime",
      rpID,
      userName: user.email,
      userID: new TextEncoder().encode(user.id),
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
      excludeCredentials: keys.results,
      timeout: 120000,
    });
    return c.json({
      options,
      ticket: await issue(c, "register:" + user.id, options.challenge),
    });
  });
  api.post("/passkeys/confirm", async (c) => {
    const user = login(c);
    const input = assertion.extend({ label: name }).parse(await c.req.json());
    const expected = await consume(c, "register:" + user.id, input);
    const result = await verifyRegistrationResponse({
      ...expected,
      response: input.response as unknown as RegistrationResponseJSON,
    }).catch(() => null);
    if (!result?.verified) fail(401, "Passkey verification failed.");
    const key = result.registrationInfo.credential;
    const saved = await query(
      c,
      `INSERT INTO passkeys SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM passkeys WHERE user=?)<10 AND EXISTS(SELECT 1 FROM sessions s JOIN users u ON u.id=s.user AND u.epoch=s.epoch WHERE s.digest=? AND s.user=? AND s.expires>?)`,
      key.id,
      user.id,
      input.label,
      Buffer.from(key.publicKey).toString("base64url"),
      key.counter,
      Date.now(),
      user.id,
      c.get("session"),
      user.id,
      Date.now(),
    ).run();
    if (!saved.meta.changes) fail(409, "Refresh your account and retry.");
    await audit(c, "passkey.added").run();
    return c.json({ ok: true }, 201);
  });
  api.post("/passkeys/remove", async (c) => {
    await throttle(c, "key-management", 10);
    const input = proof.extend({ id: credentialId }).parse(await c.req.json());
    const user = await authorize(c, input);
    const removed = await query(
      c,
      "DELETE FROM passkeys WHERE id=? AND user=?",
      input.id,
      user.id,
    ).run();
    if (!removed.meta.changes) fail(404, "Passkey unavailable.");
    await audit(c, "passkey.removed").run();
    return c.json({ ok: true });
  });
  api.post("/passkeys/options", async (c) => {
    await throttle(c, "key-options", 15);
    const { rpID } = relyingParty(c);
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
      timeout: 120000,
    });
    return c.json({
      options,
      ticket: await issue(c, "login", options.challenge),
    });
  });
  api.post("/passkeys/login", async (c) => {
    await throttle(c, "key-login", 12);
    const input = assertion.extend({ otp }).parse(await c.req.json());
    const expected = await consume(c, "login", input);
    const key = await query(
      c,
      "SELECT p.*,u.epoch FROM passkeys p JOIN users u ON p.user=u.id WHERE p.id=?",
      input.response.id,
    ).first<{
      id: string;
      user: string;
      public_key: string;
      counter: number;
      epoch: number;
    }>();
    const response = input.response as unknown as AuthenticationResponseJSON;
    if (
      !key ||
      response.response.userHandle !==
        Buffer.from(key.user).toString("base64url")
    )
      fail(401, "Passkey unavailable.");
    const result = await verifyAuthenticationResponse({
      ...expected,
      response,
      credential: {
        id: key.id,
        publicKey: new Uint8Array(Buffer.from(key.public_key, "base64url")),
        counter: key.counter,
      },
    }).catch(() => null);
    if (!result?.verified) fail(401, "Passkey verification failed.");
    await requireFactor(c, key.user, input.otp);
    const saved = await query(
      c,
      "UPDATE passkeys SET counter=? WHERE id=? AND user=? AND public_key=? AND counter=?",
      result.authenticationInfo.newCounter,
      key.id,
      key.user,
      key.public_key,
      key.counter,
    ).run();
    if (!saved.meta.changes) fail(409, "Try a fresh passkey request.");
    const secret = token();
    await c.env.DB.batch([
      session(c, secret, key.user, key.epoch),
      audit(c, "login.passkey", null, null, key.user),
    ]);
    cookie(c, secret);
    return c.json({ ok: true });
  });
}

import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import {
  authorizationUrl,
  exchangeIdentity,
  consumeLogin,
} from "../../apps/worker/federated";
import { createHash } from "node:crypto";

it("requires a fresh browser-bound OIDC request with unchanged configuration", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/0026_federated_login.sql", "utf8"));
  db.exec(
    "INSERT INTO login_requests VALUES('s','b','issuer','nonce','v',100)",
  );
  const take = db.prepare(consumeLogin);
  expect(take.get("s", "b", "issuer", 100)).toBeUndefined();
  expect(take.get("s", "foreign", "issuer", 99)).toBeUndefined();
  expect(take.get("s", "b", "new", 99)).toBeUndefined();
  expect(take.get("s", "b", "issuer", 99)).toMatchObject({
    nonce: "nonce",
    verifier: "v",
  });
  expect(take.get("s", "b", "issuer", 99)).toBeUndefined();
  db.close();
});
it("exchanges PKCE codes only for signed, mapped identities with the expected nonce, issuer and audience", async () => {
  const { publicKey, privateKey } = await generateKeyPair("ES256");
  const issuer = "https://identity.example.org",
    origin = "https://admin.example.org",
    id = crypto.randomUUID();
  const settings = {
    issuer,
    authorization: issuer + "/auth",
    token: issuer + "/token",
    clientId: "app",
    clientSecret: "private-test",
    keys: [
      { ...(await exportJWK(publicKey)), kty: "EC" as const, d: undefined },
    ],
    accounts: { "identity-1": id },
  };
  const url = new URL(
    authorizationUrl(settings, origin, "state", "nonce", "verifier"),
  );
  expect(url.searchParams.get("code_challenge")).toBe(
    createHash("sha256").update("verifier").digest("base64url"),
  );
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  expect(url.href).not.toContain("private-test");
  const check = async (overrides: Record<string, unknown>) => {
    const id_token = await new SignJWT({
      iss: issuer,
      aud: "app",
      nonce: "nonce",
      sub: "identity-1",
      ...overrides,
    })
      .setProtectedHeader({ alg: "ES256" })
      .setIssuedAt()
      .setExpirationTime("60s")
      .sign(privateKey);
    return exchangeIdentity(
      settings,
      origin,
      "code",
      "nonce",
      "verifier",
      async (endpoint, init) => {
        expect(endpoint).toBe(settings.token);
        expect(init?.redirect).toBe("error");
        expect(String(init?.body)).toContain("code_verifier=verifier");
        return Response.json({ id_token });
      },
    );
  };
  expect(await check({})).toBe(id);
  for (const mismatch of [
    { sub: "unknown" },
    { sub: "constructor" },
    { nonce: "other" },
    { iss: "foreign" },
    { aud: "other" },
    { aud: ["app", "other"] },
    { azp: "other" },
  ])
    await expect(check(mismatch)).rejects.toThrow();
});

import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { generateKeyPairSync } from "node:crypto";
import { SignJWT } from "jose";
import { expect, it, vi } from "vitest";
import { digest } from "../../packages/auth";
import { mcp } from "../../apps/worker/mcp";
import { activeApproval, approvalBindings } from "../../apps/worker/oauth";
import type { C } from "../../apps/worker/service";

it("enforces access, consent and external token expiry at the exact MCP clock boundary", async () => {
  const db = new DatabaseSync(":memory:");
  const origin = "https://admin.example",
    issuer = "https://issuer.example",
    resource = origin + "/mcp";
  const client = {
    id: "reader",
    name: "Reader",
    redirect: "https://client.example/callback",
    permissions: ["read"],
  };
  const local = "flow_mcp_" + digest(crypto.randomUUID());
  const time = Date.UTC(2026, 1, 1);
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const jwt = await new SignJWT({ client_id: client.id, scope: "flow:read" })
    .setProtectedHeader({ alg: "ES256", typ: "at+jwt" })
    .setIssuer(issuer)
    .setAudience(resource)
    .setSubject("external")
    .setIssuedAt(time / 1000 - 60)
    .setExpirationTime(time / 1000)
    .sign(privateKey);
  let token = local;
  const c = {
    get: () => origin,
    req: {
      method: "GET",
      header: (name: string) =>
        name === "Authorization" ? "Bearer " + token : undefined,
    },
    body: (_: null, status: number) => new Response(null, { status }),
    env: {
      FLOW_MCP_CLIENTS: JSON.stringify([client]),
      FLOW_MCP_ISSUER: issuer,
      FLOW_MCP_JWKS: JSON.stringify({
        keys: [publicKey.export({ format: "jwk" })],
      }),
      DB: {
        prepare: (sql: string) => ({
          bind: (...args: SQLInputValue[]) => ({
            first: () => db.prepare(sql).get(...args),
            all: () => ({ results: db.prepare(sql).all(...args) }),
          }),
        }),
      },
    },
  } as unknown as C;
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    for (const f of readdirSync("migrations")
      .filter((s) => s.endsWith(".sql"))
      .sort())
      db.exec(readFileSync("migrations/" + f, "utf8"));
    db.exec(`INSERT INTO users(id,name,email,password) VALUES('u','Owner','owner@example.org','unusable');
 INSERT INTO workspaces VALUES('w','Test');
 INSERT INTO workspace_members VALUES('w','u','owner');
 INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,created) VALUES('s','w','Site','Blog','Blank','en','UTC',1);`);
    for (const [id, host] of [
      ["local", origin],
      ["external", issuer],
    ])
      db.prepare(
        "INSERT INTO mcp_connections VALUES(?,'s','u',?,?,'reader','read')",
      ).run(id, host, id);
    db.prepare(
      "INSERT INTO oauth_sessions VALUES('local','reader',?,'consent',?,'flow:read',0,'challenge','code',?,NULL,?,?)",
    ).run(
      digest(JSON.stringify(client)),
      resource,
      digest(local),
      time,
      time + 60000,
    );
    const approval = () =>
      db
        .prepare(
          "SELECT 1 FROM mcp_connections m WHERE m.id='local' AND " +
            activeApproval,
        )
        .get(...approvalBindings(c));
    // Only authenticated connections reach the POST-only transport check.
    for (token of [local, jwt]) {
      vi.setSystemTime(time - 1);
      expect((await mcp(c)).status).toBe(405);
      vi.setSystemTime(time);
      expect((await mcp(c)).status).toBe(401);
    }
    token = local;
    expect(approval()).toBeTruthy();
    db.prepare("UPDATE oauth_sessions SET access_until=?").run(time + 900000);
    vi.setSystemTime(time + 59999);
    expect((await mcp(c)).status).toBe(405);
    vi.setSystemTime(time + 60000);
    expect((await mcp(c)).status).toBe(401);
    expect(approval()).toBeUndefined();
  } finally {
    vi.useRealTimers();
    db.close();
  }
});

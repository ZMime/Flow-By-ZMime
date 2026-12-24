import { expect, it } from "vitest";
import { checkMcp, clientSetup } from "../../packages/core/mcpSetup";
const origin = "https://flow.example.org";
const issuer = "https://issuer.example.org";
it("formats credential-free client settings and rejects untrusted origin formats", () => {
  expect(clientSetup(origin, "Codex")).toContain(
    'url = "https://flow.example.org/mcp"',
  );
  expect(clientSetup(origin, "Claude Code")).toBe(
    "claude mcp add --transport http flow https://flow.example.org/mcp",
  );
  expect(clientSetup(origin, "Streamable HTTP")).toBe(origin + "/mcp");
  for (const bad of [
    "http://example.org",
    "https://admin:pass@example.org",
    "https://example.org/path",
    "https://example.org?x=1",
    "https://example.org;command",
  ])
    expect(() => clientSetup(bad, "Claude Code")).toThrow();
});
function fixture(broken: string) {
  const calls: string[] = [];
  const send = async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("error");
    const u = new URL(String(input));
    expect(u.origin).toBe(origin);
    calls.push(u.pathname);
    if (u.pathname === "/mcp")
      return new Response(null, {
        status: broken === "challenge" ? 200 : 401,
        headers: {
          "WWW-Authenticate":
            'Bearer resource_metadata="' +
            origin +
            '/.well-known/oauth-protected-resource/mcp"',
        },
      });
    if (u.pathname.endsWith("/mcp"))
      return Response.json({
        resource: broken === "resource" ? issuer : origin + "/mcp",
        authorization_servers: [
          origin,
          broken === "issuer" ? "https://bad.example.org" : issuer,
        ],
        scopes_supported: ["flow:read"],
        bearer_methods_supported: ["header"],
      });
    return Response.json({
      issuer: origin,
      authorization_endpoint: origin + "/oauth/authorize",
      token_endpoint: origin + "/oauth/token",
      revocation_endpoint: origin + "/oauth/revoke",
      code_challenge_methods_supported:
        broken === "pkce" ? ["plain"] : ["S256"],
    });
  };
  return {
    calls,
    run: () => checkMcp(origin, issuer, true, send as typeof fetch),
  };
}
it("checks metadata only against the local origin", async () => {
  const f = fixture("");
  await expect(f.run()).resolves.toContain("verified");
  expect(f.calls).toHaveLength(3);
});
it.each(["resource", "challenge", "issuer", "pkce"])(
  "rejects incorrect %s",
  async (failure) => {
    await expect(fixture(failure).run()).rejects.toThrow();
  },
);

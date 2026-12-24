import { z } from "zod";
export const clientTypes = ["Streamable HTTP", "Codex", "Claude Code"] as const;
export type ClientType = (typeof clientTypes)[number];
function endpoint(origin: string) {
  const u = new URL(origin);
  if (
    u.origin !== origin ||
    !/^(?:[a-z0-9.-]+|\[::1\])$/.test(u.hostname) ||
    (u.protocol !== "https:" &&
      !(
        u.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)
      ))
  )
    throw Error("Use the HTTPS administration origin.");
  return origin + "/mcp";
}
export function clientSetup(origin: string, client: ClientType) {
  const url = endpoint(origin);
  if (client === "Codex")
    return [
      "[mcp_servers.flow]",
      'url = "' + url + '"',
      'bearer_token_env_var = "FLOW_MCP_TOKEN"',
    ].join("\n");
  if (client === "Claude Code")
    return "claude mcp add --transport http flow " + url;
  return url;
}
const discovery = z.object({
  resource: z.string(),
  authorization_servers: z.array(z.string()).min(1),
  scopes_supported: z.array(z.string()),
  bearer_methods_supported: z.array(z.string()),
});
const authorization = z.object({
  issuer: z.string(),
  authorization_endpoint: z.string(),
  token_endpoint: z.string(),
  revocation_endpoint: z.string(),
  code_challenge_methods_supported: z.array(z.string()),
});
export async function checkMcp(
  origin: string,
  issuer: string | null,
  managed: boolean,
  send: typeof fetch = fetch,
) {
  const url = endpoint(origin);
  const metadata = origin + "/.well-known/oauth-protected-resource/mcp";
  const signal = AbortSignal.timeout(8000);
  const read = (address: string) =>
    send(address, {
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal,
    });
  const challenge = await read(url);
  if (
    challenge.status !== 401 ||
    challenge.headers.get("www-authenticate") !==
      'Bearer resource_metadata="' + metadata + '"'
  )
    throw Error(
      "Expected an OAuth challenge. Check that /mcp reaches this installation.",
    );
  const response = await read(metadata);
  const doc = discovery.safeParse(response.ok ? await response.json() : null);
  const expected = [...(managed ? [origin] : []), ...(issuer ? [issuer] : [])];
  if (
    !doc.success ||
    !doc.data.scopes_supported.includes("flow:read") ||
    !doc.data.bearer_methods_supported.includes("header") ||
    doc.data.resource !== url ||
    doc.data.authorization_servers.length !== expected.length ||
    !expected.every((x) => doc.data.authorization_servers.includes(x))
  )
    throw Error(
      "Discovery does not match this installation. Check the registered issuer and resource URL.",
    );
  if (managed) {
    const auth = await read(origin + "/.well-known/oauth-authorization-server");
    const local = authorization.safeParse(auth.ok ? await auth.json() : null);
    if (
      !local.success ||
      local.data.issuer !== origin ||
      local.data.authorization_endpoint !== origin + "/oauth/authorize" ||
      local.data.token_endpoint !== origin + "/oauth/token" ||
      local.data.revocation_endpoint !== origin + "/oauth/revoke" ||
      !local.data.code_challenge_methods_supported.includes("S256")
    )
      throw Error("Check the Flow OAuth endpoints and S256 support.");
  }
  return managed
    ? "OAuth challenge, discovery and Flow authorization metadata verified."
    : "OAuth challenge and discovery verified. External sign-in was not tested.";
}

import { clientSetup } from "../../packages/core/mcpSetup";
import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { importJWK, SignJWT } from "jose";
import { z } from "zod";

// Discovery only. No chat, model calls, saved client profile or user credentials.
async function catalog(endpoint: string, token: string) {
  if (endpoint !== "http://127.0.0.1:8974/mcp")
    throw Error("Use the isolated local Worker");
  const dir = mkdtempSync(join(tmpdir(), "flow-client-"));
  writeFileSync(
    join(dir, "config.toml"),
    [
      "check_for_update_on_startup = false",
      "[analytics]",
      "enabled = false",
      clientSetup(new URL(endpoint).origin, "Codex"),
      "startup_timeout_sec = 8",
    ].join("\n"),
    { mode: 0o600 },
  );
  const child = spawn("codex", ["app-server"], {
    cwd: dir,
    env: {
      HOME: dir,
      CODEX_HOME: dir,
      PATH: process.env.PATH,
      FLOW_MCP_TOKEN: token,
      NO_PROXY: "127.0.0.1,localhost",
    },
    stdio: ["pipe", "pipe", "ignore"],
  });
  const done = new Promise<void>((resolve) =>
    child.once("close", () => resolve()),
  );
  try {
    return await new Promise<string[]>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Codex discovery timed out")),
        18000,
      );
      child.once("close", () => {
        clearTimeout(timer);
        reject(Error("Codex closed before discovery"));
      });
      child.once("error", () =>
        reject(Error("Install the Codex CLI for this optional test")),
      );
      child.stdin.once("error", () => reject(Error("Codex input closed")));
      const send = (message: object) =>
        child.stdin.write(JSON.stringify(message) + "\n");
      createInterface({ input: child.stdout }).on("line", (line) => {
        try {
          const msg = JSON.parse(line);
          if (msg.id === 1 && msg.result) {
            send({ method: "initialized" });
            send({
              id: 2,
              method: "mcpServerStatus/list",
              params: { serverName: "flow", detail: "toolsAndAuthOnly" },
            });
          } else if (msg.id === 2 && msg.result) {
            const { data } = z
              .object({
                data: z.array(
                  z.object({
                    name: z.string(),
                    tools: z.record(z.string(), z.unknown()),
                  }),
                ),
              })
              .parse(msg.result);
            resolve(
              Object.keys(data.find((x) => x.name === "flow")?.tools ?? {}),
            );
          } else if (msg.error)
            reject(Error("Codex rejected request " + msg.id));
        } catch {
          reject(Error("Unexpected Codex response format"));
        }
      });
      send({
        id: 1,
        method: "initialize",
        params: {
          clientInfo: { name: "flow_qa", title: "Flow QA", version: "1.0.0" },
          capabilities: { experimentalApi: true },
        },
      });
    });
  } finally {
    child.stdin.end();
    child.kill();
    const force = setTimeout(() => child.kill("SIGKILL"), 2000);
    await done;
    clearTimeout(force);
    rmSync(dir, { recursive: true, force: true });
  }
}
test("Codex discovers Flow over Streamable HTTP and loses discovery after revocation", async ({
  request,
  baseURL,
}) => {
  const headers = { Origin: baseURL! };
  const post = (path: string, data: object) =>
    request.post("/api/v1/" + path, { headers, data });
  expect(
    (
      await post("setup", {
        name: "Owner",
        email: "owner@example.org",
        password: "private-example-password",
        key: process.env.QA_KEY,
        workspace: "Demo",
        site: {
          name: "Example",
          kind: "Business",
          template: "Blank",
          timezone: "UTC",
          locale: "en",
        },
      })
    ).status(),
  ).toBe(201);
  const site = (await (await request.get("/api/v1/state")).json()).sites[0].id;
  const path = "sites/" + site + "/connections";
  const grant = await post(path, {
    subject: "local",
    client: "codex-test",
    permission: "read",
  });
  expect(grant.status()).toBe(201);
  const endpoint = baseURL + "/mcp";
  const token = await new SignJWT({
    scope: "flow:read",
    client_id: "codex-test",
  })
    .setProtectedHeader({ alg: "ES256", typ: "at+jwt" })
    .setSubject("local")
    .setAudience(endpoint)
    .setIssuer("https://issuer.example.org")
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(await importJWK(JSON.parse(process.env.QA_PRIVATE!), "ES256"));
  const tools = await catalog(endpoint, token);
  expect(tools).toContain("list_sites");
  expect(tools).toContain("get_page");
  expect(tools).toHaveLength(76);
  expect(
    (await post(path + "/revoke", { id: (await grant.json()).id })).status(),
  ).toBe(200);
  expect(await catalog(endpoint, token)).toEqual([]);
});

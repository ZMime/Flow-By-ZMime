// A second installation used only for exercising the actual local Worker.
// Never copy an owner's Wrangler configuration, .dev.vars or persistence.
import assert from "node:assert/strict";
import { history } from "./rehearsal.mjs";
import { migrationPlan, d1Updater } from "./d1-update.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { request } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

export function snapshotWorker(client, destination) {
  mkdirSync(destination);
  for (const name of [
    "apps",
    "packages",
    "scripts",
    "migrations",
    "package.json",
  ]) {
    cpSync(join(client, name), join(destination, name), { recursive: true });
  }
  return destination;
}

export async function continuity(baseline, installed, rolledBack) {
  const { unstable_dev, getPlatformProxy } = createRequire(import.meta.url)(
    "wrangler",
  );
  mkdirSync(".wrangler", { recursive: true });
  const root = mkdtempSync(resolve(".wrangler", "continuity-"));
  const persistTo = join(root, "state");
  const key = randomUUID();
  const client_id = "continuity",
    redirect_uri = "http://127.0.0.1:4831/callback";
  const vars = {
    FLOW_SETUP_KEY: key,
    FLOW_MFA_KEY: randomBytes(32).toString("hex"),
    FLOW_MCP_CLIENTS: JSON.stringify([
      {
        id: client_id,
        name: "Upgrade check",
        redirect: redirect_uri,
        permissions: ["read"],
      },
    ]),
  };
  const credentials = { email: "owner@example.org", password: randomUUID() };
  let port = 0,
    owner,
    settings,
    tokens,
    site,
    generator;
  const migrations = join(installed, "migrations");
  const entries = history(migrations);
  const [name, sql] = entries.at(-1);
  const plan = migrationPlan(migrations, [{ name, sql }], {
    ledger: true,
    applied: [name],
    to: entries.length,
  });
  async function migrate(config, stage) {
    // Only the transport is simulated. Run the adapter's exact statements
    // and ledger guard in local D1 on the original Worker's database.
    const dbConfig = join(root, "db.json");
    const { name, d1_databases, compatibility_date } = JSON.parse(
      readFileSync(config, "utf8"),
    );
    writeFileSync(
      dbConfig,
      JSON.stringify({ name, d1_databases, compatibility_date }),
    );
    const proxy = await getPlatformProxy({
      configPath: dbConfig,
      persist: { path: join(persistTo, "v3") },
      remoteBindings: false,
    });
    try {
      const db = proxy.env.DB;
      const updater = d1Updater(
        {
          account: "a".repeat(32),
          database: randomUUID(),
          admin: "http://127.0.0.1:" + port,
        },
        "fixture",
        plan,
        () => {},
        async (_url, options) => {
          const { batch } = JSON.parse(options.body);
          const result = await db.batch(
            batch.map(({ sql, params }) => {
              const statement = db.prepare(sql);
              return params ? statement.bind(...params) : statement;
            }),
          );
          return Response.json({ success: true, result });
        },
      );
      if (stage === "installed") {
        assert.equal(await updater.inspect(), "pending");
        await updater.apply();
      }
      assert.equal(await updater.inspect(), "applied");
    } finally {
      await proxy.dispose();
    }
  }
  async function phase(source, expected, stage) {
    const dir = snapshotWorker(source, join(root, stage));
    const config = join(dir, "wrangler.jsonc");
    const read = (name) =>
      JSON.parse(readFileSync(join("config", name), "utf8"));
    writeFileSync(
      config,
      JSON.stringify({
        ...read("wrangler.template"),
        ...read("analytics.json"),
      }),
    );
    mkdirSync(join(dir, "dist"));
    writeFileSync(join(dir, "dist", "index.html"), "Local upgrade test");
    if (stage === "baseline") {
      execFileSync(
        "pnpm",
        [
          "exec",
          "wrangler",
          "d1",
          "migrations",
          "apply",
          "DB",
          "--config",
          config,
          "--local",
          "--persist-to",
          persistTo,
        ],
        { stdio: ["ignore", "pipe", "inherit"] },
      );
    } else await migrate(config, stage);
    const server = await unstable_dev(join(dir, "apps/worker/index.ts"), {
      config,
      ip: "127.0.0.1",
      port,
      local: true,
      persist: true,
      persistTo,
      vars,
      logLevel: "error",
      experimental: {
        forceLocal: true,
        disableDevRegistry: true,
        disableExperimentalWarning: true,
        watch: false,
      },
    });
    try {
      if (!port) port = server.port;
      assert.equal(server.port, port);
      const baseURL = "http://127.0.0.1:" + port;
      const resource = baseURL + "/mcp";
      owner ??= await request.newContext({ baseURL });
      const post = (path, data) =>
        owner.post("/api/v1/" + path, { data, headers: { Origin: baseURL } });
      async function ok(response) {
        const r = await response;
        assert.ok(
          r.ok(),
          stage + " " + new URL(r.url()).pathname + " returned " + r.status(),
        );
        return r.json();
      }
      const get = (path) => ok(owner.get("/api/v1/" + path));
      const exchange = (form) =>
        ok(
          owner.post("/oauth/token", {
            form: { client_id, resource, ...form },
          }),
        );
      const list = (token) =>
        owner.post("/mcp", {
          headers: {
            Authorization: "Bearer " + token,
            Accept: "application/json, text/event-stream",
          },
          data: {
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name: "list_sites", arguments: {} },
          },
        });
      if (stage === "baseline") {
        await ok(
          post("setup", {
            ...credentials,
            key,
            name: "Owner",
            workspace: "Studio",
            site: {
              name: "Journal",
              kind: "Blog",
              locale: "en",
              timezone: "UTC",
              template: "Blank",
            },
          }),
        );
        const initial = await get("state");
        site = initial.sites[0].id;
        settings = initial.user;
        const { secret, ticket } = await ok(
          post("authenticator", {
            action: "begin",
            password: credentials.password,
          }),
        );
        generator = new TOTP({ secret: Secret.fromBase32(secret) });
        // Leave time for enrollment before the previous TOTP step expires.
        const remaining = 30000 - (Date.now() % 30000);
        if (remaining < 5000)
          await new Promise((resolve) => setTimeout(resolve, remaining + 100));
        await ok(
          post("authenticator", {
            action: "enable",
            ticket,
            otp: generator.generate({ timestamp: Date.now() - 30000 }),
            saved: true,
          }),
        );
        assert.equal((await get("state")).user, null);
        await ok(post("login", { ...credentials, otp: generator.generate() }));
        const toggle = () =>
          post("sites/" + site + "/analytics", { version: 0, enabled: true });
        const changes = await Promise.all([toggle(), toggle()]);
        assert.deepEqual(changes.map((r) => r.status()).sort(), [200, 409]);
        const code_verifier = randomBytes(48).toString("base64url");
        const query = new URLSearchParams({
          client_id,
          redirect_uri,
          resource,
          state: randomUUID(),
          code_challenge_method: "S256",
          code_challenge: createHash("sha256")
            .update(code_verifier)
            .digest("base64url"),
          scope: "flow:read",
          response_type: "code",
        });
        const consent = await ok(
          post("oauth/consent", {
            request: query.toString(),
            decision: "allow",
            site,
          }),
        );
        tokens = await exchange({
          grant_type: "authorization_code",
          code_verifier,
          redirect_uri,
          code: new URL(consent.url).searchParams.get("code"),
        });
      }
      const state = await get("state");
      assert.equal(state.version, expected);
      assert.deepEqual(state.user, settings);
      assert.equal(state.installationOwner, true);
      assert.deepEqual(await get("authenticator"), {
        configured: true,
        enabled: true,
      });
      const report = await get("sites/" + site + "/analytics");
      assert.equal(report.enabled, true);
      assert.equal(report.version, 1);
      const result = await ok(list(tokens.access_token));
      assert.deepEqual(
        JSON.parse(result.result.content[0].text).untrusted_content,
        [{ id: site }],
      );
      if (stage === "installed") {
        const previous = tokens;
        tokens = await exchange({
          grant_type: "refresh_token",
          refresh_token: previous.refresh_token,
        });
        assert.equal((await list(previous.access_token)).status(), 401);
      }
      if (stage === "rollback") {
        assert.equal(
          (
            await owner.post("/oauth/revoke", {
              form: { client_id, token: tokens.refresh_token },
            })
          ).status(),
          200,
        );
        assert.equal((await list(tokens.access_token)).status(), 401);
        const guest = await request.newContext({
          baseURL,
          extraHTTPHeaders: { Origin: baseURL },
        });
        try {
          assert.equal(
            (await guest.post("/api/v1/login", { data: credentials })).status(),
            401,
          );
          await ok(
            guest.post("/api/v1/login", {
              data: {
                ...credentials,
                otp: generator.generate({ timestamp: Date.now() + 30000 }),
              },
            }),
          );
        } finally {
          await guest.dispose();
        }
      }
      console.log(
        "Verified local Worker state during " + stage + " (" + expected + ").",
      );
    } finally {
      await server.stop();
    }
  }
  try {
    await phase(baseline, "1.0.0", "baseline");
    await phase(installed, "1.0.1", "installed");
    await phase(rolledBack, "1.0.0", "rollback");
  } finally {
    await owner?.dispose();
    rmSync(root, { recursive: true, force: true });
  }
}

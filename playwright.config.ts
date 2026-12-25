import { generateKeyPairSync } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
const folder = ".wrangler/qa/" + randomUUID();
const baseURL = process.env.RACE
  ? "http://localhost:8974"
  : "http://127.0.0.1:8974";
process.env.QA_KEY ??= randomUUID();
if (!process.env.QA_RELEASE_KEY) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  process.env.QA_RELEASE_KEY = privateKey
    .export({ format: "pem", type: "pkcs8" })
    .toString();
  process.env.QA_RELEASE_PIN = publicKey
    .export({ format: "pem", type: "spki" })
    .toString();
}
if (!process.env.QA_PUBLIC) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  process.env.QA_PUBLIC = JSON.stringify({
    keys: [publicKey.export({ format: "jwk" })],
  });
  process.env.QA_PRIVATE = JSON.stringify(privateKey.export({ format: "jwk" }));
}
export default defineConfig({
  testDir: process.env.FLOW_CODEX_TEST
    ? "tests/clients"
    : process.env.FLOW_ROLE_TEST
      ? "tests/roles"
      : process.env.FLOW_WEBSITE_TEST
        ? "tests/website"
        : process.env.FLOW_CMS_TEST
          ? "tests/collections"
          : process.env.RACE
            ? "tests/race"
            : "tests/browser",
  workers: 1,
  timeout: 60000,
  use: {
    actionTimeout: 6500,
    baseURL,
    channel: process.env.CI ? undefined : "chrome",
  },
  webServer: {
    command: `node scripts/qa-config.mjs && pnpm local --persist-to ${folder} && pnpm exec wrangler dev --config .flow-qa.json --test-scheduled --local --ip 127.0.0.1 --port 8974 --persist-to ${folder} --var FLOW_MCP_ISSUER:https://issuer.example.org --var 'FLOW_MCP_JWKS:${process.env.QA_PUBLIC}' --var FLOW_SETUP_KEY:${process.env.QA_KEY}`,
    url: "http://127.0.0.1:8974",
    timeout: 60000,
  },
});

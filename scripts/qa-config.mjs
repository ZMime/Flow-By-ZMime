import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
writeFileSync(
  ".flow-qa.json",
  JSON.stringify({
    ...read("config/wrangler.template"),
    ...(process.env.FLOW_WEBSITE_TEST
      ? { main: "tests/website/worker.ts" }
      : {}),
    ...(process.env.RACE
      ? {
          vars: {
            FLOW_BRAND: "Orchid Studio",
            FLOW_MCP_CLIENTS: JSON.stringify([
              {
                name: "Local assistant",
                id: "fixture",
                redirect: "http://127.0.0.1:4831/callback",
                permissions: ["read", "analytics"],
              },
            ]),
            FLOW_DATABASE_BUDGET: "1000",
          },
        }
      : {
          ...read("config/analytics.json"),
          vars: {
            FLOW_MFA_KEY: randomBytes(32).toString("hex"),
            FLOW_RELEASE_PUBLIC_KEY: process.env.QA_RELEASE_PIN,
          },
        }),
  }),
);

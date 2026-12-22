import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
writeFileSync(
  ".flow-qa.json",
  JSON.stringify({
    ...read("config/wrangler.template"),
    ...(process.env.RACE
      ? { vars: { FLOW_BRAND: "Orchid Studio", FLOW_DATABASE_BUDGET: "1000" } }
      : {
          ...read("config/analytics.json"),
          vars: {
            FLOW_MFA_KEY: randomBytes(32).toString("hex"),
            FLOW_RELEASE_PUBLIC_KEY: process.env.QA_RELEASE_PIN,
          },
        }),
  }),
);

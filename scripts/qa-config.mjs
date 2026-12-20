import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
writeFileSync(
  ".flow-qa.json",
  JSON.stringify({
    ...read("config/wrangler.template"),
    ...(process.env.RACE
      ? {}
      : {
          ...read("config/analytics.json"),
          vars: { FLOW_RELEASE_PUBLIC_KEY: process.env.QA_RELEASE_PIN },
        }),
  }),
);

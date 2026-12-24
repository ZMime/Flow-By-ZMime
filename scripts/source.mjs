import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { globSync } from "node:fs";
// Include only source paths. Never include local state, runtime secrets or provisioned configuration.
const files = globSync([
  "landing/index.html",
  "config/analytics.json",
  "lighthouserc.json",
  "docs/*.md",
  "apps/**/*.ts",
  "apps/**/*.tsx",
  "apps/**/*.css",
  "packages/**/*.ts",
  "migrations/*.sql",
  "scripts/*.mjs",
  "scripts/*.d.mts",
  "tests/**/*.ts",
  "tests/**/*.mjs",
  "config/flow-updates.yml",
  "config/flow-rollout.yml",
  "*.ts",
  "*.md",
  "public/flow.svg",
  "index.html",
  "LICENSE",
  "package.json",
  "tsconfig.json",
  "pnpm*.yaml",
  ".dev.vars.example",
]);
mkdirSync("dist", { recursive: true });
execFileSync("tar", [
  "-czf",
  "dist/source.tar.gz",
  ...files,
  "config/wrangler.template",
]);
writeFileSync(
  "dist/inter-license.txt",
  readFileSync("node_modules/@fontsource-variable/inter/LICENSE"),
);

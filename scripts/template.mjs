// Maintainer check for the public deploy button. Never run as a condition
// of building, updating or deploying a provisioned installation.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const button =
  "https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/Flow-By-ZMime";
const reviewed = {
  $schema: "node_modules/wrangler/config-schema.json",
  name: "flow",
  main: "apps/worker/index.ts",
  compatibility_date: "2026-03-01",
  compatibility_flags: ["nodejs_compat"],
  workers_dev: true,
  triggers: { crons: ["*/5 * * * *"] },
  preview_urls: false,
  assets: { binding: "ASSETS", directory: "./dist", run_worker_first: true },
  d1_databases: [
    { binding: "DB", database_name: "flow-data", migrations_dir: "migrations" },
  ],
  r2_buckets: [{ binding: "BUCKET", bucket_name: "flow-files" }],
  observability: { enabled: false },
};

export function checkTemplate(config, template, scripts) {
  // Compare raw tokens too. JSON.parse alone discards shadowed keys and
  // included values must never be printed in a build log.
  const compact = (text) =>
    text.replace(/"(?:[^"\\]|\\.)*"|\s+/g, (s) => (s.startsWith('"') ? s : ""));
  let valid = false;
  try {
    valid =
      compact(config) === compact(template) &&
      compact(template) === JSON.stringify(reviewed) &&
      isDeepStrictEqual(JSON.parse(config), reviewed);
  } catch {
    valid = false;
  }
  if (!valid)
    throw Error(
      "The public template must match the reviewed unprovisioned Worker configuration. Inspect both files privately.",
    );
  if (
    scripts?.deploy !==
      "wrangler d1 migrations apply DB --remote && wrangler deploy" ||
    scripts.build !== "vite build && node scripts/source.mjs" ||
    ["prebuild", "postbuild", "predeploy", "postdeploy"].some((name) =>
      Object.hasOwn(scripts, name),
    )
  )
    throw Error(
      "Review the build and deploy commands. Run D1 migrations by binding before deploying.",
    );
}

export function checkLinks(readme, landing) {
  const links = [
    ...landing.matchAll(
      /href="(https:\/\/deploy\.workers\.cloudflare\.com\/[^"]*)"/g,
    ),
  ].map((m) => m[1]);
  if (
    !readme.includes(
      "[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](" +
        button +
        ")",
    ) ||
    links.length !== 2 ||
    links.some((href) => href !== button)
  )
    throw Error(
      "Check the public repository links in the README and landing page.",
    );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const read = (path) => readFileSync(path, "utf8");
  let scripts;
  try {
    scripts = JSON.parse(read("package.json")).scripts;
  } catch {
    throw Error("Cannot read package scripts.");
  }
  checkTemplate(
    read("wrangler.jsonc"),
    read("config/wrangler.template"),
    scripts,
  );
  checkLinks(read("README.md"), read("landing/index.html"));
  console.log(
    "Public deployment template, commands and button targets verified locally.",
  );
}

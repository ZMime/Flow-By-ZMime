import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkTemplate, checkLinks } from "../../scripts/template.mjs";

const template = readFileSync("config/wrangler.template", "utf8");
const scripts = {
  build: "vite build && node scripts/source.mjs",
  deploy: "wrangler d1 migrations apply DB --remote && wrangler deploy",
};
test("the source archive uses only unprovisioned Worker, DB, BUCKET and ASSETS bindings", () => {
  checkTemplate(template, template, scripts);
  const marker = "private-fixture";
  for (const mutate of [
    (c) => (c.account_id = "a".repeat(32)),
    (c) => (c.d1_databases[0].database_id = crypto.randomUUID()),
    (c) => (c.d1_databases[0].database_name = marker),
    (c) => (c.r2_buckets[0].bucket_name = marker),
    (c) => (c.vars = { CLOUDFLARE_API_TOKEN: marker }),
    (c) => (c.env = { production: { vars: { FLOW_SETUP_KEY: marker } } }),
    (c) => (c.routes = [{ pattern: "owner.example.org", custom_domain: true }]),
    (c) => (c.assets.run_worker_first = false),
    (c) => (c.services = [{ binding: "OTHER", service: marker }]),
  ]) {
    const config = JSON.parse(template);
    mutate(config);
    const changed = JSON.stringify(config);
    for (const reference of [template, changed])
      assert.throws(
        () => checkTemplate(changed, reference, scripts),
        (e) =>
          e.message.includes("unprovisioned") && !e.message.includes(marker),
      );
  }
  const duplicate = template.replace("{", '{"name":"private-fixture",');
  assert.throws(
    () => checkTemplate(duplicate, duplicate, scripts),
    /unprovisioned/,
  );
});
test("the public deploy command runs migrations by binding and disallows extra lifecycle hooks", () => {
  for (const change of [
    { deploy: "wrangler deploy" },
    { deploy: scripts.deploy.replace(" DB ", " flow-data ") },
    { postdeploy: "echo done" },
    { build: "vite build" },
  ])
    assert.throws(
      () => checkTemplate(template, template, { ...scripts, ...change }),
      /commands/,
    );
});
test("README and both landing buttons point to the canonical public repository", () => {
  const link =
    "https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/Flow-By-ZMime";
  const readme =
    "[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](" +
    link +
    ")";
  const launch = '<a href="' + link + '">Deploy</a>';
  checkLinks(readme, launch + launch);
  assert.throws(
    () => checkLinks(readme, launch + launch.replace("ZMime", "Other")),
    /links/,
  );
  assert.throws(() => checkLinks("missing", launch + launch), /links/);
});

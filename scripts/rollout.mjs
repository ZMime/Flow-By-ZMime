// Operator checkout only. The public Worker never receives a deployment token.
import { migrationPlan, d1Updater } from "./d1-update.mjs";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, writeFileSync, realpathSync, lstatSync } from "node:fs";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { assert, checksum } from "./release-checks.mjs";
import { withVerifiedTree, validateCandidate } from "./updates.mjs";
import { rehearse } from "./recovery.mjs";
import { routing, reviewHosts } from "../apps/worker/routing.ts";
import {
  checkTarget,
  provider,
  rollout,
  uploadResult,
  RolloutError,
} from "../packages/core/rollout.ts";

export async function checkpointTarget(
  source,
  account,
  config,
  root,
  additions = [],
) {
  const report = await rehearse(source, root);
  const migration = migrationPlan(root, additions, report.migration);
  if (migration)
    assert(
      (config.d1_databases?.[0]?.migrations_table ?? "d1_migrations") ===
        "d1_migrations",
      "Unexpected D1 ledger.",
    );
  const {
    name: script,
    main,
    assets,
    d1_databases: db,
    r2_buckets: r2,
    vars = {},
  } = config;
  assert(
    main === "apps/worker/index.ts" &&
      assets?.binding === "ASSETS" &&
      assets.directory === "./dist" &&
      assets.run_worker_first === true &&
      config.preview_urls === false &&
      db?.length === 1 &&
      db[0].binding === "DB" &&
      r2?.length === 1 &&
      r2[0].binding === "BUCKET",
    "Unexpected Worker configuration.",
  );
  assert(
    !config.account_id || config.account_id === account,
    "Wrong Cloudflare account.",
  );
  for (const key of [
    "build",
    "env",
    "containers",
    "unsafe",
    "secrets_store_secrets",
    "dispatch_namespaces",
    "pipelines",
    "queues",
    "send_email",
    "workflows",
    "services",
    "assets_legacy",
    "site",
    "dispatch_namespace",
    "exports",
  ])
    assert(!Object.hasOwn(config, key), "Unsupported Worker configuration.");
  const conn = new DatabaseSync(join(source, "flow.sqlite"), {
    readOnly: true,
    allowExtension: false,
  });
  try {
    const { origin: admin } = conn
      .prepare("SELECT origin FROM installations WHERE singleton=1")
      .get();
    const hostname = new URL(admin).hostname;
    assert(
      !vars.FLOW_ADMIN_HOST || vars.FLOW_ADMIN_HOST === hostname,
      "Administrative hostname differs from checkpoint.",
    );
    const map = routing(vars.FLOW_DOMAINS, hostname);
    reviewHosts(vars.FLOW_REVIEW_HOSTS, map);
    const sites = [],
      pages = [];
    const inventory = new Map(report.objects.map((x) => [x.key, x.sha256]));
    for (const { id } of conn
      .prepare("SELECT id FROM sites ORDER BY id")
      .all()) {
      z.uuid().parse(id);
      const key = "sites/" + id + "/active.json";
      if (!inventory.has(key)) continue;
      const bytes = readFileSync(join(source, "objects", key));
      assert(checksum(bytes) === inventory.get(key), "Checkpoint changed.");
      const pointer = JSON.parse(bytes);
      if (pointer.id === null) continue;
      const version = z.uuid().parse(pointer.id);
      const home = inventory.get(
        "sites/" + id + "/releases/" + version + "/pages/_home.html",
      );
      const primary = Object.keys(map).find((h) => map[h] === id);
      const address = primary
        ? "https://" + primary + "/"
        : admin + "/s/" + id + "/";
      const row = conn
        .prepare("SELECT base FROM releases WHERE site=? AND id=?")
        .get(id, version);
      assert(
        home && row?.base === address,
        "Missing homepage or stale canonical base.",
      );
      sites.push(address);
      pages.push(home);
    }
    const target = {
      account,
      script,
      database: db[0].database_id,
      bucket: r2[0].bucket_name,
      admin,
      sites,
    };
    checkTarget(target);
    return {
      migration,
      target,
      pages,
      recovery: checksum(JSON.stringify(report)),
    };
  } finally {
    conn.close();
  }
}
export function uploadWorker(
  candidate,
  folder,
  target,
  token,
  exec = execFileSync,
) {
  const receipt = join(folder, "upload.jsonl");
  const wrangler = join(candidate, "node_modules/.bin/wrangler");
  exec(
    wrangler,
    [
      "versions",
      "upload",
      "--config",
      "wrangler.jsonc",
      "--name",
      target.script,
    ],
    {
      cwd: candidate,
      stdio: "pipe",
      timeout: 180000,
      env: {
        PATH: process.env.PATH,
        HOME: folder,
        CI: "true",
        WRANGLER_SEND_METRICS: "false",
        WRANGLER_OUTPUT_FILE_PATH: receipt,
        CLOUDFLARE_ACCOUNT_ID: target.account,
        CLOUDFLARE_API_TOKEN: token,
      },
    },
  );
  return uploadResult(readFileSync(receipt, "utf8"), target.script);
}
export async function command(dir, args, env, token, d1Token) {
  const [action, releaseDir, source] = args;
  assert(
    args.length === 3 && ["plan", "apply"].includes(action),
    "Expected plan or apply and release and checkpoint directories.",
  );
  const expected = z.uuid().parse(env.FLOW_EXPECTED_DEPLOYMENT);
  const checkpoint = realpathSync(source);
  assert(
    !(checkpoint + sep).startsWith(realpathSync(dir) + sep),
    "Store recovery data outside the checkout.",
  );
  const release = {
    data: readFileSync(join(releaseDir, "flow.json")),
    signature: readFileSync(join(releaseDir, "flow.sig")),
    patch: readFileSync(join(releaseDir, "flow.patch")),
  };
  const policy = {
    track: env.FLOW_CHANNEL,
    mode: env.FLOW_UPDATE_POLICY,
    approve: env.FLOW_APPROVE_VERSION,
  };
  return withVerifiedTree(
    dir,
    release,
    env.FLOW_RELEASE_PUBLIC_KEY,
    policy,
    async ({ m, head, tree, folder, log, check, additions }) => {
      const cfg = join(dir, "wrangler.jsonc");
      assert(lstatSync(cfg).isFile(), "Expected a local configuration file.");
      const bytes = readFileSync(cfg),
        config = JSON.parse(bytes);
      const { migration, target, pages, recovery } = await checkpointTarget(
        checkpoint,
        env.FLOW_ROLLOUT_ACCOUNT,
        config,
        join(dir, "migrations"),
        additions,
      );
      const plan = {
        migration: migration
          ? {
              name: migration.name,
              statements: migration.steps,
              backfills: migration.fills.map((fill) => ({
                statement: fill.batch,
                maximumRows: 10000,
              })),
              pending: migration.pending,
            }
          : null,
        head,
        artifact: m.sha256,
        from: m.from,
        version: m.version,
        account: target.account,
        script: target.script,
        admin: target.admin,
        sites: target.sites.length,
        expected,
        recovery,
        configuration: checksum(bytes),
      };
      const approval = checksum(JSON.stringify(plan));
      if (action === "apply")
        assert(
          token && approval === env.FLOW_ROLLOUT_APPROVAL,
          "Missing deployment approval or changed plan.",
        );
      log("rollout-validating", { head, approval, version: m.version });
      validateCandidate(dir, tree, folder);
      const candidate = join(folder, "candidate");
      const index = checksum(readFileSync(join(candidate, "dist/index.html")));
      const verify = () => {
        check();
        assert(readFileSync(cfg).equals(bytes), "Owner configuration changed.");
      };
      verify();
      if (action === "plan") return { ...plan, approval };
      writeFileSync(join(candidate, "wrangler.jsonc"), bytes);
      const api = provider(target, token);
      if (migration)
        assert(d1Token && d1Token !== token, "Separate D1 token required.");
      return rollout(api, {
        migration: migration
          ? d1Updater(target, d1Token, migration, log)
          : undefined,
        expected,
        from: m.from,
        version: m.version,
        index,
        pages,
        log,
        verify,
        upload: async () => uploadWorker(candidate, folder, target, token),
      });
    },
  );
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const token = process.env.FLOW_ROLLOUT_TOKEN;
  const d1Token = process.env.FLOW_D1_ROLLOUT_TOKEN;
  delete process.env.FLOW_D1_ROLLOUT_TOKEN;
  delete process.env.FLOW_ROLLOUT_TOKEN;
  try {
    console.log(
      JSON.stringify(
        await command(
          process.cwd(),
          process.argv.slice(2),
          process.env,
          token,
          d1Token,
        ),
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(
      error instanceof RolloutError
        ? error.message
        : "Rollout stopped. Check the signed release, policy, approval, local configuration, checkpoint and provider state.",
    );
    console.error(
      "Review pnpm update:flow history and Cloudflare deployments before retrying. Do not replay an uncertain traffic switch.",
    );
    process.exitCode = 1;
  }
}

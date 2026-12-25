import { continuity, snapshotWorker } from "./continuity.mjs";
import { expansion } from "./expansion.mjs";
import { DatabaseSync } from "node:sqlite";
import { readdirSync } from "node:fs";
import { command, uploadWorker } from "./rollout.mjs";
import {
  create,
  verify,
  exportProjects,
  verifyInstallation,
} from "./recovery.mjs";
import { checksum } from "./release-checks.mjs";
import { signReviewed } from "./offline-sign.mjs";
// Exercise the real installer without credentials, remotes, or persistent signing keys.
import {
  mkdtempSync,
  copyFileSync,
  rmSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import assert from "node:assert/strict";
import { prepareRelease, install, rollback, distribute } from "./updates.mjs";
const temp = mkdtempSync(join(tmpdir(), "flow-smoke-"));
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
try {
  const build = join(temp, "publisher"),
    client = join(temp, "client");
  const paths = git(process.cwd(), "ls-files", "-z")
    .split("\0")
    .filter(
      (x) =>
        x &&
        /^(apps|packages|tests|scripts|config|public|migrations)\/|^(package.json|pnpm-lock.yaml|tsconfig.json|index.html|pnpm-workspace.yaml|playwright.config.ts|lighthouserc.json|vite.config.ts|LICENSE)$/.test(
          x,
        ),
    );
  const baseline = readdirSync("migrations")
    .filter((n) => n.endsWith(".sql"))
    .sort();
  const number = String(baseline.length + 1).padStart(4, "0");
  const migration = number + "_expand.sql";
  for (const root of [build, client]) {
    mkdirSync(root);
    for (const path of paths) {
      const out = join(root, path);
      mkdirSync(dirname(out), { recursive: true });
      copyFileSync(path, out);
    }
    const cfg = JSON.parse(readFileSync("config/wrangler.template"));
    cfg.name = root === client ? "flow-test-owner" : "flow-test-release";
    if (root === client) {
      cfg.d1_databases[0].database_id = "00000000-0000-4000-8000-000000000123";
      cfg.d1_databases[0].database_name = "owner-database";
      cfg.r2_buckets[0].bucket_name = "owner-images";
      cfg.vars = {
        FLOW_ADMIN_HOST: "owner.example",
        FLOW_DOMAINS: JSON.stringify({
          "site.example": "00000000-0000-4000-8000-000000000321",
        }),
      };
      cfg.routes = [{ pattern: "site.example", custom_domain: true }];
      cfg.durable_objects = {
        bindings: [{ name: "INSIGHTS", class_name: "SiteInsights" }],
      };
    }
    writeFileSync(join(root, "wrangler.jsonc"), JSON.stringify(cfg));
    git(root, "init", "-q");
    git(root, "config", "user.name", "Flow QA");
    git(root, "config", "user.email", "test@example.invalid");
    const put = (version) => {
      const file = join(root, "package.json"),
        pkg = JSON.parse(readFileSync(file));
      writeFileSync(file, JSON.stringify({ ...pkg, version }, null, 2) + "\n");
      git(root, "add", ".");
      git(root, "commit", "-qm", version);
    };
    put("1.0.0");
    if (root === build) {
      writeFileSync(
        join(root, "migrations", migration),
        expansion([
          {
            op: "create",
            table: "flow_notes_" + number,
            columns: [{ name: "flow_label", type: "TEXT" }],
          },
          {
            op: "add",
            table: "pages",
            column: {
              name: "flow_priority_" + number,
              type: "INTEGER",
              default: 0,
            },
          },
          {
            op: "add",
            table: "sites",
            column: { name: "flow_source_" + number, type: "TEXT" },
            backfill: "Existing",
          },
          {
            op: "index",
            name: "flow_queue_" + number,
            table: "pages",
            columns: ["site", "flow_priority_" + number],
          },
        ]),
      );
      put("1.0.1");
    }
  }
  const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" },
  });
  writeFileSync(join(build, ".git/info/exclude"), "output/\n");
  const candidate = prepareRelease(build, "HEAD^", "stable", true);
  const folder = join(build, "output/releases", candidate.version),
    keyPath = join(temp, "local-key.pem");
  writeFileSync(keyPath, privateKey, { mode: 0o600 });
  signReviewed(folder, candidate.manifestDigest, keyPath, publicKey);
  const release = {
    data: readFileSync(join(folder, "flow.json")),
    signature: readFileSync(join(folder, "flow.sig")),
    patch: readFileSync(join(folder, "flow.patch")),
  };
  distribute(build, "verify-release", "HEAD^", release, publicKey);
  const before = git(client, "rev-parse", "HEAD^{tree}");
  const config = readFileSync(join(client, "wrangler.jsonc"));
  // Exercise the offline rollout plan against an independent owner checkpoint.
  const database = join(temp, "sample.sqlite"),
    objects = join(temp, "objects"),
    checkpoint = join(temp, "recovery");
  const db = new DatabaseSync(database);
  for (const file of readdirSync("migrations")
    .filter((name) => name.endsWith(".sql"))
    .sort())
    db.exec(readFileSync(join("migrations", file), "utf8"));
  db.exec(
    "CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE,applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)",
  );
  for (const name of baseline)
    db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run(name);
  const site = "00000000-0000-4000-8000-000000000321",
    releaseId = "00000000-0000-4000-8000-000000000987";
  const home = Buffer.from("<h1>Public release</h1>");
  db.exec(`INSERT INTO users(id,name,email,password) VALUES('owner','Owner','owner@example.org','unusable');
  INSERT INTO installations VALUES(1,'owner','https://owner.example',1);
  INSERT INTO workspaces VALUES('w','Studio');
  INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,archived,created) VALUES('${site}','w','Example','Blog','Blank','en','UTC',0,1);
  INSERT INTO releases VALUES('${site}','${releaseId}',1,'owner',1,10,'https://site.example/');`);
  db.prepare("INSERT INTO release_contents VALUES(?,?,?)").run(
    site,
    releaseId,
    JSON.stringify({
      files: [{ key: "pages/_home.html", hash: checksum(home) }],
    }),
  );
  const layout = JSON.stringify({
    format: "flow-layout",
    schema: 1,
    revision: 2,
    title: "Example layout",
    blocks: [
      {
        id: releaseId,
        parent: null,
        tag: "h1",
        text: "Welcome",
        style: {},
        tablet: {},
        mobile: {},
      },
    ],
  });
  db.prepare("INSERT INTO workspace_layouts VALUES(?,?,?,?,?,?)").run(
    "w",
    releaseId,
    "Example layout",
    2,
    layout,
    1,
  );
  const asset = Buffer.from("fixture-media"),
    backup = Buffer.from('{"version":1}');
  const doc = JSON.stringify({
    schema: 1,
    description: "Fixture search description",
    noindex: false,
    blocks: JSON.parse(layout).blocks,
  });
  for (const [kind, slug] of [
    ["page", ""],
    ["post", "journal"],
  ]) {
    db.prepare(
      "INSERT INTO pages(site,id,kind,slug,title,document,version,archived,author,updated) VALUES(?,?,?,?,?,?,1,0,'owner',1)",
    ).run(site, crypto.randomUUID(), kind, slug, kind, doc);
  }
  db.exec("INSERT INTO workspace_members VALUES('w','owner','owner')");
  db.prepare("INSERT INTO collections VALUES(?,?,?,?)").run(
    site,
    "catalog",
    "Catalog",
    '[{"key":"title","type":"text"}]',
  );
  db.prepare("INSERT INTO collection_items VALUES(?,?,?,?,1)").run(
    site,
    "catalog",
    "item",
    '{"title":"Example"}',
  );
  db.prepare("INSERT INTO site_design VALUES(?,1,?,'owner',1)").run(
    site,
    JSON.stringify({
      redirects: [{ from: "old", to: "journal", status: 301 }],
      components: [
        { id: releaseId, name: "Heading", blocks: JSON.parse(layout).blocks },
      ],
    }),
  );
  db.prepare(
    "INSERT INTO mcp_connections VALUES(?,?,'owner','https://issuer.example','example','local-test','read')",
  ).run(crypto.randomUUID(), site);
  db.prepare(
    "INSERT INTO release_forms VALUES(?,?,'page','block','','{}')",
  ).run(site, releaseId);
  db.prepare(
    "INSERT INTO form_submissions VALUES(?,?,?,'page','block',1,?)",
  ).run(site, crypto.randomUUID(), releaseId, '{"answer":"Example"}');
  db.prepare("INSERT INTO assets VALUES(?,?,?,1,1,?,1)").run(
    site,
    checksum(asset),
    "Fixture",
    asset.length,
  );
  db.prepare("INSERT INTO backups VALUES(?,'saved',1,?,?,2,1,1)").run(
    site,
    checksum(backup),
    backup.length,
  );
  db.close();
  const base = join(objects, "sites", site);
  const pages = join(base, "releases", releaseId, "pages");
  mkdirSync(pages, { recursive: true });
  writeFileSync(join(pages, "_home.html"), home);
  writeFileSync(
    join(base, "active.json"),
    JSON.stringify({ origin: "https://owner.example", id: releaseId }),
  );
  for (const [name, body] of [
    ["media/" + checksum(asset), asset],
    ["backups/saved.json", backup],
  ]) {
    mkdirSync(dirname(join(base, name)), { recursive: true });
    writeFileSync(join(base, name), body);
  }
  const original = await create(database, objects, checkpoint);
  const settings = join(temp, "offline-projects");
  mkdirSync(settings);
  const projectName = "flow-code." + site + "." + releaseId + ".json";
  const localCode = Buffer.from(
    JSON.stringify({
      schema: 1,
      entries: [
        {
          path: "*",
          css: "h1 { color: navy; }",
          javascript: "document.title = 'Example';",
        },
      ],
    }),
  );
  writeFileSync(join(settings, projectName), localCode);
  const backups = join(temp, "installer-checkpoints");
  mkdirSync(backups);
  const previousWorker = snapshotWorker(client, join(temp, "previous-worker"));
  const next = install(client, release, publicKey, {
    apply: true,
    recovery: { database, objects, destination: backups },
  });
  assert.ok(next.installed);
  assert.equal(
    JSON.parse(readFileSync(join(client, "wrangler.jsonc"))).name,
    "flow-test-owner",
  );
  assert.deepEqual(readFileSync(join(client, "wrangler.jsonc")), config);

  const captured = join(backups, readdirSync(backups)[0], "checkpoint");
  assert.deepEqual(await verify(captured), original);
  assert.deepEqual(
    await create(database, objects, join(temp, "after-install")),
    original,
  );

  const bundle = join(temp, "installation");
  const exports = await Promise.allSettled([
    exportProjects(checkpoint, client, settings, bundle),
    exportProjects(checkpoint, client, settings, bundle),
  ]);
  assert.equal(exports.filter((x) => x.status === "fulfilled").length, 1);
  const verified = await verifyInstallation(bundle);
  assert.equal(verified.releases, 1);
  assert.deepEqual(
    readFileSync(join(bundle, "projects", projectName)),
    localCode,
  );
  assert.deepEqual(
    readFileSync(join(bundle, "application/wrangler.jsonc")),
    config,
  );
  const snapshot = new DatabaseSync(join(bundle, "data/flow.sqlite"), {
    readOnly: true,
  });
  assert.equal(
    snapshot.prepare("SELECT data FROM workspace_layouts").get().data,
    layout,
  );
  snapshot.close();
  console.log(
    "Verified a competing installation export, custom layout, release bytes and owner configuration.",
  );
  const env = {
    FLOW_ROLLOUT_ACCOUNT: "a".repeat(32),
    FLOW_EXPECTED_DEPLOYMENT: releaseId,
    FLOW_RELEASE_PUBLIC_KEY: publicKey,
  };
  const plan = await command(client, ["plan", folder, checkpoint], env);
  assert.equal(plan.sites, 1);
  assert.equal(plan.migration.name, migration);
  assert.equal(plan.migration.pending, true);
  assert.equal(plan.migration.statements.length, 4);
  assert.equal(plan.migration.backfills.length, 1);
  assert.equal(plan.configuration, checksum(config));
  assert.equal(plan.head, next.commit);
  await assert.rejects(
    command(client, ["apply", folder, checkpoint], {
      ...env,
      FLOW_ROLLOUT_APPROVAL: "incorrect",
    }),
    /approval/,
  );
  const receipt = uploadWorker(
    client,
    temp,
    { account: env.FLOW_ROLLOUT_ACCOUNT, script: plan.script },
    "fixture",
    (file, args, options) => {
      assert.deepEqual(args, [
        "versions",
        "upload",
        "--config",
        "wrangler.jsonc",
        "--name",
        "flow-test-owner",
      ]);
      assert.equal(options.env.CLOUDFLARE_API_TOKEN, "fixture");
      writeFileSync(
        options.env.WRANGLER_OUTPUT_FILE_PATH,
        JSON.stringify({
          type: "version-upload",
          version: 1,
          worker_name: plan.script,
          version_id: releaseId,
        }),
      );
    },
  );
  assert.equal(receipt, releaseId);
  console.log(
    "Verified offline rollout planning, recovery checks, approval denial and a simulated upload receipt.",
  );
  const candidateWorker = snapshotWorker(
    client,
    join(temp, "installed-worker"),
  );
  rollback(client, next.commit);
  await verifyInstallation(bundle);
  for (const root of [settings, join(bundle, "projects")])
    assert.deepEqual(readFileSync(join(root, projectName)), localCode);
  console.log(
    "Verified original static CSS and JavaScript through installation, offline export and rollback.",
  );
  assert.deepEqual(
    await create(database, objects, join(temp, "after-rollback")),
    original,
  );
  console.log(
    "Verified matching database and object inventories before installation, at checkpoint, after installation and after source rollback.",
  );
  assert.deepEqual(readFileSync(join(client, "wrangler.jsonc")), config);
  assert.equal(git(client, "rev-parse", "HEAD^{tree}"), before);
  console.log(
    "Verified signed installation, preservation of the owner configuration and exact source rollback.",
  );
  await continuity(previousWorker, candidateWorker, client);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

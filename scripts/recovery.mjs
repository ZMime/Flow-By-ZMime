// Local operator tool. No Cloudflare credentials, SQL imports or writes to the source installation.
import { execFileSync } from "node:child_process";
import { parseProject } from "./static-settings.mjs";
import { rehearsal } from "./rehearsal.mjs";
import { DatabaseSync, backup } from "node:sqlite";
import { createHash } from "node:crypto";
import {
  chmodSync,
  constants,
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

function requireValue(condition, message) {
  if (!condition) throw Error(message);
}
async function hash(file) {
  const digest = createHash("sha256");
  for await (const bytes of createReadStream(file)) digest.update(bytes);
  return digest.digest("hex");
}
function regular(file) {
  const stat = lstatSync(file);
  requireValue(stat.isFile(), "Expected an ordinary file without links.");
  return stat;
}
function list(root, prefix = "") {
  requireValue(
    lstatSync(root).isDirectory(),
    "Expected a directory without symbolic links.",
  );
  const entries = [];
  for (const name of readdirSync(root).sort()) {
    requireValue(!/[\\:\x00-\x1f]/.test(name), "Unsupported object name.");
    const target = join(root, name),
      stat = lstatSync(target);
    if (stat.isDirectory()) entries.push(...list(target, prefix + name + "/"));
    else {
      regular(target);
      entries.push(prefix + name);
    }
  }
  return entries;
}
function copy(source, target) {
  regular(source);
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  copyFileSync(source, target, constants.COPYFILE_EXCL);
  chmodSync(target, 0o600);
}
function destination(path, sources) {
  const dir = resolve(path);
  const parent = realpathSync(dirname(dir));
  const target = join(parent, basename(dir));
  for (const src of sources) {
    const root = realpathSync(src);
    requireValue(
      target !== root && !target.startsWith(root + sep),
      "Choose a separate output directory.",
    );
  }
  mkdirSync(dir, { mode: 0o700 });
  return dir;
}
function open(file) {
  regular(file);
  const db = new DatabaseSync(file, { readOnly: true, allowExtension: false });
  db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;");
  return db;
}
async function inventory(dir) {
  const database = join(dir, "flow.sqlite"),
    bucket = join(dir, "objects");
  requireValue(
    !existsSync(database + "-wal") && !existsSync(database + "-journal"),
    "Use a standalone SQLite checkpoint.",
  );
  const objects = new Map();
  for (const key of list(bucket)) {
    const file = join(bucket, key);
    objects.set(key, {
      key,
      bytes: regular(file).size,
      sha256: await hash(file),
    });
  }
  function check(key, digest, size) {
    const item = objects.get(key);
    requireValue(
      item &&
        item.sha256 === digest &&
        (size === undefined || size === item.bytes),
      "Missing or damaged object: " + key,
    );
    return item;
  }
  const db = open(database);
  try {
    requireValue(
      db.prepare("PRAGMA integrity_check").get().integrity_check === "ok" &&
        !db.prepare("PRAGMA foreign_key_check").get(),
      "Database integrity check failed.",
    );
    const installation = db
      .prepare("SELECT origin FROM installations WHERE singleton=1")
      .get();
    requireValue(installation, "No installation record.");
    const sites = db.prepare("SELECT id FROM sites ORDER BY id").all();
    for (const { site, id, bytes } of db
      .prepare("SELECT site,id,bytes FROM assets")
      .iterate())
      check("sites/" + site + "/media/" + id, id, bytes);
    for (const { site, id, checksum, bytes } of db
      .prepare("SELECT site,id,checksum,bytes FROM backups")
      .iterate())
      check("sites/" + site + "/backups/" + id + ".json", checksum, bytes);
    for (const { id, data } of db
      .prepare("SELECT id,data FROM site_resources")
      .iterate())
      requireValue(
        createHash("sha256").update(data).digest("hex") === id.split(".")[0],
        "Corrupt embedded file.",
      );
    let releases = 0;
    for (const { site, id, base, manifest } of db
      .prepare(
        "SELECT r.site,r.id,r.base,c.manifest FROM releases r LEFT JOIN release_contents c ON c.site=r.site AND c.release=r.id",
      )
      .iterate()) {
      requireValue(
        manifest,
        "A legacy release lacks integrity records. Preserve it separately before migration.",
      );
      const { files } = JSON.parse(manifest);
      requireValue(
        files.some((f) => f.key === "pages/_home.html"),
        "Missing release home page.",
      );
      for (const file of files) {
        const key = "sites/" + site + "/releases/" + id + "/" + file.key;
        const entry = check(key, file.hash);
        if (
          file.key.startsWith("pages/") &&
          readFileSync(join(bucket, key), "utf8").includes("<form ")
        )
          entry.customMetadata = { forms: "yes", base };
      }
      releases++;
    }
    for (const { id } of sites) {
      const key = "sites/" + id + "/active.json";
      if (!objects.has(key)) continue;
      const pointer = JSON.parse(readFileSync(join(bucket, key), "utf8"));
      requireValue(
        pointer.origin === installation.origin &&
          (pointer.id === null ||
            db
              .prepare("SELECT 1 FROM releases WHERE site=? AND id=?")
              .get(id, pointer.id)),
        "Live release pointer does not match this installation.",
      );
    }
    return {
      format: 1,
      sites: sites.length,
      releases,
      database: await hash(database),
      objects: [...objects.values()],
    };
  } finally {
    db.close();
  }
}
export async function verify(source) {
  const manifest = join(source, "manifest.json");
  regular(manifest);
  const expected = JSON.parse(readFileSync(manifest, "utf8"));
  const actual = await inventory(source);
  requireValue(
    JSON.stringify(expected) === JSON.stringify(actual),
    "Recovery inventory mismatch.",
  );
  return actual;
}
export async function create(database, bucket, out) {
  const db = open(database);
  let dir;
  try {
    dir = destination(out, [bucket]);
    const file = join(dir, "flow.sqlite");
    await backup(db, file);
    chmodSync(file, 0o600);
    const copyDb = new DatabaseSync(file);
    try {
      copyDb.exec("PRAGMA trusted_schema=OFF; PRAGMA journal_mode=DELETE;");
    } finally {
      copyDb.close();
    }
  } finally {
    db.close();
  }
  const root = join(dir, "objects");
  mkdirSync(root, { mode: 0o700 });
  for (const key of list(bucket)) copy(join(bucket, key), join(root, key));
  const manifest = await inventory(dir);
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    { flag: "wx", mode: 0o600 },
  );
  return verify(dir);
}
export async function rehearse(source, root = undefined) {
  const report = await verify(source);
  const migration = rehearsal(join(source, "flow.sqlite"), root);
  const after = await verify(source);
  requireValue(
    JSON.stringify(report) === JSON.stringify(after),
    "Source checkpoint changed during rehearsal.",
  );
  return { ...report, migration };
}
export async function restore(source, out) {
  const manifest = await verify(source),
    dir = destination(out, [source]);
  mkdirSync(join(dir, "objects"), { mode: 0o700 });
  for (const key of [
    "flow.sqlite",
    ...manifest.objects.map((o) => "objects/" + o.key),
    "manifest.json",
  ])
    copy(join(source, key), join(dir, key));
  return verify(dir);
}
const sourceFiles =
  /^(?:(?:apps|packages|tests|scripts)\/[a-zA-Z0-9_/-]+(?:\.[a-zA-Z0-9_-]+)*\.(?:mjs|mts|ts|tsx|css)|migrations\/[\w-]+\.sql|public\/flow\.svg|config\/(?:analytics\.json|flow-(?:updates|rollout)\.yml|wrangler\.template)|index\.html|package\.json|pnpm-(?:lock|workspace)\.yaml|tsconfig\.json|(?:vite|playwright)\.config\.ts|lighthouserc\.json|LICENSE|wrangler\.jsonc)$/;
const required = [
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "apps/worker/index.ts",
  "index.html",
  "scripts/recovery.mjs",
  "config/wrangler.template",
  "LICENSE",
  "wrangler.jsonc",
];
async function application(root) {
  const files = list(root);
  requireValue(
    required.every((x) => files.includes(x)) &&
      files.every((x) => sourceFiles.test(x)),
    "Unexpected or incomplete application source.",
  );
  const pkg = JSON.parse(readFileSync(join(root, "package.json")));
  requireValue(
    pkg.name === "flow-by-zmime" && typeof pkg.version === "string",
    "Invalid Flow application.",
  );
  const entries = [];
  for (const key of files)
    entries.push({ key, sha256: await hash(join(root, key)) });
  return { version: pkg.version, entries };
}
// Optional projects stay outside both executable files and public objects.
// Hash the exact original bytes. The source code is never evaluated.
function projects(root, database) {
  requireValue(
    lstatSync(root).isDirectory(),
    "Choose a separate settings directory without links.",
  );
  const files = readdirSync(root).sort();
  requireValue(
    files.length > 0 && files.length <= 100,
    "Choose 1 to 100 saved static projects.",
  );
  const db = open(database);
  try {
    const release = db.prepare(
      "SELECT 1 FROM release_contents WHERE site=? AND release=?",
    );
    return files.map((key) => {
      const match =
        /^flow-code\.([a-z0-9-]{1,64})\.([a-z0-9-]{1,64})\.json$/.exec(key);
      requireValue(
        match && release.get(match[1], match[2]),
        "Settings must name a verified site and release in the checkpoint.",
      );
      const file = join(root, key);
      const stat = regular(file);
      requireValue(
        stat.size <= 256000 && stat.nlink === 1,
        "Choose settings up to 256 KB without links.",
      );
      const bytes = readFileSync(file);
      try {
        parseProject(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      } catch {
        throw Error(
          "Invalid static settings. Save the project again from Customize ZIP.",
        );
      }
      return { key, sha256: createHash("sha256").update(bytes).digest("hex") };
    });
  } finally {
    db.close();
  }
}
export async function verifyInstallation(source) {
  const receipt = join(source, "installation.json");
  regular(receipt);
  const expected = JSON.parse(readFileSync(receipt, "utf8"));
  const withProjects = expected?.format === 2;
  requireValue(
    lstatSync(source).isDirectory() &&
      readdirSync(source).sort().join(",") ===
        (withProjects
          ? "application,data,installation.json,projects"
          : "application,data,installation.json"),
    "Unexpected installation folder.",
  );
  const app = await application(join(source, "application"));
  const data = join(source, "data");
  requireValue(
    lstatSync(data).isDirectory() &&
      readdirSync(data).sort().join(",") ===
        "flow.sqlite,manifest.json,objects",
    "Unexpected data folder.",
  );
  const report = await verify(data);
  const actual = {
    format: withProjects ? 2 : 1,
    application: app,
    manifest: await hash(join(data, "manifest.json")),
    ...(withProjects
      ? {
          projects: projects(
            join(source, "projects"),
            join(data, "flow.sqlite"),
          ),
        }
      : {}),
  };
  requireValue(
    JSON.stringify(actual) === JSON.stringify(expected),
    "Installation export mismatch.",
  );
  return report;
}
export async function exportProjects(source, checkout, settings, out) {
  return exportInstallation(source, checkout, out, settings);
}
export async function exportInstallation(
  source,
  checkout,
  out,
  settings = undefined,
) {
  const report = await verify(source);
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: checkout,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trimEnd();
  requireValue(
    realpathSync(checkout) ===
      realpathSync(git("rev-parse", "--show-toplevel")),
    "Choose the Flow checkout root.",
  );
  const revision = git("rev-parse", "HEAD");
  const clean = () =>
    requireValue(
      git("rev-parse", "HEAD") === revision &&
        !git("status", "--porcelain", "--untracked-files=no"),
      "Use an unchanged application checkout.",
    );
  clean();
  const names = git("ls-tree", "-rz", "--name-only", "HEAD")
    .split("\0")
    .filter((k) => sourceFiles.test(k));
  requireValue(
    required.every((k) => names.includes(k)),
    "Required tracked application files are missing.",
  );
  const inputs = settings
    ? projects(settings, join(source, "flow.sqlite"))
    : undefined;
  const root = destination(
    out,
    settings ? [source, checkout, settings] : [source, checkout],
  );
  if (inputs)
    for (const { key } of inputs)
      copy(join(settings, key), join(root, "projects", key));
  const app = join(root, "application");
  for (const key of names) {
    const file = join(checkout, key);
    requireValue(
      realpathSync(file) === join(realpathSync(checkout), key),
      "Refusing linked source files.",
    );
    copy(file, join(app, key));
  }
  const data = join(root, "data");
  const restored = await restore(source, data);
  requireValue(
    JSON.stringify(restored) === JSON.stringify(report),
    "Checkpoint changed during export.",
  );
  const inventory = await application(app);
  for (const { key, sha256 } of inventory.entries)
    requireValue(
      (await hash(join(checkout, key))) === sha256,
      "Application changed during export.",
    );
  clean();
  if (inputs) {
    for (const folder of [settings, join(root, "projects")])
      requireValue(
        JSON.stringify(inputs) ===
          JSON.stringify(projects(folder, join(data, "flow.sqlite"))),
        "Static projects changed during export.",
      );
  }
  writeFileSync(
    join(root, "installation.json"),
    JSON.stringify(
      {
        format: inputs ? 2 : 1,
        application: inventory,
        manifest: await hash(join(data, "manifest.json")),
        ...(inputs ? { projects: inputs } : {}),
      },
      null,
      2,
    ) + "\n",
    { flag: "wx", mode: 0o600 },
  );
  return verifyInstallation(root);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [command, ...args] = process.argv.slice(2);
  const commands = {
    create,
    verify,
    restore,
    rehearse,
    export: exportInstallation,
    "export-projects": exportProjects,
    "verify-export": verifyInstallation,
  };
  const fn = commands[command];
  if (!Object.hasOwn(commands, command) || args.length !== fn.length)
    throw Error(
      "Use create DATABASE BUCKET NEW_DIRECTORY, verify DIRECTORY, rehearse DIRECTORY, restore DIRECTORY NEW_DIRECTORY, export DIRECTORY CHECKOUT NEW_DIRECTORY export-projects CHECKPOINT CHECKOUT SETTINGS_DIRECTORY NEW_DIRECTORY or verify-export DIRECTORY",
    );
  const report = await fn(...args);
  if (report.migration) console.log(JSON.stringify(report.migration));
  console.log(
    "Verified",
    report.sites,
    "sites,",
    report.releases,
    "releases and",
    report.objects.length,
    "objects.",
  );
}

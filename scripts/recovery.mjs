// Local operator tool. No Cloudflare credentials, SQL imports or writes to the source installation.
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
export async function rehearse(source) {
  const report = await verify(source);
  const migration = rehearsal(join(source, "flow.sqlite"));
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
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [command, ...args] = process.argv.slice(2);
  const fn = { create, verify, restore, rehearse }[command];
  if (
    !Object.hasOwn({ create, verify, restore, rehearse }, command) ||
    args.length !== fn.length
  )
    throw Error(
      "Use create DATABASE BUCKET NEW_DIRECTORY, verify DIRECTORY, rehearse DIRECTORY or restore DIRECTORY NEW_DIRECTORY",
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

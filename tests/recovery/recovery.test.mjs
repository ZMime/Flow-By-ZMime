import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { create, verify, restore } from "../../scripts/recovery.mjs";

function sample(t) {
  const dir = mkdtempSync(join(tmpdir(), "flow-recovery-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dbPath = join(dir, "source.sqlite"),
    bucket = join(dir, "bucket"),
    out = join(dir, "out"),
    target = join(dir, "restored");
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode=WAL;PRAGMA foreign_keys=ON");
  for (const file of readdirSync("migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    db.exec(readFileSync(join("migrations", file), "utf8"));
  const html = "<form method='post'>Hello</form>",
    file = "pages/_home.html",
    hash = (text) => createHash("sha256").update(text).digest("hex");
  const key = "sites/site/releases/rev/" + file;
  db.exec(`INSERT INTO users(id,name,email,password) VALUES('owner','Owner','owner@example.org','unusable');
 INSERT INTO installations VALUES(1,'owner','https://admin.example.org',1);
 INSERT INTO workspaces VALUES('w','Studio');
 INSERT INTO sites VALUES('site','w','Draft','Blog','Blank','en','UTC',0,1),('other','w','Second','Blog','Blank','en','UTC',1,2);
 INSERT INTO releases VALUES('site','rev',1,'owner',1,10,'https://site.example.org/');
 INSERT INTO assets VALUES('site','${hash("image")}','Img',1,1,5,1);
 INSERT INTO backups VALUES('site','b',1,'${hash("{}")}',2,1,1,0);`);
  db.prepare("INSERT INTO release_contents VALUES('site','rev',?)").run(
    JSON.stringify({ files: [{ key: file, hash: hash(html) }] }),
  );
  t.after(() => db.close());
  for (const [path, body] of [
    [key, html],
    ["sites/site/media/" + hash("image"), "image"],
    ["sites/site/backups/b.json", "{}"],
    [
      "sites/site/active.json",
      JSON.stringify({ origin: "https://admin.example.org", id: "rev" }),
    ],
  ]) {
    const dest = join(bucket, path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, body);
  }
  return { out, dbPath, bucket, target, key };
}
test("captures a WAL database, verifies file bytes and restores to a fresh independent directory", async (t) => {
  const { out, dbPath, bucket, target, key } = sample(t);
  const result = await create(dbPath, bucket, out);
  assert.equal(result.sites, 2);
  assert.equal(result.releases, 1);
  assert.equal(result.objects.length, 4);
  assert.deepEqual(result.objects.find((x) => x.key === key).customMetadata, {
    forms: "yes",
    base: "https://site.example.org/",
  });
  const attempts = await Promise.allSettled([
    restore(out, target),
    restore(out, target),
  ]);
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  assert.deepEqual(await verify(target), result);
  writeFileSync(join(out, "objects", key), "changed");
  await assert.rejects(restore(out, target + "-invalid"), /damaged/);
  assert(!existsSync(target + "-invalid"));
  assert.deepEqual(await verify(target), result);
});
test("refuses a missing media copy and a linked object", async (t) => {
  const { out, dbPath, bucket, target } = sample(t);
  rmSync(join(bucket, "sites/site/media"), { recursive: true });
  await assert.rejects(create(dbPath, bucket, out), /damaged/);
  assert(!existsSync(join(out, "manifest.json")));
  symlinkSync(dbPath, join(bucket, "link"));
  await assert.rejects(create(dbPath, bucket, target), /links/);
});
test("rejects an inconsistent release pointer and a nested recovery path", async (t) => {
  const { out, dbPath, bucket } = sample(t);
  await assert.rejects(create(dbPath, bucket, join(bucket, "new")), /separate/);
  writeFileSync(
    join(bucket, "sites/site/active.json"),
    JSON.stringify({ origin: "https://admin.example.org", id: "missing" }),
  );
  await assert.rejects(create(dbPath, bucket, out), /pointer/);
});

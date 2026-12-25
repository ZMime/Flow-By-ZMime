// Compare a verified checkpoint with historical schemas, then exercise the upgrade
// on a disposable copy. No SQL or path supplied by the operator is executed.
import { parseExpansion } from "./expansion.mjs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL("../migrations/", import.meta.url));
// Pin names, order and bytes of the reviewed migration sequence.
const reviewed =
  "3843dc3df1ba7738fa6ecb22f3694bc6787c7ce384661dc48a7ccdf94574f657";
function check(ok, message) {
  if (!ok) throw Error(message);
}
export function history(root = directory) {
  const files = readdirSync(root)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const entries = files.map((name) => [
    name,
    readFileSync(join(root, name), "utf8"),
  ]);
  check(
    createHash("sha256")
      .update(JSON.stringify(entries.slice(0, 39)))
      .digest("hex") === reviewed,
    "Migration history changed. Review the ordered SQL files before rehearsal.",
  );
  for (let i = 39; i < entries.length; i++)
    parseExpansion(...entries[i], i + 1);
  return entries;
}
function schema(db) {
  return db
    .prepare(
      "SELECT type,name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND name NOT IN ('d1_migrations','_cf_KV') ORDER BY type,name",
    )
    .all();
}
function valid(db) {
  check(
    db.prepare("PRAGMA integrity_check").get().integrity_check === "ok" &&
      !db.prepare("PRAGMA foreign_key_check").get(),
    "Integrity or foreign key check failed.",
  );
}
function replay(db, sql, commit) {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(sql);
    check(db.isTransaction, "Unexpected transaction boundary.");
    db.exec(commit ? "COMMIT" : "ROLLBACK");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}
const quote = (name) => '"' + name.replaceAll('"', '""') + '"';
function compare(source, candidate, tables) {
  let records = 0;
  for (const { name, type } of tables) {
    if (type !== "table") continue;
    const fields = source
      .prepare("SELECT name FROM pragma_table_info(?) ORDER BY cid")
      .all(name)
      .map((c) => quote(c.name));
    const sql =
      "SELECT rowid AS __original_row," +
      fields.join(",") +
      " FROM " +
      quote(name) +
      " ORDER BY rowid";
    const rows = (db) => {
      const q = db.prepare(sql);
      q.setReadBigInts(true);
      return q.iterate();
    };
    const current = rows(candidate);
    for (const old of rows(source)) {
      check(
        isDeepStrictEqual(old, current.next().value),
        "An existing record changed during migration.",
      );
      records++;
    }
    check(current.next().done, "Unexpected rows added to a populated schema.");
  }
  return records;
}
function simulate(source, candidate, reference, root) {
  const entries = history(root),
    original = schema(source);
  let version = 0;
  for (const [name, sql] of entries) {
    reference.exec(sql);
    version++;
    if (isDeepStrictEqual(schema(reference), original)) break;
  }
  check(
    isDeepStrictEqual(schema(reference), original),
    "Unknown schema or incomplete migration. Inspect the original ledger before continuing.",
  );
  const ledger = source
    .prepare(
      "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='d1_migrations'",
    )
    .get();
  if (ledger) {
    const names = source
      .prepare("SELECT name FROM d1_migrations ORDER BY id")
      .all()
      .map((r) => r.name);
    check(
      isDeepStrictEqual(
        names,
        entries.slice(0, version).map(([name]) => name),
      ),
      "Migration ledger does not match the checkpoint schema.",
    );
  }
  const applied = [];
  for (const [name, sql] of entries.slice(version)) {
    const before = schema(candidate);
    replay(candidate, sql, false);
    check(
      isDeepStrictEqual(before, schema(candidate)),
      "Interrupted migration did not roll back.",
    );
    replay(candidate, sql, true);
    reference.exec(sql);
    check(
      isDeepStrictEqual(schema(reference), schema(candidate)),
      "Migration result differs from the expected schema.",
    );
    applied.push(name);
  }
  valid(candidate);
  return {
    from: version,
    to: entries.length,
    ledger: !!ledger,
    applied,
    records: compare(source, candidate, original),
  };
}
export function rehearsal(file, root = directory) {
  const folder = mkdtempSync(join(tmpdir(), "flow-schema-"));
  const opened = [];
  function open(path, readOnly = false) {
    const db = new DatabaseSync(path, { readOnly, allowExtension: false });
    opened.push(db);
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON");
    return db;
  }
  try {
    const target = join(folder, "candidate.sqlite");
    copyFileSync(file, target);
    return simulate(open(file, true), open(target), open(":memory:"), root);
  } finally {
    try {
      for (const db of opened) db.close();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
}

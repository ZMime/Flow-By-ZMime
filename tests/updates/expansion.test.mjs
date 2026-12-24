import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, cpSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { expansion, parseExpansion } from "../../scripts/expansion.mjs";
import { history } from "../../scripts/rehearsal.mjs";
import { migrationPlan, d1Updater } from "../../scripts/d1-update.mjs";

const spec = [
  {
    op: "create",
    table: "flow_fixture",
    columns: [{ name: "flow_title", type: "TEXT" }],
  },
  {
    op: "add",
    table: "sites",
    column: { name: "flow_status", type: "TEXT", default: "Current" },
  },
  {
    op: "index",
    name: "flow_fixture_status",
    table: "sites",
    columns: ["workspace", "flow_status"],
  },
];
const target = {
  account: "a".repeat(32),
  database: randomUUID(),
  admin: "https://owner.example.org",
};
function setup(t, operations = spec) {
  const root = mkdtempSync(join(tmpdir(), "flow-schema-test-"));
  cpSync("migrations", root, { recursive: true });
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    rmSync(root, { recursive: true, force: true });
  });
  const initial = history(root);
  db.exec(
    "CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT UNIQUE,applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)",
  );
  for (const [name, sql] of initial) {
    db.exec(sql);
    db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run(name);
  }
  const oldWrite =
    "INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,created) VALUES(?,'w','Site','Blog','Blank','en','UTC',1)";
  db.exec(
    "INSERT INTO users(id,name,email,password) VALUES('owner','Owner','owner@example.org','fixture'); INSERT INTO installations VALUES(1,'owner','https://owner.example.org',1); INSERT INTO workspaces VALUES('w','Test')",
  );
  db.prepare(oldWrite).run("first");
  const n = initial.length + 1,
    name = String(n).padStart(4, "0") + "_expand.sql",
    sql = expansion(operations);
  writeFileSync(join(root, name), sql);
  const report = { applied: [name], ledger: true, to: n };
  const plan = migrationPlan(root, [{ name, sql }], report);
  const flags = {},
    events = [];
  let writes = 0;
  const transport = async (url, options) => {
    assert.equal(
      url,
      "https://api.cloudflare.com/client/v4/accounts/" +
        target.account +
        "/d1/database/" +
        target.database +
        "/query",
    );
    assert.equal(options.headers.Authorization, "Bearer test-only");
    assert.equal(options.redirect, "error");
    if (flags.denied) return new Response("private failure", { status: 403 });
    const { batch } = JSON.parse(options.body);
    const write = batch[0].sql.startsWith("INSERT");
    if (write) writes++;
    db.exec("BEGIN IMMEDIATE");
    const result = [];
    try {
      for (const { sql, params = [] } of batch) {
        const rows = db.prepare(sql).all(...params);
        result.push({ success: true, results: rows });
        if (flags.interrupt && sql.startsWith("ALTER"))
          throw Error("interrupted");
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    if (flags.stopAfterFill && batch[0].sql.startsWith("UPDATE"))
      throw Error("lost fill receipt");
    if (write && flags.lost) throw Error("response lost");
    if (flags.incomplete && !write) delete result.at(-1).results;
    return Response.json({ success: true, result });
  };
  const api = d1Updater(
    target,
    "test-only",
    plan,
    (event) => events.push(event),
    transport,
  );
  return {
    db,
    api,
    flags,
    writes: () => writes,
    events,
    oldWrite,
    plan,
    root,
    report,
  };
}
test("only canonical additive expansions, compatible fields and simple indexes are accepted", () => {
  const sql = expansion(spec);
  assert.equal(parseExpansion("0038_expand.sql", sql, 38).length, 3);
  assert.throws(() =>
    parseExpansion("0038_expand.sql", sql + "DELETE FROM sites;", 38),
  );
  assert.throws(() => parseExpansion("0038_expand.sql", sql, 39));
  for (const op of [
    { op: "drop", table: "sites" },
    { ...spec[0], table: "users" },
    { ...spec[1], table: "sessions" },
    { ...spec[1], column: { ...spec[1].column, default: "bad';" } },
    { ...spec[2], columns: ["x", "x"] },
    { ...spec[2], unique: true },
    { ...spec[2], columns: ["lower(name)"] },
  ]) {
    assert.throws(() => expansion([op]));
  }
});
test("interruption preserves the ledger and old rows, retry backfills and allows both writers", async (t) => {
  const f = setup(t);
  f.flags.interrupt = true;
  await assert.rejects(f.api.apply(), /interrupted/);
  assert.equal(await f.api.inspect(), "pending");
  assert.throws(() => f.db.prepare("SELECT flow_status FROM sites"));
  f.flags.interrupt = false;
  await f.api.apply();
  f.db.prepare(f.oldWrite).run("old");
  f.db.exec("UPDATE sites SET flow_status='New' WHERE id='old'");
  assert.deepEqual(
    f.db
      .prepare("SELECT flow_status FROM sites ORDER BY id")
      .all()
      .map((x) => x.flow_status),
    ["Current", "New"],
  );
  assert.equal(await f.api.inspect(), "applied");
  assert.equal(f.events.at(-1), "migration-verified");
});
test("concurrent writers cannot duplicate a migration", async (t) => {
  const f = setup(t);
  const results = await Promise.allSettled([f.api.apply(), f.api.apply()]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(await f.api.inspect(), "applied");
  assert.equal(
    f.db
      .prepare("SELECT count(*) n FROM d1_migrations WHERE name=?")
      .get(f.plan.name).n,
    1,
  );
});
test("a lost response resumes by validating the committed state, without another write", async (t) => {
  const f = setup(t);
  f.flags.lost = true;
  await assert.rejects(f.api.apply(), /response lost/);
  await f.api.apply();
  assert.equal(f.writes(), 1);
});
test("wrong account data, denied token, unexpected schema and large indexes block the batch", async (t) => {
  const f = setup(t);
  f.flags.denied = true;
  await assert.rejects(f.api.apply(), /permissions/);
  f.flags.denied = false;
  f.flags.incomplete = true;
  await assert.rejects(f.api.apply(), /Incomplete D1/);
  f.flags.incomplete = false;
  f.db.exec("UPDATE installations SET origin='https://elsewhere.example.org'");
  await assert.rejects(f.api.apply(), /installation/);
  f.db.exec(
    "UPDATE installations SET origin='https://owner.example.org'; CREATE TABLE extra(id TEXT)",
  );
  await assert.rejects(f.api.apply(), /schema/);
  assert.equal(f.writes(), 0);
  const g = setup(t);
  g.db.exec(
    "WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<10000) INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,created) SELECT i,'w','Site','Blog','Blank','en','UTC',1 FROM seq",
  );
  await assert.rejects(g.api.apply(), /Large index/);
  assert.equal(g.writes(), 0);
});
test("missing checkpoint ledger or unrelated pending migrations fail planning", (t) => {
  const { root, report, plan } = setup(t);
  const additions = [{ name: plan.name, sql: expansion(spec) }];
  assert.throws(() => migrationPlan(root, [], report));
  assert.throws(() =>
    migrationPlan(root, additions, { ...report, ledger: false }),
  );
  assert.throws(() =>
    migrationPlan(root, additions, {
      ...report,
      applied: ["old.sql", plan.name],
    }),
  );
});

const fill = {
  op: "add",
  table: "sites",
  column: { name: "flow_tier", type: "INTEGER" },
  backfill: 1,
};
test("backfills only new compatible nullable columns and skips tables with revision triggers", () => {
  for (const operation of [
    { ...fill, table: "pages" },
    { ...fill, table: "users" },
    { ...fill, backfill: "bad" },
    { ...fill, column: { ...fill.column, default: 0 } },
    { ...fill, column: { ...fill.column, type: "TEXT" }, backfill: "a';" },
  ])
    assert.throws(() => expansion([operation]));
});
test("backfill resumes after lost acknowledgement, preserves concurrent values and has bounded batches", async (t) => {
  const f = setup(t, [fill]);
  const insert = f.db.prepare(f.oldWrite);
  for (let i = 0; i < 600; i++) insert.run("old" + i);
  f.flags.stopAfterFill = true;
  await assert.rejects(f.api.apply(), /lost fill/);
  assert.equal(await f.api.inspect(), "backfilling");
  const count = (value) =>
    f.db
      .prepare("SELECT count(*) AS n FROM sites WHERE flow_tier IS ?")
      .get(value).n;
  assert.equal(count(1), 250);
  f.db.exec("UPDATE sites SET flow_tier=9 WHERE id='old599'");
  f.flags.stopAfterFill = false;
  await Promise.all([f.api.apply(), f.api.apply()]);
  assert.equal(count(9), 1);
  assert.equal(count(1), 600);
  assert.equal(count(null), 0);
  assert.equal(f.writes(), 1);
  assert.equal(await f.api.inspect(), "applied");
});
test("a pending fill stops on changed installation or denied authorization", async (t) => {
  const f = setup(t, [fill]);
  f.flags.lost = true;
  await assert.rejects(f.api.apply(), /response lost/);
  f.flags.denied = true;
  await assert.rejects(f.api.apply(), /permissions/);
  f.flags.denied = false;
  f.db.exec("UPDATE installations SET origin='https://moved.example.org'");
  await assert.rejects(f.api.apply(), /installation/);
  assert.equal(
    f.db.prepare("SELECT flow_tier FROM sites").get().flow_tier,
    null,
  );
});

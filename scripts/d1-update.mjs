// Operator-only adapter. No caller-provided SQL is sent to D1.
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { parseExpansion, fillStatement } from "./expansion.mjs";
import { history } from "./rehearsal.mjs";

function requireState(ok, message) {
  if (!ok) throw Error(message);
}
const schemaQuery =
  "SELECT type,name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name!='d1_migrations' ORDER BY type,name";
const ledgerQuery = "SELECT name FROM d1_migrations ORDER BY id";
const originQuery = "SELECT origin FROM installations WHERE singleton=1";
const shape = (rows) => rows.map((r) => [r.type, r.name, r.sql]);
function snapshot(db, entries) {
  return {
    schema: shape(db.prepare(schemaQuery).all()),
    ledger: entries.map(([name]) => name),
  };
}
export function migrationPlan(root, additions, report) {
  requireState(
    !report.requiresMaintenance,
    "The rehearsal exceeded 10,000 row writes. Use a separately reviewed maintenance plan.",
  );
  if (!additions.length) {
    requireState(
      !report.applied.length,
      "Pending migrations require an operator upgrade.",
    );
    return null;
  }
  const entries = history(root),
    { name, sql } = additions[0];
  requireState(
    additions.length === 1 &&
      report.ledger &&
      report.to === entries.length &&
      isDeepStrictEqual(entries.at(-1), [name, sql]) &&
      (report.applied.length === 0 ||
        isDeepStrictEqual(report.applied, [name])),
    "Only a signed final expansion with a verified migration ledger can run.",
  );
  const steps = parseExpansion(name, sql, entries.length);
  const db = new DatabaseSync(":memory:");
  try {
    for (const [, prior] of entries.slice(0, -1)) db.exec(prior);
    const before = snapshot(db, entries.slice(0, -1));
    const existing = new Set(
      before.schema
        .filter(([type]) => type === "table")
        .map(([, name]) => name),
    );
    const bounded = new Set(),
      fills = [];
    for (const step of steps) {
      if (step.op === "index" && existing.has(step.table))
        bounded.add(step.table);
      db.exec(step.sql);
      const fill = fillStatement(step);
      if (fill) {
        if (existing.has(fill.table)) bounded.add(fill.table);
        db.exec(fill.sql);
        fills.push(fill);
      }
    }
    const after = snapshot(db, entries);
    return {
      name,
      before,
      after,
      bounded: [...bounded],
      fills,
      steps: steps.map((x) => x.sql),
      pending: report.applied.length === 1,
    };
  } finally {
    db.close();
  }
}
export function d1Updater(target, token, plan, log, send = fetch) {
  requireState(
    /^[a-f0-9]{32}$/.test(target.account) &&
      z.uuid().safeParse(target.database).success &&
      typeof token === "string" &&
      /^[!-~]{1,1024}$/.test(token),
    "Missing dedicated D1 authorization.",
  );
  const url =
    "https://api.cloudflare.com/client/v4/accounts/" +
    target.account +
    "/d1/database/" +
    target.database +
    "/query";
  async function batch(statements, write = false) {
    const response = await send(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ batch: statements }),
    });
    requireState(
      response.ok,
      "D1 request failed. Inspect permissions and ledger before retry.",
    );
    const data = z
      .object({
        success: z.literal(true),
        result: z
          .array(
            z.object({
              success: z.literal(true),
              results: z.array(z.record(z.string(), z.unknown())).optional(),
            }),
          )
          .length(statements.length),
      })
      .parse(await response.json());
    requireState(
      write || data.result.every((r) => r.results !== undefined),
      "Incomplete D1 inspection.",
    );
    return data.result.map((r) => r.results ?? []);
  }
  async function inspect() {
    const [schema, ledger, identity, violations, ...large] = await batch([
      { sql: schemaQuery },
      { sql: ledgerQuery },
      { sql: originQuery },
      { sql: "PRAGMA foreign_key_check" },
      ...plan.bounded.map((table) => ({
        sql: "SELECT 1 FROM [" + table + "] LIMIT 1 OFFSET 10000",
      })),
    ]);
    requireState(
      identity.length === 1 &&
        identity[0].origin === target.admin &&
        !violations.length,
      "Wrong installation or foreign key errors.",
    );
    const state = { schema: shape(schema), ledger: ledger.map((r) => r.name) };
    if (isDeepStrictEqual(state, plan.after)) {
      if (plan.fills.length) {
        requireState(
          large.every((rows) => !rows.length),
          "Large backfill requires an operator upgrade.",
        );
        const work = await batch(plan.fills.map((f) => ({ sql: f.check })));
        if (work.some((rows) => rows.length)) return "backfilling";
      }
      return "applied";
    }
    requireState(
      plan.pending && isDeepStrictEqual(state, plan.before),
      "Unexpected D1 schema or ledger.",
    );
    requireState(
      large.every((rows) => !rows.length),
      "Large index build or backfill requires an operator upgrade.",
    );
    return "pending";
  }
  async function apply() {
    const state = await inspect();
    if (state === "pending") {
      // A stale writer fails the INTEGER PRIMARY KEY check inside the same
      // batch as the DDL. The unique ledger name also excludes duplicate work.
      const guard = [
        "(SELECT count(*) FROM d1_migrations)=CAST(? AS INTEGER)",
        "(SELECT origin FROM installations WHERE singleton=1)=?",
        ...plan.bounded.map(
          (table) =>
            "NOT EXISTS(SELECT 1 FROM [" + table + "] LIMIT 1 OFFSET 10000)",
        ),
      ].join(" AND ");
      log("migration-start", { name: plan.name });
      await batch(
        [
          {
            sql:
              "INSERT INTO d1_migrations(id,name) VALUES(CASE WHEN " +
              guard +
              " THEN NULL ELSE 'stale' END,?)",
            params: [
              String(plan.before.ledger.length),
              target.admin,
              plan.name,
            ],
          },
          ...plan.steps.map((sql) => ({ sql })),
        ],
        true,
      );
    }
    if (plan.fills.length && (await inspect()) === "backfilling") {
      for (const fill of plan.fills) {
        // A completed row is its own checkpoint. Concurrent edits that chose
        // a value win, including when a committed batch lost its response.
        const guard = [
          "(SELECT origin FROM installations WHERE singleton=1)=?",
          "(SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1)=?",
          "(SELECT count(*) FROM d1_migrations)=CAST(? AS INTEGER)",
          "NOT EXISTS(SELECT 1 FROM [" + fill.table + "] LIMIT 1 OFFSET 10000)",
        ].join(" AND ");
        for (let round = 1; round <= 40; round++) {
          const [changed, remaining] = await batch([
            {
              sql: fill.batch + " AND " + guard + " RETURNING 1 AS filled",
              params: [
                target.admin,
                plan.name,
                String(plan.after.ledger.length),
              ],
            },
            { sql: fill.check },
          ]);
          requireState(
            changed.length <= 250 && changed.every((r) => r.filled === 1),
            "Unexpected backfill receipt.",
          );
          log("migration-backfill", {
            name: plan.name,
            table: fill.table,
            column: fill.column,
            round,
            rows: changed.length,
          });
          if (!remaining.length) break;
          requireState(
            changed.length > 0 && round < 40,
            "Backfill stopped. Verify the installation, ledger and row count before retry.",
          );
        }
      }
    }
    requireState(
      (await inspect()) === "applied",
      "D1 expansion not confirmed.",
    );
    log("migration-verified", { name: plan.name });
  }
  return { inspect, apply };
}

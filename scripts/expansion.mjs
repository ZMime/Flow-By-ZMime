// Only statements generated from this bounded description can accompany a
// signed update. General SQL migrations stay on the operator upgrade path.
import { z } from "zod";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const name = z.string().regex(/^[a-z][a-z0-9_]{0,47}$/);
const feature = z.string().regex(/^flow_[a-z][a-z0-9_]{0,42}$/);
const column = z.discriminatedUnion("type", [
  z.strictObject({
    name: feature,
    type: z.literal("INTEGER"),
    default: z.int().optional(),
  }),
  z.strictObject({
    name: feature,
    type: z.literal("TEXT"),
    default: z
      .string()
      .regex(/^[A-Za-z0-9 _.-]{0,96}$/)
      .optional(),
  }),
]);
const operations = z
  .array(
    z.discriminatedUnion("op", [
      z.strictObject({
        op: z.literal("create"),
        table: feature,
        columns: z.array(column).min(1).max(16),
      }),
      // Existing releases write these tables with named column lists.
      z.strictObject({
        op: z.literal("add"),
        table: z.union([z.enum(["pages", "sites"]), feature]),
        column,
      }),
      z.strictObject({
        op: z.literal("index"),
        name: feature,
        table: name,
        columns: z.array(name).min(1).max(4),
      }),
    ]),
  )
  .min(1)
  .max(8);
function definition(field) {
  const value = field.default;
  return (
    "[" +
    field.name +
    "] " +
    field.type +
    (value === undefined
      ? ""
      : " NOT NULL DEFAULT " +
        (typeof value === "number" ? value : "'" + value + "'"))
  );
}
function render(item) {
  switch (item.op) {
    case "create":
      return (
        "CREATE TABLE [" +
        item.table +
        "] ([id] TEXT PRIMARY KEY NOT NULL, " +
        item.columns.map(definition).join(", ") +
        ")"
      );
    case "add":
      return (
        "ALTER TABLE [" + item.table + "] ADD COLUMN " + definition(item.column)
      );
    case "index":
      if (
        item.table === "d1_migrations" ||
        item.table.startsWith("sqlite_") ||
        new Set(item.columns).size !== item.columns.length
      )
        throw Error("Invalid expansion index.");
      return (
        "CREATE INDEX [" +
        item.name +
        "] ON [" +
        item.table +
        "] (" +
        item.columns.map((c) => "[" + c + "]").join(", ") +
        ")"
      );
  }
}
const header = "-- flow-expand-v1 ";
export function expansion(input) {
  const items = operations.parse(input);
  return (
    header +
    JSON.stringify(items) +
    "\n" +
    items.map((x) => render(x) + ";\n").join("")
  );
}
export function parseExpansion(file, sql, number) {
  if (
    number > 9999 ||
    file !== String(number).padStart(4, "0") + "_expand.sql" ||
    !sql.startsWith(header) ||
    sql.length > 24000
  )
    throw Error("Schema or binding changes require an operator upgrade");
  const items = operations.parse(
    JSON.parse(sql.slice(header.length, sql.indexOf("\n"))),
  );
  if (expansion(items) !== sql)
    throw Error("Expansion SQL differs from its description.");
  return items.map((item) => ({ sql: render(item), ...item }));
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.length !== 3)
    throw Error("Provide one expansion JSON file.");
  process.stdout.write(
    expansion(JSON.parse(readFileSync(process.argv[2], "utf8"))),
  );
}

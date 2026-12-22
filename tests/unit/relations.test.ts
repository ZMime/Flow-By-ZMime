import { it, expect } from "vitest";
import {
  fields,
  parseItem,
  checkTargets,
  links,
  listFilter,
} from "../../apps/worker/records";
const collection = crypto.randomUUID(),
  id = crypto.randomUUID();
const target = { collection, field: 0 };
const field = { label: "Author", required: false, type: "reference", target };
it("limits display to declared scalar columns of one collection", () => {
  const shape = fields.parse([field]);
  const valid = fields.parse([{ label: "Name", required: true, type: "text" }]);
  expect(() =>
    checkTargets(shape, new Map([[collection, valid]])),
  ).not.toThrow();
  expect(() => checkTargets(shape, new Map([[collection, shape]]))).toThrow();
  expect(() => checkTargets(shape, new Map())).toThrow();
  expect(() => fields.parse([{ ...field, type: "text" }])).toThrow();
  expect(() => fields.parse([{ ...field, target: undefined }])).toThrow();
  expect(links(shape, parseItem(shape, [id]))).toEqual([{ ...target, id }]);
  expect(links(shape, parseItem(shape, [null]))).toEqual([]);
});
it("rejects duplicate, invalid and excessive record selections", () => {
  const shape = fields.parse([{ ...field, type: "references" }]);
  for (const v of [
    [id, id],
    [],
    ["abc"],
    Array.from({ length: 21 }, () => crypto.randomUUID()),
  ])
    expect(() => parseItem(shape, [JSON.stringify(v)])).toThrow();
  expect(links(shape, parseItem(shape, [JSON.stringify([id])]))).toEqual([
    { ...target, id },
  ]);
});
it("bounds collection searches and rejects unknown orderings", () => {
  for (const f of [
    { search: "x".repeat(101) },
    { column: 20 },
    { column: -1 },
    { order: "random" },
  ])
    expect(listFilter.safeParse(f).success).toBe(false);
});
it("validates typed defaults and keeps hidden data out of stored rows", () => {
  const flag = {
    type: "boolean",
    label: "Visible",
    initial: true,
    required: true,
  };
  const price = {
    type: "number",
    label: "Price",
    initial: 0,
    whenChecked: 0,
    required: true,
  };
  const schema = fields.parse([flag, price]);
  expect(parseItem(schema, [null, null])).toEqual([true, 0]);
  expect(parseItem(schema, [false, null])).toEqual([false, null]);
  expect(() => parseItem(schema, [false, 8])).toThrow();
  expect(() => fields.parse([flag, { ...price, initial: "free" }])).toThrow();
  expect(() => fields.parse([price, flag])).toThrow();
  expect(() => fields.parse([{ ...flag, whenChecked: 0 }])).toThrow();
});
it("accepts typed CMS media and rejects repeated images, fonts and raw HTML", () => {
  const schema = fields.parse(
    ["rich", "image", "images", "file"].map((type) => ({
      type,
      label: type,
      required: true,
    })),
  );
  const png = "a".repeat(64);
  const row = [
    JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Example" }] },
      ],
    }),
    png,
    JSON.stringify([png]),
    png + ".pdf",
  ];
  expect(parseItem(schema, row)).toEqual(row);
  for (const [i, v] of [
    "<em>raw</em>",
    "https://test.example",
    JSON.stringify([png, png]),
    png + ".woff2",
  ].entries()) {
    const bad = row.slice();
    bad[i] = v;
    expect(() => parseItem(schema, bad)).toThrow();
  }
});

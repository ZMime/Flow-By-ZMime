import { it, expect } from "vitest";
import { element, starter, draft } from "../../packages/engine";
import { compareRevisions } from "../../packages/engine/revisions";
import { change, history } from "../../apps/designer/store";
it("compares setting and layer changes by stable ID without treating insertions as moves", () => {
  const page = starter({
    name: "Studio",
    kind: "Business",
    locale: "en",
    timezone: "UTC",
    template: "Blank",
  });
  const a = element("section"),
    b = element("h1", "A", {}, a.id),
    c = element("p", "B", {}, a.id);
  page.document.blocks = [a, b, c];
  const next = structuredClone(page);
  next.document.blocks.splice(1, 0, element("p", "First", {}, a.id));
  next.document.description = "Changed";
  next.document.blocks[2].mobile = { fontSize: 18 };
  const diff = compareRevisions(page, next);
  expect(diff.settings).toEqual(["description"]);
  expect(diff.layers.map((l) => l.changes)).toEqual([["mobile"], ["added"]]);
  next.document.blocks = [a, c, b];
  expect(
    compareRevisions(page, next).layers.every((x) =>
      x.changes.includes("sibling order"),
    ),
  ).toBe(true);
  next.document.blocks = [a, { ...c, parent: null }];
  expect(compareRevisions(page, next).layers.map((l) => l.changes)).toEqual([
    ["removed"],
    ["changed parent"],
  ]);
});
it("rejects invalid multi-layer transactions without partially changing history", () => {
  const page = starter({
    name: "Shop",
    kind: "Business",
    locale: "en",
    timezone: "UTC",
    template: "Blank",
  });
  const state = history({
    ...page,
    version: 1,
    archived: 0,
    updated: 1,
    id: crypto.randomUUID(),
  }).getState();
  const original = structuredClone(state);
  expect(() =>
    change(state, (d) => {
      d.title = "Another";
      const x = element("section");
      d.document.blocks.push(x, x);
    }),
  ).toThrow();
  expect(state).toEqual(original);
  expect(
    draft.safeParse({ ...page, document: { ...page.document, schema: 99 } })
      .success,
  ).toBe(false);
});

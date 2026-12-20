import { it, expect } from "vitest";
import { doc, element, starter, draft } from "../../packages/engine";
it("validates templates, rejecting unsafe CSS and cyclic nodes", () => {
  const page = starter({
    name: "Bird",
    locale: "en",
    kind: "Business",
    template: "Studio",
    timezone: "UTC",
  });
  expect(draft.parse(page)).toEqual(page);
  const b = element("div");
  b.parent = b.id;
  expect(doc.safeParse({ ...page.document, blocks: [b] }).success).toBe(false);
  expect(
    doc.safeParse({
      ...page.document,
      blocks: [{ ...b, parent: null, style: { color: "url(bad)" } }],
    }).success,
  ).toBe(false);
});

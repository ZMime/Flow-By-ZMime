import { templates } from "../../packages/core";
import { it, expect } from "vitest";
import { doc, element, starter, draft } from "../../packages/engine";
it.each(templates)("creates a valid editable %s document", (template) => {
  const input = {
    name: "Bird",
    locale: "en",
    kind: "Business" as const,
    template,
    timezone: "UTC",
  };
  const page = starter(input);
  expect(draft.parse(page)).toEqual(page);
  expect(page.document.blocks.filter((b) => b.tag === "h1")).toHaveLength(1);
  expect(starter(input).document.blocks[0].id).not.toBe(
    page.document.blocks[0].id,
  );
});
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

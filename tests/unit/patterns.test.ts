import { it, expect } from "vitest";
import { pattern, patterns } from "../../packages/engine/patterns";
import { starter, draft } from "../../packages/engine";
import { render } from "../../packages/engine/render";
import { instantiate } from "../../packages/engine/design";
it.each(patterns)("keeps the %s pattern editable and script free", (name) => {
  const d = starter({
    name: "Example",
    locale: "en",
    timezone: "UTC",
    kind: "Blog",
    template: "Blank",
  });
  const first = pattern(name);
  const second = instantiate(first, null);
  d.document.blocks = [...first, ...second];
  expect(draft.safeParse(d).success).toBe(true);
  expect(new Set(d.document.blocks.map((b) => b.id)).size).toBe(
    first.length * 2,
  );
  const source = render(d, "en", "/", "/", []);
  expect(source).not.toContain("<script");
  expect(source).not.toContain("undefined");
  const canvas = render(d, "en", "/", "/", [], first[0].id);
  for (const b of first)
    if (b.tag !== "img") expect(canvas).toContain('id="b' + b.id + '"');
});
it("escapes section names and dialog text", () => {
  const d = starter({
    name: "Example",
    locale: "en",
    timezone: "UTC",
    kind: "Blog",
    template: "Blank",
  });
  d.document.blocks = pattern("Dialog");
  d.document.blocks[0].label = '"><script>';
  d.document.blocks[0].text = "</button><script>";
  const html = render(d, "en", "/", "/", []);
  expect(html).not.toContain("<script");
  expect(html).toContain("&lt;script&gt;");
});

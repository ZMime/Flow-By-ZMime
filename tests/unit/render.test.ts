import { it, expect } from "vitest";
import { starter, element } from "../../packages/engine";
import { render } from "../../packages/engine/render";
import { move } from "../../apps/designer/store";
it("escapes user content and contains no admin runtime", () => {
  const page = starter({
    name: "</title><script>alert(1)</script>",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
    kind: "Business",
  });
  const html = render(page, "en", "https://example.org/", "/media/", []);
  expect(html).not.toContain("<script");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("react");
});
it("moves a parent with its children", () => {
  const page = starter({
    name: "Example",
    template: "Studio",
    locale: "en",
    timezone: "UTC",
    kind: "Business",
  });
  const second = element("section");
  page.document.blocks.push(second);
  move(page, page.document.blocks[0].id, second.id);
  expect(page.document.blocks[0]).toEqual(second);
  expect(page.document.blocks[2].parent).toEqual(page.document.blocks[1].id);
});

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
it("renders responsive alternatives with intrinsic dimensions and a fallback", () => {
  const page = starter({
    name: "Field",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
    kind: "Business",
  });
  const image = "a".repeat(64),
    smallImage = "b".repeat(64);
  page.document.blocks.push({ ...element("img", "Garden"), image, smallImage });
  const html = render(
    page,
    "en",
    "https://example.org/",
    "/media/",
    [image, smallImage].map((id, i) => ({
      id,
      width: i ? 320 : 640,
      height: i ? 160 : 320,
      name: "garden",
      bytes: 100,
    })),
  );
  expect(html).toContain(
    'srcset="/media/' + smallImage + " 320w, /media/" + image + ' 640w"',
  );
  expect(html).toContain(
    'src="/media/' + image + '" alt="Garden" width="640" height="320"',
  );
});

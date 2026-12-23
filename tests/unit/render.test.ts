import { it, expect } from "vitest";
import { starter, element } from "../../packages/engine";
import { render, staticEmbed } from "../../packages/engine/render";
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

it("renders descending page breakpoints, bounded type and landscape overrides", () => {
  const page = starter({
    name: "Type",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
    kind: "Business",
  });
  const block = page.document.blocks[0];
  block.style = { fontSize: 48, fluidMin: 18 };
  block.tablet = { padding: 20 };
  block.landscape = { padding: 14 };
  block.mobile = { display: "none" };
  page.document.breakpoints = { tablet: 1024, landscape: 720, mobile: 430 };
  const html = () => render(page, "en", "/", "/", []);
  expect(html()).toContain("font-size:clamp(18px,calc(");
  expect(html()).not.toContain("fluid-min");
  expect(html()).toMatch(
    /@media\(max-width:1024px\).*padding:20px.*@media\(max-width:720px\).*padding:14px.*@media\(max-width:430px\).*display:none/,
  );
  page.document.breakpoints.landscape = 420;
  expect(html).toThrow();
});

it("compiles bounded static HTML fragments without attributes or executable tags", () => {
  expect(
    staticEmbed("<blockquote>Tea & coffee<br><cite>Menu</cite></blockquote>"),
  ).toBe("<blockquote>Tea &amp; coffee<br><cite>Menu</cite></blockquote>");
  for (const bad of [
    "<iframe>",
    "<script>text</script>",
    '<div id="a">text</div>',
    "<div></p>",
    "<p>",
    "<br>".repeat(401),
    "<div>".repeat(13) + "</div>".repeat(13),
  ])
    expect(staticEmbed(bad)).toBeNull();
});

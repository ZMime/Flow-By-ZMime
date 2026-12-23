import { expect, it } from "vitest";
import { inspectOutput } from "../../packages/engine/performance";
import { element, starter, accessibilityIssues } from "../../packages/engine";
import { render } from "../../packages/engine/render";

it("counts UTF-8 output separately from metadata and external requests", () => {
  const r = inspectOutput(
    '<style>a{}</style><p style="color:red">é</p><script type="application/ld+json">{"name":"Orchid"}</script><script>é</script><script defer src="a"></script><script src="https://example.net/b"></script><link rel="stylesheet" href="c"><img width="20" height="20"><video></video>',
    "https://example.org/",
  );
  expect(r).toMatchObject({
    css: 12,
    javascript: 2,
    blocking: 2,
    externalScripts: 2,
    thirdPartyScripts: 1,
    elements: 9,
    unstable: 1,
  });
  expect(
    inspectOutput(
      "<span></span>".repeat(801),
      "https://example.org/",
    ).issues.join(" "),
  ).toContain("800");
});
it("combines identical selectors at each breakpoint and gives only the cover high priority", () => {
  const page = starter({
    name: "Photos",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
    kind: "Blog",
  });
  const a = element("p", "First", { padding: 16 }),
    b = element("p", "Second", { padding: 16 });
  a.mobile.padding = 5;
  b.mobile.padding = 5;
  const image = "a".repeat(64);
  page.kind = "post";
  page.document.article = {
    ...page.document.article,
    featured: image,
    featuredAlt: "Cover",
  };
  page.document.blocks.push(a, b, { ...element("img", "Second image"), image });
  const html = render(page, "en", "/", "/", [
    { id: image, width: 20, height: 20, name: "Flower", bytes: 100 },
  ]);
  expect(html.match(/fetchpriority="high"/g)).toHaveLength(1);
  expect(html).toContain('loading="lazy"');
  expect(html.split("#b" + a.id + ",#b" + b.id + "{")).toHaveLength(3);
  page.document.blocks.push(element("h3", ""), element("a", ""));
  expect(accessibilityIssues(page)).toHaveLength(3);
});

import { it, expect } from "vitest";
import { starter } from "../../packages/engine";
import {
  contrast,
  redirects,
  feed,
  siteIssues,
  contrastIssues,
} from "../../packages/engine/seo";
import { render } from "../../packages/engine/render";
import { initial } from "../../packages/engine/design";
const home = () =>
  starter({
    name: "Fern",
    template: "Studio",
    kind: "Blog",
    locale: "en",
    timezone: "UTC",
  });
it("only allows old paths with one live destination and no chain", () => {
  const a = home(),
    b = { ...home(), slug: "new" };
  b.document.redirects = [{ from: "old", status: 301 }];
  expect(redirects([a, b])).toEqual([{ from: "old", to: "new", status: 301 }]);
  a.document.redirects = [{ from: "new", status: 302 }];
  expect(() => redirects([a, b])).toThrow();
  expect(siteIssues([a, b]).join(" ")).toContain("Duplicate title");
});
it("escapes feed and JSON-LD markup, and omits excluded posts", () => {
  const p = {
    ...home(),
    slug: "post",
    id: crypto.randomUUID(),
    updated: 1,
    archived: 0,
    version: 1,
    kind: "post" as const,
  };
  p.document.article = {
    author: "</script><script>alert(1)</script>",
    category: "A & B",
    excerpt: "<em>News</em>",
  };
  const html = render(
    { title: p.title, slug: p.slug, kind: p.kind, document: p.document },
    "en",
    "https://example.org/",
    "/",
    [],
  );
  expect(html).not.toContain("<script>alert");
  expect(
    JSON.parse(html.split('application/ld+json">')[1].split("</script>")[0])
      .author.name,
  ).toEqual(p.document.article.author);
  expect(feed("Fern", "/", [p])).toContain("A &amp; B");
  p.document.noindex = true;
  expect(feed("Fern", "/", [p])).not.toContain("<item>");
});
it("finds low contrast in inherited and mobile styles", () => {
  expect(contrast("#ffffff", "#000000")).toBe(21);
  const p = home();
  expect(contrastIssues(p, initial.data)).toEqual([]);
  p.document.blocks[0].mobile.color = "#ece7ff";
  expect(contrastIssues(p, initial.data).length).toBeGreaterThan(0);
});

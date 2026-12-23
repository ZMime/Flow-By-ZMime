import { it, expect } from "vitest";
import {
  blogIndex,
  archiveHTML,
  archiveCount,
  archivePattern,
} from "../../packages/engine/blog";
import { starter, element } from "../../packages/engine";
import {
  contrast,
  redirects,
  feed,
  siteIssues,
  searchAudit,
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
  expect(() => redirects([a, b])).toThrow("Redirect chain");
  a.slug = "old";
  expect(() => redirects([a, b])).toThrow("Redirect loop");
  b.document.redirects = [{ from: "new", status: 301 }];
  expect(() => redirects([a, b])).toThrow("Multiple redirects");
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

it("groups only indexed posts, links related posts and renders a cover with accessible contents", () => {
  const post = (slug: string) => ({
    ...home(),
    slug,
    title: slug,
    id: crypto.randomUUID(),
    kind: "post" as const,
    updated: 1,
    archived: 0,
    version: 1,
  });
  const a = post("first"),
    b = post("next"),
    hidden = post("private");
  hidden.document.noindex = true;
  const id = "b".repeat(64);
  a.document.article = {
    tags: ["Art", "art"],
    author: "Alice",
    category: "Design",
    contents: true,
    featured: id,
    featuredAlt: "Cover",
  };
  b.document.article = { tags: ["ART"] };
  const heading = element("h2", "Details");
  a.document.blocks.push(heading);
  const index = blogIndex([a, b, hidden]);
  const archive = archiveHTML(index, "/", "en", "Demo", (s) => s);
  expect(archive).not.toContain("private");
  expect(index.groups.size).toBe(3);
  const series = blogIndex([
    ...Array.from({ length: 17 }, (_, i) =>
      post("part-" + String(i + 1).padStart(2, "0")),
    ),
    hidden,
  ]);
  expect(archiveCount(series)).toBe(3);
  const second = archiveHTML(series, "/", "en", "Demo", (s) => s, 2);
  expect(second).toContain('rel="canonical" href="/_archive/2"');
  expect(second).toContain('aria-current="page">2');
  expect(second).toContain('href="/_archive/3"');
  expect(second).toContain("part-09");
  expect(second).not.toContain("part-08");
  expect(second).not.toContain("part-17");
  expect(archivePattern.test("_archive/2")).toBe(true);
  expect(archivePattern.test("_archive/01")).toBe(false);
  const { slug, title, kind, document } = a;
  const html = render(
    { slug, title, kind, document },
    "en",
    "/",
    "/images/",
    [{ id, name: "cover", width: 20, height: 20, bytes: 32 }],
    undefined,
    undefined,
    undefined,
    [],
    index,
  );
  expect(html).toContain('href="#b' + heading.id + '"');
  expect(html).toContain('property="og:image" content="/images/' + id);
  expect(html).toContain("Related posts");
  expect(html).toContain('href="/next"');
  expect(html).not.toContain("private");
});
it("escapes separate search and social titles and links only configured ancestors", () => {
  const p = home();
  p.slug = "team/design";
  p.title = "Design </script>";
  p.document.search = {
    title: "Search & find",
    socialTitle: "People <design>",
    socialDescription: 'Hello "you"',
    breadcrumbs: true,
    schema: "Service",
  };
  const html = render(p, "en", "https://example.org/", "", [], undefined, {
    library: initial.data,
    records: {},
    directory: [
      { slug: "team", title: "The team" },
      { slug: "", title: "Home" },
      { slug: "teamwork", title: "Other" },
    ],
  });
  expect(html).toContain("<title>Search &amp; find</title>");
  expect(html).toContain('property="og:title" content="People &lt;design&gt;"');
  expect(html).toContain(
    'name="twitter:description" content="Hello &quot;you&quot;"',
  );
  expect(html).not.toContain("Design </script>");
  const entries = Array.from(
    html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g),
    (m) => JSON.parse(m[1]),
  );
  expect(entries[0]["@type"]).toBe("Service");
  expect(
    entries[1].itemListElement.map((x: { name: string }) => x.name),
  ).toEqual(["Home", "The team", p.title]);
});

it("uses disclosure paragraphs for FAQ markup and displays event facts", () => {
  const p = home();
  const question = element("details", "Where?");
  p.document.blocks.push(
    question,
    element("p", "At <the hall>", {}, question.id),
  );
  p.document.search = { schema: "FAQPage" };
  const compile = () => render(p, "en", "https://example.org/", "", []);
  const json = compile().match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  )![1];
  expect(JSON.parse(json).mainEntity[0].acceptedAnswer.text).toBe(
    "At <the hall>",
  );
  expect(json).not.toContain("<the hall>");
  p.document.search = {
    schema: "Event",
    date: "2028-02-29",
    venue: "Hall & Garden",
  };
  expect(compile()).toContain('datetime="2028-02-29"');
  expect(compile()).toContain("Hall &amp; Garden");
});
it("rejects missing, chained, private and cyclic canonical destinations", () => {
  const root = home(),
    alias = { ...home(), slug: "copy" },
    other = { ...home(), slug: "other" };
  const issues = () =>
    siteIssues([root, alias, other]).filter((x) => x.includes("canonical"));
  alias.document.search = { canonical: "" };
  expect(issues()).toEqual([]);
  root.document.noindex = true;
  expect(issues()).toHaveLength(1);
  root.document.noindex = false;
  alias.document.search.canonical = "missing";
  expect(issues()).toHaveLength(1);
  alias.document.search.canonical = "other";
  other.document.search = { canonical: "" };
  expect(issues()).toHaveLength(1);
  other.document.search.canonical = "copy";
  expect(issues()).toHaveLength(2);
});

it("reports draft sitemap exclusions, conflicting redirects, broken links and orphan suggestions", () => {
  const pages = ["", "garden", "garden/hours", "private"].map((slug) => ({
    ...home(),
    slug,
    id: crypto.randomUUID(),
    archived: 0,
    version: 1,
    updated: 1,
  }));
  pages[3].document.noindex = true;
  pages[1].document.redirects = [{ from: "garden/hours", status: 301 }];
  pages[0].document.blocks.push({ ...element("a", "Broken"), href: "missing" });
  pages[2].document.search = { schema: "Event" };
  const result = searchAudit(pages);
  expect(result.site.join(" ")).toContain("different redirect source");
  expect(result.sitemap).toEqual(["", "garden", "garden/hours"]);
  expect(result.broken).toEqual([{ from: "", to: "missing", missing: true }]);
  expect(result.pages[2].suggestions).toEqual(["garden", ""]);
  expect(result.pages[2].issues.join(" ")).toContain("Event markup");
});
it("flags repeated substantive body text across indexable pages without counting global layout", () => {
  const text = "This is a long paragraph of published information. ".repeat(5);
  const pages = [
    "",
    "copy",
    "hidden",
    "other",
    "canonical",
    "short",
    "shorter",
  ].map((slug) => ({
    ...home(),
    slug,
    id: crypto.randomUUID(),
    archived: 0,
    updated: 1,
    version: 1,
  }));
  const layout = new Map<string, string[]>();
  for (const p of pages) {
    const heading = element("h2", text + p.slug);
    layout.set(p.id, [heading.id]);
    p.document.blocks = [
      heading,
      element("p", p.slug.startsWith("short") ? "Hello" : text),
    ];
  }
  pages[1].document.blocks[1] = {
    ...element("rich"),
    rich: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: text.toUpperCase().replaceAll(" ", "  ") },
          ],
        },
      ],
    },
  };
  pages[2].document.noindex = true;
  pages[3].document.language = "fr";
  pages[4].document.search = { canonical: "", schema: "WebPage" };
  expect(
    searchAudit(pages, layout)
      .pages.filter((p) => p.issues.some((i) => i.includes("Duplicate body")))
      .map((p) => p.slug),
  ).toEqual(["copy"]);
});

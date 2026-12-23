import { stylesFor, type Library } from "./design";
import {
  audit,
  faqEntries,
  devices,
  type Draft,
  type Page,
  type Style,
} from "./index";
import { escape } from "./render";
export type Redirect = { from: string; to: string; status: 301 | 302 };
export function redirects(pages: Draft[]) {
  const reserved = new Set(pages.map((p) => p.slug));
  const destinations = new Map<string, string>();
  for (const page of pages)
    for (const { from } of page.document.redirects ?? []) {
      if (destinations.has(from))
        throw new Error(
          "Multiple redirects start at /" +
            from +
            ". Choose a different redirect source.",
        );
      destinations.set(from, page.slug);
    }
  for (const [from, to] of destinations) {
    if (!destinations.has(to)) continue;
    const visited = new Set([from]);
    let current = to;
    while (destinations.has(current) && !visited.has(current)) {
      visited.add(current);
      current = destinations.get(current)!;
    }
    throw new Error(
      (visited.has(current) ? "Redirect loop" : "Redirect chain") +
        " starting at /" +
        from +
        " through /" +
        to +
        ". Point each old path directly at a live page and choose a different redirect source.",
    );
  }
  const routes: Redirect[] = [];
  for (const page of pages) {
    for (const item of page.document.redirects ?? []) {
      if (reserved.has(item.from))
        throw new Error(
          "The old path /" +
            item.from +
            " is already in use. Choose a different redirect source.",
        );
      routes.push({ ...item, to: page.slug });
    }
  }
  return routes;
}
function luminance(hex: string) {
  const components = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return (
    0.2126 * components[0] + 0.7152 * components[1] + 0.0722 * components[2]
  );
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function contrastIssues(page: Draft, lib: Library) {
  const issues = new Set<string>();
  for (const dark of lib.tokens.some((t) => t.darkColor)
    ? [false, true]
    : [false]) {
    const styles = new Map<string, Style>();
    for (const mode of devices) {
      const inherited = new Map<string, Style>();
      for (const b of page.document.blocks) {
        const own = { ...styles.get(b.id), ...stylesFor(b, mode, lib, dark) };
        styles.set(b.id, own);
        const parent = b.parent ? inherited.get(b.parent) : undefined;
        const computed = {
          color: "#22212c",
          backgroundColor: "#ffffff",
          fontSize: 18,
          ...parent,
          ...own,
        };
        inherited.set(b.id, computed);
        if (
          computed.display === "none" ||
          b.tag === "img" ||
          (!b.text && b.tag !== "rich" && b.tag !== "collection")
        )
          continue;
        const ratio = contrast(computed.color, computed.backgroundColor);
        const size = Math.min(
          computed.fontSize,
          computed.fluidMin ?? computed.fontSize,
        );
        const large =
          size >= 24 || (size >= 18.667 && Number(computed.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5))
          issues.add(
            (dark ? "Check dark theme contrast for " : "Check contrast for ") +
              (b.text.slice(0, 24) || b.tag) +
              " (" +
              ratio.toFixed(2) +
              " to 1).",
          );
      }
    }
  }
  return [...issues];
}
export function primaryPage(p: Draft) {
  return (p.document.search?.canonical ?? p.slug) === p.slug;
}
export function canonicalIssues(pages: Draft[]) {
  return pages.flatMap((p) => {
    if (primaryPage(p)) return [];
    const target = pages.find((t) => t.slug === p.document.search?.canonical);
    if (
      !target ||
      target.document.noindex ||
      target.document.notFound ||
      !primaryPage(target)
    )
      return [
        "/" +
          p.slug +
          " · Choose a public, indexable canonical page with no canonical override.",
      ];
    return [];
  });
}
export function siteIssues(pages: Draft[]) {
  const issues: string[] = canonicalIssues(pages),
    linked = new Set<string>();
  for (const p of pages)
    for (const b of p.document.blocks)
      if (b.tag === "a" && !b.download && b.href !== p.slug)
        linked.add(b.href ?? "");
  const titles = new Set<string>(),
    descriptions = new Set<string>();
  for (const p of pages) {
    const title = (p.document.search?.title ?? p.title).toLowerCase(),
      desc = p.document.description.trim().toLowerCase();
    if (titles.has(title)) issues.push("/" + p.slug + " · Duplicate title.");
    if (desc && descriptions.has(desc))
      issues.push("/" + p.slug + " · Duplicate search description.");
    titles.add(title);
    descriptions.add(desc);
    if (p.slug && !linked.has(p.slug))
      issues.push("/" + p.slug + " · No incoming page links.");
    if (p.document.noindex)
      issues.push("/" + p.slug + " · Excluded from sitemap and feed.");
  }
  return issues;
}
function matchingBodies(pages: Page[], layout: Map<string, string[]>) {
  const first = new Map<string, string>(),
    duplicates = new Map<string, string>();
  for (const p of pages) {
    if (p.document.noindex || p.document.notFound || !primaryPage(p)) continue;
    const ignore = new Set(layout.get(p.id));
    const parts: string[] = [];
    let dynamic = false;
    for (const b of p.document.blocks) {
      if (b.parent && ignore.has(b.parent)) ignore.add(b.id);
      if (ignore.has(b.id)) continue;
      if (b.tag === "collection") {
        dynamic = true;
        break;
      }
      if (b.tag === "rich")
        for (const para of b.rich?.content ?? [])
          parts.push(para.content?.map((t) => t.text).join("") ?? "");
      else if (
        ["p", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "li"].includes(
          b.tag,
        )
      )
        parts.push(b.text);
    }
    const body = parts
      .join(" ")
      .normalize("NFC")
      .toLowerCase()
      .replace(/\s+/gu, " ")
      .trim();
    if (dynamic || body.length < 160) continue;
    const key = (p.document.language ?? "") + "|" + body;
    const slug = first.get(key);
    if (slug !== undefined) duplicates.set(p.id, slug);
    else first.set(key, p.slug);
  }
  return duplicates;
}
export function searchAudit(
  pages: Page[],
  layout = new Map<string, string[]>(),
) {
  const matches = matchingBodies(pages, layout);
  const paths = new Set(pages.map((p) => p.slug));
  const links = pages.flatMap((p) =>
    p.document.blocks
      .filter((b) => b.tag === "a" && !b.download)
      .map((b) => ({
        from: p.slug,
        to: b.href ?? "",
        missing: !paths.has(b.href ?? ""),
      })),
  );
  const site = siteIssues(pages);
  if (!paths.has("")) site.push("Add a homepage before publishing.");
  try {
    redirects(pages);
  } catch (error) {
    site.push((error as Error).message);
  }
  const results = pages.map((p) => {
    const { search, noindex, notFound } = p.document;
    const issues = audit(p);
    if (matches.has(p.id))
      issues.push(
        "Duplicate body text also appears on /" +
          matches.get(p.id) +
          ". Review the copy or choose a canonical page.",
      );
    const indexed = !noindex && !notFound && primaryPage(p);
    if (!primaryPage(p))
      issues.push(
        "Canonical points to /" +
          search?.canonical +
          ". Excluded from the sitemap.",
      );
    if (
      p.kind === "page" &&
      search?.schema === "Event" &&
      (!search.date || !search.venue)
    )
      issues.push("Event markup needs a date and a venue.");
    if (
      p.kind === "page" &&
      search?.schema === "FAQPage" &&
      !faqEntries(p.document.blocks).length
    )
      issues.push("FAQ markup needs questions and paragraph answers.");
    if (p.document.article?.featured && !p.document.article.featuredAlt?.trim())
      issues.push("Describe the featured image.");
    const incoming = new Set(
      links
        .filter((l) => l.to === p.slug && l.from !== p.slug)
        .map((l) => l.from),
    );
    const suggestions: string[] = [];
    if (p.slug && indexed && !incoming.size) {
      const parent = p.slug.split("/").slice(0, -1).join("/");
      const candidates = pages.filter(
        (x) =>
          x !== p &&
          !x.document.noindex &&
          !x.document.notFound &&
          primaryPage(x),
      );
      for (const x of [parent, "", ...candidates.map((x) => x.slug)]) {
        if (candidates.some((c) => c.slug === x) && !suggestions.includes(x))
          suggestions.push(x);
        if (suggestions.length === 3) break;
      }
    }
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      indexed,
      incoming: incoming.size,
      suggestions,
      issues,
    };
  });
  const sitemap = results.filter((p) => p.indexed).map((p) => p.slug);
  if (!sitemap.length) site.push("The sitemap has no indexable pages.");
  return {
    site,
    links,
    broken: links.filter((l) => l.missing),
    pages: results,
    sitemap,
  };
}
export function feed(name: string, base: string, pages: Page[]) {
  const posts = pages
    .filter((p) => p.kind === "post" && !p.document.noindex && primaryPage(p))
    .sort((a, b) => b.updated - a.updated);
  return (
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>' +
    escape(name) +
    "</title><link>" +
    escape(base) +
    "</link><description>Latest articles from " +
    escape(name) +
    "</description>" +
    posts
      .map((p) => {
        const meta = p.document.article;
        const url = escape(base + p.slug);
        const categories = [meta?.category, ...(meta?.tags ?? [])]
          .filter(Boolean)
          .map((t) => "<category>" + escape(t!) + "</category>")
          .join("");
        return (
          "<item><title>" +
          escape(p.title) +
          "</title><link>" +
          url +
          '</link><guid isPermaLink="false">' +
          p.id +
          "</guid><description>" +
          escape(meta?.excerpt || p.document.description || p.title) +
          "</description>" +
          categories +
          "</item>"
        );
      })
      .join("") +
    "</channel></rss>"
  );
}

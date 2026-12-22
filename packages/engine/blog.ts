import type { Draft, Page } from "./index";
type Group = "author" | "category" | "tag";
type Entry = { label: string; kind: Group; posts: Page[] };
const labels = { author: "Authors", category: "Categories", tag: "Tags" };
const kinds = Object.keys(labels) as Group[];
const key = (v: string) => v.trim().normalize().toLowerCase();
function terms(d: Draft, kind: Group) {
  const a = d.document.article;
  return (kind === "tag" ? (a?.tags ?? []) : [a?.[kind] ?? ""])
    .map((t) => t.trim())
    .filter(Boolean);
}
export function blogIndex(pages: Page[]) {
  const posts = pages
    .filter((p) => p.kind === "post" && !p.document.noindex && !p.archived)
    .sort((a, b) => b.updated - a.updated || a.slug.localeCompare(b.slug));
  const groups = new Map<string, Entry>();
  for (const p of posts)
    for (const kind of kinds)
      for (const label of terms(p, kind)) {
        const id =
          kind +
          "-" +
          Array.from(key(label), (ch) => ch.codePointAt(0)!.toString(36)).join(
            "-",
          );
        const entry = groups.get(id) ?? { kind, label, posts: [] as Page[] };
        if (!entry.posts.includes(p)) entry.posts.push(p);
        groups.set(id, entry);
      }
  return { posts, groups };
}
export type Blog = ReturnType<typeof blogIndex>;
export function blogNavigation(
  page: Draft,
  index: Blog,
  base: string,
  escape: (s: string) => string,
) {
  if (page.document.noindex) return "";
  const relevant = [...index.groups].filter(([, g]) =>
    g.posts.some((p) => p.slug === page.slug),
  );
  const links = relevant.map(
    ([id, g]) =>
      '<a href="' +
      escape(base + "_archive#" + id) +
      '">' +
      (g.kind === "tag" ? "#" : "") +
      escape(g.label) +
      "</a>",
  );
  const related = index.posts
    .filter(
      (p) =>
        p.slug !== page.slug &&
        relevant.some(([, g]) => g.kind !== "author" && g.posts.includes(p)),
    )
    .slice(0, 3);
  return (
    '<footer><nav aria-label="Post archives">' +
    [
      '<a href="' + escape(base + "_archive") + '">All posts</a>',
      ...links,
    ].join(" · ") +
    "</nav>" +
    (related.length
      ? "<h2>Related posts</h2><ul>" +
        related
          .map(
            (p) =>
              '<li><a href="' +
              escape(base + p.slug) +
              '">' +
              escape(p.title) +
              "</a></li>",
          )
          .join("") +
        "</ul>"
      : "") +
    "</footer>"
  );
}
const pageSize = 8;
export const archivePattern = /^_archive(?:\/(?:[2-9]|[1-9][0-9]))?$/;
export function archivePath(n: number) {
  return n === 1 ? "_archive" : "_archive/" + n;
}
export const archiveCount = (index: Blog) =>
  Math.ceil(index.posts.length / pageSize);
export function archiveHTML(
  index: Blog,
  base: string,
  locale: string,
  name: string,
  escape: (s: string) => string,
  page = 1,
) {
  const count = archiveCount(index);
  const address = (n: number) => escape(base + archivePath(n));
  const navigation =
    count < 2
      ? ""
      : '<nav aria-label="Archive pages">' +
        Array.from({ length: count }, (_, i) => {
          const n = i + 1;
          return n === page
            ? '<strong aria-current="page">' + n + "</strong>"
            : '<a href="' +
                address(n) +
                '" aria-label="Page ' +
                n +
                '">' +
                n +
                "</a>";
        }).join(" · ") +
        "</nav>";
  const list = (posts: Page[]) =>
    "<ul>" +
    posts
      .map(
        (p) =>
          '<li><a href="' +
          escape(base + p.slug) +
          '">' +
          escape(p.title) +
          "</a></li>",
      )
      .join("") +
    "</ul>";
  return (
    '<!doctype html><html dir="auto" lang="' +
    escape(locale) +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Archive · ' +
    escape(name) +
    (page > 1 ? " · Page " + page : "") +
    '</title><link rel="canonical" href="' +
    address(page) +
    '"><style>body{margin:3rem auto;max-width:52rem;padding:0 1.25rem;font:18px/1.6 system-ui;color:#232234;overflow-wrap:anywhere}a{color:#492cb3}section:target{background:#faf6df}section{padding:.5rem}h3{margin:0}</style></head><body><main><a href="' +
    escape(base) +
    '">' +
    escape(name) +
    "</a><h1>All posts</h1>" +
    list(index.posts.slice((page - 1) * pageSize, page * pageSize)) +
    navigation +
    (page === 1
      ? kinds
          .map((k) => {
            const sections = [...index.groups]
              .filter(([, g]) => g.kind === k)
              .map(
                ([id, g]) =>
                  '<section id="' +
                  id +
                  '"><h3>' +
                  escape(g.label) +
                  "</h3>" +
                  list(g.posts) +
                  "</section>",
              )
              .join("");
            return sections ? "<h2>" + labels[k] + "</h2>" + sections : "";
          })
          .join("")
      : "") +
    "</main></body></html>"
  );
}

import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseFragment, serialize, type DefaultTreeAdapterMap } from "parse5";
import { parse as parseCSS, walk, tokenize, tokenTypes as t } from "css-tree";
import { minify } from "terser";
import { z } from "zod";

const snippet = z.string().max(64000).default("");
export const project = z.strictObject({
  schema: z.literal(1),
  entries: z
    .array(
      z.strictObject({
        path: z.string().min(1).max(512),
        head: snippet,
        body: snippet,
        css: snippet,
        javascript: snippet,
      }),
    )
    .max(256),
});
export type Entry = z.infer<typeof project>["entries"][number];
export type Field = Exclude<keyof Entry, "path">;
const limit = 256000;
export function readProject(raw: string, paths: string[]) {
  if (strToU8(raw).length > limit)
    throw Error("Keep the settings file under 256 KB.");
  const data = project.parse(JSON.parse(raw));
  const seen = new Set<string>();
  for (const entry of data.entries) {
    if (seen.has(entry.path)) throw Error("Duplicate scope in settings.");
    if (entry.path !== "*" && !paths.includes(entry.path))
      throw Error("Unavailable page in settings: " + entry.path);
    seen.add(entry.path);
  }
  return data.entries;
}
function readZip(zip: Uint8Array) {
  let bytes = 0;
  const files = unzipSync(zip, {
    filter: (file) => {
      bytes += file.originalSize;
      if (bytes > 32000000 || /(^\/|\\|(^|\/)\.\.?($|\/))/.test(file.name))
        throw Error("Unsupported release archive.");
      return true;
    },
  });
  const paths = Object.keys(files)
    .filter(
      (path) =>
        /(^|\/)index\.html$/.test(path) &&
        strFromU8(files[path]).includes("</head><body>"),
    )
    .sort();
  if (!paths.length) throw Error("No customizable pages in this release.");
  return { files, paths };
}
export const pagePaths = (zip: Uint8Array) => readZip(zip).paths;
const empty = new Set([
  "area",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);
function markup(
  source: string,
  head: boolean,
  warn: (message: string) => void,
) {
  if (!source.trim()) return "";
  if (/<\/?(?:html|head|body)\b|<!doctype/i.test(source))
    throw Error("Use a fragment without document wrappers.");
  const fragment = parseFragment(source, {
    sourceCodeLocationInfo: true,
    onParseError: (e) => {
      throw Error("Line " + e.startLine + " · " + e.code);
    },
  });
  function check(node: DefaultTreeAdapterMap["childNode"], depth: number) {
    if (depth > 50) throw Error("Simplify nested markup.");
    if (!("tagName" in node)) {
      if (head && "value" in node && node.value.trim())
        throw Error("Use only meta and link tags in the head.");
      return;
    }
    const tag = node.tagName;
    const has = (name: string) => node.attrs.some((a) => a.name === name);
    if (tag === "img" && !has("alt"))
      warn("Include alt text for images, or an empty alt for decoration.");
    if (tag === "h1" || tag === "main")
      warn("Check for duplicate first-level headings or main landmarks.");
    if (tag === "iframe" && !has("title"))
      warn("Give each embedded frame a descriptive title.");
    if (has("autoplay")) warn("Review autoplay and provide playback controls.");
    if (
      node.attrs.some(
        (a) =>
          ["src", "href", "action"].includes(a.name) &&
          /^(?:https?:)?\/\//i.test(a.value),
      )
    )
      warn("Review external URLs and any data shared with third parties.");

    if (
      head
        ? !["link", "meta"].includes(tag)
        : [
            "base",
            "link",
            "meta",
            "title",
            "script",
            "style",
            "template",
            "noscript",
          ].includes(tag)
    )
      throw Error(
        "Unsupported tag <" +
          tag +
          ">. Use the separate CSS and JavaScript editors.",
      );
    if (
      node.attrs.some(
        (a) =>
          a.name.startsWith("on") ||
          a.name === "http-equiv" ||
          a.name === "srcdoc",
      )
    )
      throw Error("Remove inline handlers, srcdoc and HTTP overrides.");
    if (
      !empty.has(tag) &&
      node.sourceCodeLocation &&
      !node.sourceCodeLocation.endTag
    )
      throw Error("Missing closing tag for " + tag + ".");
    for (const child of node.childNodes) check(child, depth + 1);
  }
  for (const child of fragment.childNodes) check(child, 0);
  const html = serialize(fragment);
  if (!html.trim()) throw Error("Empty or invalid HTML fragment.");
  return html;
}
function stylesheet(css: string) {
  if (!css.trim()) return "";
  const stack: number[] = [];
  tokenize(css, (type, start, end) => {
    if (
      type === t.BadUrl ||
      type === t.BadString ||
      (type === t.Comment && !css.slice(start, end).endsWith("*/")) ||
      (type === t.String && (end - start < 2 || css[start] !== css[end - 1]))
    )
      throw Error("Unterminated CSS token.");
    if (type === t.LeftCurlyBracket) stack.push(t.RightCurlyBracket);
    if (type === t.Function || type === t.LeftParenthesis)
      stack.push(t.RightParenthesis);
    if (type === t.LeftSquareBracket) stack.push(t.RightSquareBracket);
    if (
      [t.RightCurlyBracket, t.RightParenthesis, t.RightSquareBracket].includes(
        type,
      ) &&
      type !== stack.pop()
    )
      throw Error("Unexpected closing bracket.");
  });
  if (stack.length) throw Error("Close every CSS bracket or brace.");
  const tree = parseCSS(css, {
    positions: true,
    onParseError: (err) => {
      throw err;
    },
  });
  walk(tree, (node) => {
    if (
      node.type === "Declaration" &&
      node.value.type === "Value" &&
      node.value.children.isEmpty
    )
      throw Error("Missing CSS value.");
    if (node.type === "Raw" && !node.value.trim())
      throw Error("Missing CSS value.");
    if (node.type === "Rule" && !node.block)
      throw Error("Missing declaration block.");
  });
  return css;
}
async function digest(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function customize(zip: Uint8Array, raw: string) {
  const { files, paths } = readZip(zip);
  const entries = readProject(raw, paths);
  const warnings = new Set<string>();
  const changes = new Map<
    string,
    { head: string; body: string; css: string; js: string }
  >();
  let assets = 0,
    jsBytes = 0;
  for (const entry of entries) {
    let field: Field = "head";
    try {
      const warn = (message: string) =>
        warnings.add(
          (entry.path === "*" ? "Site" : entry.path) + " · " + message,
        );
      const head = markup(entry.head, true, warn);
      field = "body";
      const body = markup(entry.body, false, warn);
      field = "css";
      const css = stylesheet(entry.css);
      field = "javascript";
      const js = entry.javascript.trim()
        ? ((
            await minify(entry.javascript, {
              module: false,
              compress: false,
              mangle: false,
              format: { comments: "some" },
            })
          ).code ?? "")
        : "";
      async function asset(source: string, extension: string) {
        if (!source) return "";
        const bytes = strToU8(source),
          name = "_custom/" + (await digest(bytes)) + "." + extension;
        if (!files[name]) {
          files[name] = bytes;
          assets += bytes.length;
          if (extension === "js") jsBytes += bytes.length;
        }
        return name;
      }
      if (strToU8(js).length > 10000)
        warn("This script alone exceeds the 10 KB initial JavaScript target.");
      changes.set(entry.path, {
        head,
        body,
        css: await asset(css, "css"),
        js: await asset(js, "js"),
      });
    } catch (err) {
      throw Error(
        (entry.path === "*" ? "Site" : entry.path) +
          " · " +
          field +
          " · " +
          (err instanceof Error ? err.message : "Invalid source."),
      );
    }
  }
  let changed = 0,
    added = 0;
  for (const path of paths) {
    const prefix = "../".repeat(path.split("/").length - 1);
    let head = "",
      body = "";
    for (const scope of ["*", path]) {
      const entry = changes.get(scope);
      if (!entry) continue;
      head +=
        entry.head +
        (entry.css
          ? '<link rel="stylesheet" href="' + prefix + entry.css + '">'
          : "") +
        (entry.js
          ? '<script defer src="' + prefix + entry.js + '"></script>'
          : "");
      body += entry.body;
    }
    if (!head && !body) continue;
    const original = strFromU8(files[path]);
    if (!original.endsWith("</body></html>"))
      throw Error("Unrecognized page format: " + path);
    const updated = original
      .replace("</head><body>", () => head + "</head><body>")
      .replace(/<\/body><\/html>$/, () => body + "</body></html>");
    const bytes = strToU8(updated);
    added += bytes.length - files[path].length;
    files[path] = bytes;
    if (added + assets > 16000000)
      throw Error("Keep total additions under 16 MB. Reduce repeated markup.");
    changed++;
  }
  if (!changed) throw Error("Enter some custom code first.");
  return {
    warnings: [...warnings],
    zip: zipSync(files, { level: 0 }),
    changed,
    added: added + assets,
    jsBytes,
  };
}

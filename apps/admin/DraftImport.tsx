import { useState } from "react";
import { element, type Doc } from "../../packages/engine";

type Source = {
  title: string;
  slug: string;
  html: string;
  article?: Doc["article"];
};
export type Imported = Omit<Source, "html"> & {
  blocks: Doc["blocks"];
  images: string[];
};

function wordpress(text: string, post: boolean): Source[] {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))
    throw Error(
      "Remove XML document types, entities and stylesheets before importing.",
    );
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror"))
    throw Error("Choose a valid WordPress XML export.");
  const result: Source[] = [];
  for (const item of xml.querySelectorAll("rss > channel > item")) {
    const fields = Array.from(item.children);
    const read = (key: string) =>
      fields.find((f) => f.nodeName === key)?.textContent?.trim() || "";
    if (
      read("wp:post_type") !== (post ? "post" : "page") ||
      ["trash", "auto-draft"].includes(read("wp:status")) ||
      read("wp:post_password")
    )
      continue;
    const terms = (domain: string) =>
      fields
        .filter(
          (f) =>
            f.nodeName === "category" && f.getAttribute("domain") === domain,
        )
        .map((f) => f.textContent?.trim() || "")
        .filter(Boolean);
    result.push({
      title: read("title"),
      slug: read("wp:post_name"),
      html: read("content:encoded"),
      article: post
        ? {
            author: read("dc:creator"),
            category: terms("category")[0],
            tags: terms("post_tag"),
          }
        : undefined,
    });
  }
  if (!result.length)
    throw Error(
      "No unprotected " +
        (post ? "posts" : "pages") +
        " found. Check the selected content type.",
    );
  return result;
}

function convert(source: Source): Imported {
  // Only extract text from inert template contents. Never mount source nodes.
  const template = document.createElement("template");
  template.innerHTML = source.html;
  const root = template.content;
  root
    .querySelectorAll(
      "script,style,iframe,object,embed,svg,math,form,noscript,template,nav,footer,[hidden]",
    )
    .forEach((n) => n.remove());
  const title =
    source.title ||
    root.querySelector("title")?.textContent?.trim() ||
    root.querySelector("h1")?.textContent?.trim() ||
    "";
  root.querySelectorAll("title").forEach((n) => n.remove());
  const images = Array.from(
    root.querySelectorAll("img"),
    (img) => img.getAttribute("src") || img.alt || "Unnamed image",
  );
  const blocks: Doc["blocks"] = [];
  const content = root.querySelector("main") || root;
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  let owner: Element | null = null,
    line = "";
  function flush() {
    const text = line.replace(/\s+/g, " ").trim();
    line = "";
    if (
      !text ||
      (!blocks.length && owner?.localName === "h1" && text === title)
    )
      return;
    const tag = owner?.localName;
    blocks.push(
      element(
        tag === "h3" ? "h3" : tag === "h1" || tag === "h2" ? "h2" : "p",
        text,
      ),
    );
  }
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent =
      n.parentElement?.closest(
        "p,h1,h2,h3,h4,h5,h6,li,blockquote,div,section,article,pre,tr",
      ) || null;
    if (parent !== owner) {
      flush();
      owner = parent;
    }
    line += n.textContent + " ";
  }
  flush();
  if (!blocks.length) throw Error("No readable body text in this entry.");
  if (blocks.length > 148 || blocks.some((b) => b.text.length > 20000))
    throw Error(
      "Split this entry into fewer than 149 paragraphs of up to 20,000 characters each.",
    );
  const slug = (source.slug || title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return {
    title: title.slice(0, 80),
    slug,
    blocks,
    images,
    article: source.article,
  };
}

export function DraftImport({
  post,
  change,
}: {
  post: boolean;
  change: (entry?: Imported | null) => void;
}) {
  const [entries, set] = useState<Source[]>([]);
  const [error, warn] = useState("");
  const [busy, loading] = useState(false);
  const [preview, show] = useState<Imported>();
  function select(source?: Source) {
    show(undefined);
    change(null);
    warn("");
    if (!source) return;
    try {
      const item = convert(source);
      show(item);
      change(item);
    } catch (e) {
      warn((e as Error).message);
    }
  }
  return (
    <fieldset>
      <legend>Optional text import</legend>
      <label>
        HTML or WordPress XML
        <input
          type="file"
          accept=".html,.htm,.xml"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            set([]);
            select();
            if (!file) {
              change();
              return;
            }
            loading(true);
            try {
              if (file.size > 4000000) throw Error("Choose a file up to 4 MB.");
              const text = await file.text();
              if (/\.xml$/i.test(file.name)) set(wordpress(text, post));
              else select({ title: "", slug: "", html: text });
            } catch (e) {
              warn((e as Error).message);
            } finally {
              loading(false);
            }
          }}
        />
      </label>
      {entries.length > 0 && (
        <label>
          WordPress entry
          <select
            required
            defaultValue=""
            onChange={(e) =>
              select(
                e.target.value ? entries[Number(e.target.value)] : undefined,
              )
            }
          >
            <option value="">Choose a draft to import</option>
            {entries.map((entry, i) => (
              <option key={i} value={i}>
                {entry.title || entry.slug || "Untitled"}
              </option>
            ))}
          </select>
        </label>
      )}
      {(error || entries.length > 0 || preview) && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.closest("fieldset")!.querySelector("input")!.value =
              "";
            select();
            set([]);
            change();
          }}
        >
          Clear import
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <>
          <p>
            {preview.blocks.length} text blocks. Styling, links and embedded
            media are omitted.
          </p>
          {preview.article && (
            <p>
              {[
                preview.article.author,
                preview.article.category,
                ...(preview.article.tags || []),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
          <details>
            <summary>Review text and image references</summary>
            {preview.blocks.map((b) => (
              <p key={b.id}>{b.text}</p>
            ))}
            {preview.images.length > 0 && (
              <p>Upload separately through Media</p>
            )}
            {preview.images.map((src, i) => (
              <p key={i}>{src}</p>
            ))}
          </details>
        </>
      )}
    </fieldset>
  );
}

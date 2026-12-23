import { suggestPath, readPath } from "../../packages/engine/paths";
import { RemoteImages } from "./RemoteImages";
import { useState } from "react";
import { uploadImage } from "./imageTools";
import { element, doc, type Doc } from "../../packages/engine";

type Source = {
  title: string;
  slug: string;
  html: string;
  description?: string;
  oldPath?: string;
  cover?: string;
  article?: Doc["article"];
};
export type Imported = Omit<Source, "html"> & {
  blocks: Doc["blocks"];
  images: Map<string, string>;
  files?: File[];
  remote?: Map<string, File>;
  redirect?: boolean;
};

function basename(src: string) {
  try {
    return decodeURIComponent(src.split(/[?#]/)[0].split("/").pop() || "");
  } catch {
    return "";
  }
}
function match(src: string, files: File[]) {
  const name = basename(src);
  const matches = files.filter((f) => f.name === name);
  if (matches.length === 1) return matches[0];
  const original = name.replace(/-\d+x\d+(?=\.[^.]+$)/, "");
  const alternatives = files.filter((f) => f.name === original);
  return alternatives.length === 1 ? alternatives[0] : undefined;
}
export async function materialize(
  base: string,
  title: string,
  slug: string,
  item?: Imported | null,
) {
  const uploaded = new Map<File, string>();
  const blocks = [element("h1", title)];
  const files = item?.files || [];
  async function resolve(src: string) {
    const file = item?.remote?.get(src) ?? match(src, files);
    if (!file) return;
    if (!uploaded.has(file))
      uploaded.set(file, (await uploadImage(base, file, file.name)).id);
    return uploaded.get(file);
  }
  for (const block of item?.blocks || []) {
    if (block.tag !== "img") blocks.push(block);
    else {
      const image = await resolve(item!.images.get(block.id)!);
      if (image) blocks.push({ ...block, image });
    }
  }
  blocks.push(element("rich"));
  const featured = item?.cover ? await resolve(item.cover) : undefined;
  const article = featured ? { ...item?.article, featured } : item?.article;
  return {
    blocks,
    article,
    description: item?.description || "",
    redirects:
      item?.redirect && item.oldPath && item.oldPath !== slug
        ? [{ from: item.oldPath, status: 301 }]
        : undefined,
  };
}
function wordpress(text: string, post: boolean): Source[] {
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))
    throw Error(
      "Remove XML document types, entities and stylesheets before importing.",
    );
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (xml.querySelector("parsererror"))
    throw Error("Choose a valid WordPress XML export.");
  const attachments = new Map<string, string>();
  for (const entry of xml.querySelectorAll("rss > channel > item")) {
    const id = entry.getElementsByTagName("wp:post_id")[0]?.textContent;
    const src = entry.getElementsByTagName("wp:attachment_url")[0]?.textContent;
    if (id && src) attachments.set(id, src.trim());
  }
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
    const meta = new Map(
      fields
        .filter((f) => f.nodeName === "wp:postmeta")
        .map((f) => [
          f.getElementsByTagName("wp:meta_key")[0]?.textContent,
          f.getElementsByTagName("wp:meta_value")[0]?.textContent,
        ]),
    );
    let oldPath = "";
    try {
      const link = new URL(read("link"));
      if (!link.search)
        oldPath = readPath(link.pathname.replace(/^\/|\/$/g, "")) ?? "";
    } catch {}
    result.push({
      oldPath: doc.shape.redirects.safeParse([{ from: oldPath, status: 301 }])
        .success
        ? oldPath
        : undefined,
      cover: post
        ? attachments.get(meta.get("_thumbnail_id") || "")
        : undefined,
      description: (
        meta.get("_yoast_wpseo_metadesc") ||
        meta.get("rank_math_description") ||
        ""
      ).slice(0, 320),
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
  const images = new Map<string, string>();
  const description =
    source.description ||
    root
      .querySelector('meta[name="description" i]')
      ?.getAttribute("content")
      ?.slice(0, 320);
  const blocks: Doc["blocks"] = [];
  const content = root.querySelector("main") || root;
  const walker = document.createTreeWalker(
    content,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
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
    if (n.nodeType === Node.ELEMENT_NODE) {
      if (n instanceof HTMLImageElement || n.nodeName === "IMG") {
        const img = n as HTMLImageElement;
        const src = img.getAttribute("src") || img.getAttribute("data-src");
        if (src && !src.startsWith("data:")) {
          flush();
          const block = element("img", img.alt.slice(0, 300));
          images.set(block.id, src);
          blocks.push(block);
        }
      } else if (n.nodeName === "BR") flush();
      continue;
    }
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
  if (!blocks.some((b) => b.tag !== "img"))
    throw Error("No readable body text in this entry.");
  if (blocks.length > 148 || blocks.some((b) => b.text.length > 20000))
    throw Error(
      "Split this entry into fewer than 149 paragraphs of up to 20,000 characters each.",
    );
  const slug = suggestPath(source.slug || title);
  return {
    title: title.slice(0, 80),
    slug,
    blocks,
    images,
    description,
    oldPath: source.oldPath,
    cover: source.cover,
    article: source.article,
  };
}

export function DraftImport({
  post,
  download,
  change,
}: {
  post: boolean;
  download: (busy: boolean) => void;
  change: (entry?: Imported | null) => void;
}) {
  const [entries, set] = useState<Source[]>([]);
  const [error, warn] = useState("");
  const [busy, loading] = useState(false);
  const [preview, show] = useState<Imported>();
  function update(patch: Partial<Imported>) {
    const next = { ...preview!, ...patch };
    show(next);
    change(next);
    warn("");
  }
  const sources = preview
    ? [...preview.images.values(), ...(preview.cover ? [preview.cover] : [])]
    : [];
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
      <legend>Optional content import</legend>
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
            disabled={busy}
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
          disabled={busy}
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
            {preview.blocks.length - preview.images.size} text blocks. Styling,
            links and embeds are omitted.
          </p>
          {preview.description && (
            <p>SEO description · {preview.description}</p>
          )}
          {preview.oldPath && (
            <label>
              <input
                type="checkbox"
                disabled={busy}
                checked={!!preview.redirect}
                onChange={(e) => update({ redirect: e.target.checked })}
              />
              Redirect /{preview.oldPath} to this draft on publication
            </label>
          )}
          {sources.length > 0 && (
            <>
              {entries.length > 0 && !preview.files?.length && (
                <RemoteImages
                  sources={sources}
                  files={preview.remote ?? new Map()}
                  lock={(value) => {
                    loading(value);
                    download(value);
                  }}
                  add={(src, file) =>
                    update({ remote: new Map(preview.remote).set(src, file) })
                  }
                />
              )}
              <label>
                Match local images
                <input
                  type="file"
                  disabled={busy}
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (
                      files.length > 12 ||
                      files.some((f) => f.size > 10000000)
                    ) {
                      update({ files: [], remote: undefined });
                      warn("Choose up to 12 images of 10 MB each.");
                      change(null);
                      e.target.value = "";
                      return;
                    }
                    update({ files, remote: undefined });
                  }}
                />
              </label>
              <p>
                Only matched files upload when you create the draft. Unmatched
                images are skipped. Uploaded files remain in Media if draft
                creation fails.
              </p>
              {sources.map((src, i) => (
                <p key={i}>
                  {i === preview.images.size ? "Featured image · " : ""}
                  {basename(src)} →{" "}
                  {preview.remote?.get(src)?.name ||
                    match(src, preview.files || [])?.name ||
                    "Unmatched"}
                </p>
              ))}
            </>
          )}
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
            {sources.map((src, i) => (
              <p key={i}>{src}</p>
            ))}
          </details>
        </>
      )}
    </fieldset>
  );
}

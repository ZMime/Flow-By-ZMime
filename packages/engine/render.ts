import { widgetCSS, widgetHTML } from "./widgets";
import { states } from "./advanced";
import { blogNavigation, type Blog } from "./blog";
import { motionCSS } from "./motion";
import { resolveDocument, stylesFor, initial, type Context } from "./design";
import {
  defaultBreakpoints,
  iconPaths,
  faqEntries,
  devices,
  draft,
  type Asset,
  type Block,
  type Draft,
  type Style,
} from "./index";
export const escape = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
function rules(style: Style) {
  const {
    properties,
    fluidMin,
    fontSize,
    shadow,
    rotation,
    scalePercent,
    blur,
    gradient,
    states: _,
    compactAt,
    transitionMs,
    ...fixed
  } = style;
  const boxShadow =
    shadow === undefined
      ? undefined
      : shadow === 0
        ? "none"
        : "0 " + shadow + "px " + shadow * 3 + "px rgb(0 0 0 / 18%)";
  let size = fontSize ? fontSize + "px" : undefined;
  if (fontSize && fluidMin && fluidMin < fontSize) {
    const slope = (fontSize - fluidMin) / 840;
    size =
      "clamp(" +
      fluidMin +
      "px,calc(" +
      Number((fluidMin - 360 * slope).toFixed(5)) +
      "px + " +
      Number((100 * slope).toFixed(5)) +
      "vw)," +
      fontSize +
      "px)";
  }
  return Object.entries({
    ...properties,
    ...fixed,
    ...(gradient ? { backgroundImage: gradient } : {}),
    ...(rotation !== undefined ? { rotate: rotation + "deg" } : {}),
    ...(scalePercent !== undefined
      ? { scale: scalePercent / 100 + " " + scalePercent / 100 }
      : {}),
    ...(blur !== undefined ? { filter: "blur(" + blur + "px)" } : {}),
    ...(size ? { fontSize: size } : {}),
    ...(boxShadow ? { boxShadow } : {}),
  })
    .map(
      ([key, v]) =>
        key.replace(/[A-Z]/g, (a) => "-" + a.toLowerCase()) +
        ":" +
        v +
        (typeof v === "number" &&
        !["zIndex", "opacity", "lineHeight"].includes(key)
          ? "px"
          : ""),
    )
    .join(";");
}
function styled(id: string, style: Style) {
  const target = "#b" + id;
  const declarations = rules(style);
  let css = declarations ? target + "{" + declarations + "}" : "";
  if (style.transitionMs !== undefined)
    css +=
      "@media(prefers-reduced-motion:no-preference){" +
      target +
      "{transition-property:color,background-color,border-color,opacity,rotate,scale;transition-duration:" +
      style.transitionMs +
      "ms}}";
  if (style.compactAt)
    css +=
      "@container(max-width:" +
      style.compactAt +
      "px){" +
      target +
      "{grid-template-columns:1fr;flex-direction:column}}";
  if (style.states)
    for (const state of states) {
      const paint = style.states[state];
      if (!paint) continue;
      const pseudo = state === "before" || state === "after";
      const selector =
        state === "disabled"
          ? target + ":disabled," + target + " :disabled"
          : target + (pseudo ? "::" : ":") + state;
      css +=
        selector +
        "{" +
        (pseudo
          ? 'content:"";display:block;height:.2em;background-color:currentColor;'
          : "") +
        rules(paint) +
        "}";
    }
  return css;
}
// Group only plain ID rules within the same breakpoint. Stateful and container
// rules keep their original order because they can also match descendants.
function breakpointCSS(items: { id: string; style: Style }[]) {
  const groups = new Map<string, string[]>();
  const other: string[] = [];
  for (const { id, style } of items) {
    if (style.states || style.transitionMs !== undefined || style.compactAt) {
      other.push(styled(id, style));
      continue;
    }
    const body = rules(style);
    if (!body) continue;
    const ids = groups.get(body) ?? [];
    ids.push("#b" + id);
    groups.set(body, ids);
  }
  return (
    Array.from(groups, ([body, ids]) => ids.join(",") + "{" + body + "}").join(
      "",
    ) + other.join("")
  );
}
function richHTML(doc: Block["rich"]) {
  return doc?.content
    .map(
      (p) =>
        "<p>" +
        (p.content ?? [])
          .map((part) =>
            (part.marks ?? []).reduce((out, m) => {
              const t = {
                bold: "strong",
                italic: "em",
                strike: "s",
                code: "code",
                underline: "u",
              }[m.type];
              return "<" + t + ">" + out + "</" + t + ">";
            }, escape(part.text)),
          )
          .join("") +
        "</p>",
    )
    .join("");
}
export const embedTags = [
  "div",
  "p",
  "blockquote",
  "cite",
  "pre",
  "code",
  "strong",
  "em",
  "small",
  "mark",
  "kbd",
  "samp",
  "sup",
  "sub",
  "span",
  "br",
  "hr",
];
// Rebuild only known literal tokens. Never pass attributes or raw text to the browser.
export function staticEmbed(source: string) {
  const stack: string[] = [];
  const [first, ...parts] = source.split("<");
  if (parts.length > 400 || !source.trim()) return null;
  let result = escape(first);
  for (const part of parts) {
    const end = part.indexOf(">");
    if (end < 1) return null;
    const closing = part.startsWith("/");
    const tag = part.slice(closing ? 1 : 0, end);
    if (!embedTags.includes(tag)) return null;
    if (closing) {
      if (stack.pop() !== tag) return null;
    } else if (tag !== "br" && tag !== "hr" && stack.push(tag) > 12)
      return null;
    result +=
      "<" + (closing ? "/" : "") + tag + ">" + escape(part.slice(end + 1));
  }
  return stack.length ? null : result;
}
export function privacyNotice(url?: string, text = "", attrs = "") {
  return (
    "<aside" +
    attrs +
    "><p>" +
    escape(
      text.trim() || "Optional analytics stay off until you give permission.",
    ) +
    "</p>" +
    (url
      ? '<a href="' + escape(url) + '">Privacy choices</a>'
      : "Privacy choices are available on the live site.") +
    "</aside>"
  );
}
export function render(
  input: Draft,
  locale: string,
  base: string,
  media: string,
  assets: Asset[],
  selected?: string,
  context: Context = { library: initial.data, records: {} },
  submitBase?: string,
  translations: Draft[] = [],
  blog?: Blog,
  resourceBase = base + "_files/",
) {
  const page = draft.parse(input);
  const lang = page.document.language ?? locale;
  const rtl = /^(ar|fa|he|ur|ps|dv|yi|ku|sd|ug)(-|$)/.test(lang);
  const siblings = translations.map((p) => ({
    lang: p.document.language ?? locale,
    url: escape(base + p.slug),
    indexed:
      !p.document.noindex &&
      (p.document.search?.canonical ?? p.slug) === p.slug,
  }));
  const alternate = (code: string, url: string) =>
    '<link rel="alternate" hreflang="' + escape(code) + '" href="' + url + '">';
  const links =
    siblings.length < 2 ||
    page.document.noindex ||
    (page.document.search?.canonical ?? page.slug) !== page.slug
      ? ""
      : siblings
          .filter((x) => x.indexed)
          .map(
            (x) =>
              alternate(x.lang, x.url) +
              (x.lang === locale ? alternate("x-default", x.url) : ""),
          )
          .join("");
  const switcher =
    siblings.length < 2
      ? ""
      : '<nav aria-label="Languages" dir="ltr" style="display:flex;flex-wrap:wrap;gap:1em;margin-block-end:1em">' +
        siblings
          .map(
            (x) =>
              '<a lang="' +
              escape(x.lang) +
              '" hreflang="' +
              escape(x.lang) +
              '" href="' +
              x.url +
              '"' +
              (x.lang === lang ? ' aria-current="page"' : "") +
              ">" +
              escape(x.lang) +
              "</a>",
          )
          .join("") +
        "</nav>";
  page.document = resolveDocument(page.document, context.library).document;
  const { blocks, noindex, description } = page.document;
  const baseCSS =
    "*{box-sizing:border-box}html{font:18px/1.6 system-ui;color:#22212c}body{margin:0;overflow-wrap:anywhere}main{max-width:1200px;padding:clamp(16px,4vw,64px);margin:auto}";
  let css = "";
  for (const font of new Set(blocks.map((b) => b.fontFile).filter(Boolean))) {
    if (!font) continue;
    const family = "flow" + font.slice(0, 64);
    css +=
      "@font-face{font-family:" +
      family +
      ';font-display:swap;src:url("' +
      encodeURI(resourceBase + font).replaceAll("<", "%3C") +
      '") format("woff2")}';
    css += blocks
      .filter((b) => b.fontFile === font)
      .map(
        (b) => "#b" + b.id + "{font-family:" + family + ",system-ui!important}",
      )
      .join("");
  }
  if (
    blocks.some(
      (b) => b.tag === "form" && b.form && !(b.form.turnstile && submitBase),
    )
  )
    css +=
      "form{max-width:36rem}form label{display:block;margin:.8rem 0;min-height:32px}form fieldset{min-width:0}form input:is([type=radio],[type=checkbox]){width:1.35em;height:1.35em;vertical-align:middle}form :user-invalid{outline:2px dashed currentColor;outline-offset:2px}form select,form input,form textarea,form button{font:inherit;padding:.5em;border:1px solid #76767b;border-radius:.35em}form select,form input:not([type=checkbox]):not([type=radio]),form textarea{display:block;width:100%}form button{cursor:pointer;color:white;background:#31275a;padding:.6em 1.2em}";
  for (const key of devices) {
    const styles = breakpointCSS(
      blocks
        .map((b) => ({ id: b.id, style: stylesFor(b, key, context.library) }))
        .filter((b) => Object.keys(b.style).length),
    );
    if (styles)
      css +=
        key === "style"
          ? styles
          : "@media(max-width:" +
            (page.document.breakpoints ?? defaultBreakpoints)[key] +
            "px){" +
            styles +
            "}";
    if (key === "style" && context.library.tokens.some((t) => t.darkColor)) {
      const changes = blocks
        .map((b) => {
          const light = stylesFor(b, key, context.library);
          const dark = stylesFor(b, key, context.library, true);
          const diff: Style = {};
          if (dark.color !== light.color) diff.color = dark.color;
          if (dark.backgroundColor !== light.backgroundColor)
            diff.backgroundColor = dark.backgroundColor;
          return Object.keys(diff).length
            ? "#b" + b.id + "{" + rules(diff) + "}"
            : "";
        })
        .join("");
      if (changes) css += "@media(prefers-color-scheme:dark){" + changes + "}";
    }
  }
  if (blocks.some((b) => b.tag === "details"))
    css +=
      "summary{cursor:pointer;font-weight:600;min-height:44px;padding-block:.4em}details[open]>summary{margin-bottom:.5rem}";
  if (selected === undefined) css += motionCSS(blocks) + widgetCSS(blocks);
  if (selected !== undefined)
    css +=
      "main [id]{cursor:pointer;min-height:20px}main [id]:hover{outline:1px dashed #6740e5}" +
      (blocks.some((b) => b.id === selected)
        ? "#b" + selected + "{outline:2px solid #6740e5;outline-offset:2px}"
        : "");
  function children(id: string | null): string {
    return blocks
      .filter((b) => b.parent === id)
      .map(html)
      .join("");
  }
  function player(id: string, text: string) {
    const tag = id.endsWith(".wav") ? "audio" : "video";
    context.recordFiles?.add(id);
    const src = escape(resourceBase + id),
      label = escape(text);
    return (
      "<" +
      tag +
      (tag === "video" ? " controls playsinline" : " controls") +
      ' preload="metadata" style="max-width:100%" aria-label="' +
      label +
      '" src="' +
      src +
      '"><a href="' +
      src +
      '">' +
      label +
      "</a></" +
      tag +
      ">"
    );
  }
  const outside = new Set(Object.values(context.landmarks ?? {}));
  for (const b of blocks)
    if (b.parent && outside.has(b.parent)) outside.add(b.id);
  const hidden = new Set<string>();
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const firstPanel = new Set<string>();
  for (const b of blocks) {
    if (!b.parent) continue;
    const parent = byId.get(b.parent);
    if (!parent) continue;
    if (
      hidden.has(parent.id) ||
      parent.tag === "button" ||
      parent.widget === "dialog" ||
      parent.widget === "lightbox" ||
      (parent.tag === "details" && !parent.expanded)
    )
      hidden.add(b.id);
    if (parent.widget === "tabs" || parent.widget === "carousel") {
      if (firstPanel.has(parent.id)) hidden.add(b.id);
      firstPanel.add(parent.id);
    }
  }
  const skipTarget =
    selected === undefined
      ? blocks.find(
          (b) => b.tag === "h1" && !outside.has(b.id) && !hidden.has(b.id),
        )
      : undefined;
  if (selected === undefined)
    css +=
      ":focus-visible{outline:3px solid #1655cf;outline-offset:3px;box-shadow:0 0 0 3px white}";
  const skipCSS =
    ".flow-skip{position:absolute;inset-inline-start:1rem;top:-10rem;z-index:2147483647;padding:.65em 1em;color:white;background:#172347}.flow-skip:focus{top:1rem}";
  let prioritized = false,
    preload = "";
  const preferred = blocks.find(
    (b) =>
      b.priority &&
      !hidden.has(b.id) &&
      !outside.has(b.id) &&
      assets.some((a) => a.id === b.image),
  );

  function html(b: Block): string {
    const attrs =
        ' id="b' + b.id + '"' + (b === skipTarget ? ' tabindex="-1"' : ""),
      tag = b.tag === "rich" ? "div" : b.tag;
    if (selected === undefined && b.widget) {
      const widget = widgetHTML(b, blocks, attrs, html, escape);
      if (widget) return widget;
    }
    if (tag === "consent")
      return privacyNotice(context.preferences, b.text, attrs);
    if (tag === "embed")
      return (
        "<div" +
        attrs +
        ">" +
        (staticEmbed(b.text) ?? escape(b.text)) +
        "</div>"
      );
    if (tag === "button") {
      const target = "panel-" + b.id;
      return (
        '<button type="button"' +
        attrs +
        ' popovertarget="' +
        target +
        '">' +
        escape(b.text.trim() || "More information") +
        '</button><div id="' +
        target +
        '"' +
        (selected === undefined ? ' popover="auto"' : "") +
        ">" +
        children(b.id) +
        "</div>"
      );
    }
    if (tag === "figure")
      return (
        "<figure" +
        attrs +
        ">" +
        children(b.id) +
        (b.text.trim()
          ? "<figcaption>" + escape(b.text) + "</figcaption>"
          : "") +
        "</figure>"
      );
    if (tag === "svg")
      return (
        "<svg" +
        attrs +
        ' viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
        (b.text.trim()
          ? 'role="img" aria-label="' + escape(b.text) + '"'
          : 'aria-hidden="true"') +
        '><path d="' +
        iconPaths[b.icon ?? "check"] +
        '"/></svg>'
      );
    if (tag === "details") {
      const grouped =
        selected === undefined &&
        blocks.some(
          (parent) => parent.id === b.parent && parent.widget === "accordion",
        );
      return (
        "<details" +
        attrs +
        (grouped ? ' name="group-' + b.parent + '"' : "") +
        (b.expanded || selected !== undefined ? " open" : "") +
        "><summary>" +
        escape(b.text.trim() || "More information") +
        "</summary>" +
        children(b.id) +
        "</details>"
      );
    }
    if (tag === "form" && b.form) {
      const f = b.form;
      if (f.turnstile && submitBase)
        return (
          "<section" +
          attrs +
          "><h2>" +
          escape(f.title) +
          '</h2><p>This form uses Cloudflare Turnstile and requires JavaScript.</p><a href="' +
          escape(submitBase + b.id) +
          '">Open ' +
          escape(f.title) +
          "</a></section>"
        );
      const fields = f.fields
        .map(
          (
            { label, type, required, whenChecked, options, hint, purpose },
            i,
          ) => {
            const conditional = whenChecked !== undefined;
            if (conditional)
              css +=
                "#b" +
                b.id +
                ':not(:has(input[name="f' +
                whenChecked +
                '"]:checked)) .conditional-' +
                i +
                "{display:none}";
            const key = "field-" + b.id + "-" + i;
            const dependents = f.fields.flatMap((field, n) =>
              field.whenChecked === i
                ? [{ id: "field-" + b.id + "-" + n, label: field.label }]
                : [],
            );
            const help = [
              hint?.trim(),
              dependents.length
                ? "Check to show " +
                  dependents.map((field) => field.label).join(", ") +
                  "."
                : "",
            ]
              .filter(Boolean)
              .join(" ");
            const note = help
              ? '<small id="' + key + '-help">' + escape(help) + "</small>"
              : "";
            const aria = help ? ' aria-describedby="' + key + '-help"' : "";
            const autocomplete =
              type === "email" || type === "tel" ? type : purpose;
            const attr =
              (autocomplete ? ' autocomplete="' + autocomplete + '"' : "") +
              (type === "radio" ? "" : aria) +
              (dependents.length
                ? ' aria-controls="' +
                  dependents.map((field) => field.id).join(" ") +
                  '"'
                : "") +
              ' name="f' +
              i +
              '"' +
              (required
                ? conditional
                  ? type === "radio"
                    ? ""
                    : ' aria-required="true"'
                  : " required"
                : "");
            const choices = options?.map((o) => escape(o.trim())) ?? [];
            if (type === "radio")
              return (
                '<fieldset id="' +
                key +
                '"' +
                aria +
                (conditional && required
                  ? ' role="radiogroup" aria-required="true"'
                  : "") +
                (conditional ? ' class="conditional-' + i + '"' : "") +
                "><legend>" +
                escape(label) +
                (required ? " *" : "") +
                "</legend>" +
                note +
                choices
                  .map(
                    (o) =>
                      '<label><input type="radio"' +
                      attr +
                      ' value="' +
                      o +
                      '"> ' +
                      o +
                      "</label>",
                  )
                  .join("") +
                (!required
                  ? '<label><input type="radio"' +
                    attr +
                    ' value=""> No selection</label>'
                  : "") +
                "</fieldset>"
              );
            const control =
              type === "select"
                ? "<select" +
                  attr +
                  '><option value="">Choose…</option>' +
                  choices
                    .map((o) => '<option value="' + o + '">' + o + "</option>")
                    .join("") +
                  "</select>"
                : type === "textarea"
                  ? '<textarea rows="4" maxlength="2000"' +
                    attr +
                    "></textarea>"
                  : '<input type="' +
                    (conditional && type === "email"
                      ? 'text" inputmode="email'
                      : type) +
                    '" maxlength="254"' +
                    attr +
                    ">";
            return (
              '<div id="' +
              key +
              '"' +
              (conditional ? ' class="conditional-' + i + '"' : "") +
              "><label>" +
              escape(label) +
              (required ? " *" : "") +
              control +
              "</label>" +
              note +
              "</div>"
            );
          },
        )
        .join("");
      return (
        "<form" +
        attrs +
        ' aria-label="' +
        escape(f.title) +
        '" method="post"' +
        (submitBase ? ' action="' + escape(submitBase + b.id) + '"' : "") +
        "><h2>" +
        escape(f.title) +
        "</h2><p>Fields marked * are required.</p>" +
        fields +
        '<label hidden style="display:none" aria-hidden="true">Leave blank<input name="website" autocomplete="off" tabindex="-1"></label>' +
        '<label><input type="checkbox" name="consent" required> ' +
        escape(f.consent) +
        ' *</label><button type="submit"' +
        (submitBase ? "" : " disabled") +
        ">" +
        escape(f.submit) +
        "</button></form>"
      );
    }
    if (tag === "collection") {
      const binding = b.binding;
      const rows = binding
        ? (context.records[binding.collection] ?? []).slice(0, binding.limit)
        : [];
      const choices =
        binding?.fields.map((field) => {
          const translations = binding.translations?.filter(
            (t) => t.field === field,
          );
          const indices = [lang, lang.split("-")[0]].map(
            (code) =>
              translations?.find((t) => t.language === code)?.translated,
          );
          return [...indices, field].filter(
            (n): n is number => n !== undefined,
          );
        }) ?? [];
      const values = rows
        .map(
          (row) =>
            "<li>" +
            choices
              .map((indices) => {
                const value = indices
                  .map((n) => row.data[n])
                  .find((v) => v != null && v !== "");
                if (!value || typeof value !== "object" || !("kind" in value))
                  return escape(String(value ?? ""));
                if (value.kind === "rich" && "doc" in value)
                  return richHTML(value.doc as Block["rich"]);
                if (
                  value.kind === "clip" &&
                  "id" in value &&
                  "name" in value &&
                  typeof value.id === "string" &&
                  /^[a-f0-9]{64}\.mp4$/.test(value.id)
                ) {
                  return player(value.id, String(value.name));
                }
                if (
                  value.kind === "file" &&
                  "id" in value &&
                  "name" in value &&
                  typeof value.id === "string" &&
                  /^[a-f0-9]{64}\.(pdf|txt)$/.test(value.id)
                ) {
                  context.recordFiles?.add(value.id);
                  return (
                    '<a download href="' +
                    escape(resourceBase + value.id) +
                    '">' +
                    escape(String(value.name)) +
                    "</a>"
                  );
                }
                if (
                  value.kind === "images" &&
                  "images" in value &&
                  Array.isArray(value.images)
                )
                  return value.images
                    .map(({ id, alt }) => {
                      const image = assets.find((a) => a.id === id);
                      if (!image) return "";
                      context.recordFiles?.add(image.id);
                      return (
                        '<img loading="lazy" style="max-width:100%;height:auto" width="' +
                        image.width +
                        '" height="' +
                        image.height +
                        '" src="' +
                        escape(media + image.id) +
                        '" alt="' +
                        escape(String(alt)) +
                        '">'
                      );
                    })
                    .join("");
                return "";
              })
              .join(" · ") +
            "</li>",
        )
        .join("");
      return (
        "<div" +
        attrs +
        ">" +
        (values
          ? "<ul>" + values + "</ul>"
          : selected !== undefined
            ? "Choose a collection with items"
            : "") +
        "</div>"
      );
    }
    if (tag === "ol" || tag === "ul") {
      const items = b.text
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean);
      return (
        "<" +
        tag +
        attrs +
        ">" +
        items.map((t) => "<li>" + escape(t) + "</li>").join("") +
        "</" +
        tag +
        ">"
      );
    }
    if (tag === "table" && b.cells) {
      const [headers, ...rows] = b.cells;
      return (
        "<div" +
        attrs +
        ' role="region" tabindex="0" aria-label="' +
        escape(b.text || "Table") +
        '" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><caption>' +
        escape(b.text) +
        "</caption><thead><tr>" +
        headers
          .map(
            (h) =>
              '<th scope="col" style="padding:.5em;text-align:start;border-bottom:2px solid">' +
              escape(h) +
              "</th>",
          )
          .join("") +
        "</tr></thead><tbody>" +
        rows
          .map(
            (row) =>
              "<tr>" +
              row
                .map(
                  (v) =>
                    '<td style="padding:.5em;border-bottom:1px solid">' +
                    escape(v) +
                    "</td>",
                )
                .join("") +
              "</tr>",
          )
          .join("") +
        "</tbody></table></div>"
      );
    }
    if (tag === "video" || tag === "audio") {
      const transcript = b.transcript?.trim();
      return (
        "<figure" +
        attrs +
        ">" +
        (b.clip ? player(b.clip, b.text) : "Choose a hosted " + tag) +
        (b.text ? "<figcaption>" + escape(b.text) + "</figcaption>" : "") +
        (transcript
          ? '<details><summary>Transcript</summary><p style="white-space:pre-wrap">' +
            escape(transcript) +
            "</p></details>"
          : "") +
        "</figure>"
      );
    }
    if (tag === "img") {
      const a = assets.find((a) => a.id === b.image);
      const small = assets.find((x) => x.id === b.smallImage);
      const crop = small && b.mobileCrop;
      const modern = b.modernImage;
      const mime = modern?.endsWith(".avif") ? "image/avif" : "image/webp";
      const priority =
        a &&
        !hidden.has(b.id) &&
        !prioritized &&
        (!preferred || preferred === b);
      const responsive = a
        ? small && !crop
          ? ' srcset="' +
            escape(media + small.id) +
            " " +
            small.width +
            "w, " +
            escape(media + a.id) +
            " " +
            a.width +
            'w" sizes="(max-width: ' +
            a.width +
            "px) 100vw, " +
            a.width +
            'px"'
          : ""
        : "";
      if (priority && a) {
        prioritized = true;
        if (!crop)
          preload =
            '<link rel="preload" as="image" href="' +
            escape(modern ? resourceBase + modern : media + a.id) +
            '"' +
            (modern
              ? ' type="' + mime + '"'
              : responsive
                  .replace(" srcset=", " imagesrcset=")
                  .replace(" sizes=", " imagesizes=")) +
            ">";
      }
      return a
        ? (crop
            ? '<picture><source media="(max-width: ' +
              (page.document.breakpoints ?? defaultBreakpoints).mobile +
              'px)" srcset="' +
              escape(media + small.id) +
              " " +
              small.width +
              'w" width="' +
              small.width +
              '" height="' +
              small.height +
              '">'
            : modern
              ? '<picture><source type="' +
                mime +
                '" srcset="' +
                escape(resourceBase + modern) +
                '">'
              : "") +
            "<img" +
            responsive +
            attrs +
            (priority
              ? ' fetchpriority="high"'
              : ' loading="lazy" decoding="async"') +
            ' src="' +
            escape(media + a.id) +
            '" alt="' +
            escape(b.text) +
            '" width="' +
            a.width +
            '" height="' +
            a.height +
            '">' +
            (crop || modern ? "</picture>" : "")
        : selected !== undefined
          ? "<div" + attrs + ">Choose an image</div>"
          : "";
    }
    const rich = richHTML(b.rich);
    return (
      "<" +
      tag +
      attrs +
      (b.label && ["nav", "section", "article", "div"].includes(tag)
        ? (tag === "div" ? ' role="group"' : "") +
          ' aria-label="' +
          escape(b.label) +
          '"'
        : "") +
      (tag === "a" && b.download
        ? ' download href="' + escape(resourceBase + b.download) + '"'
        : tag === "a"
          ? ' href="' + escape(base + (b.href || "")) + '"'
          : "") +
      ">" +
      (b.tag === "rich"
        ? rich || (selected !== undefined ? "Write rich text…" : "")
        : escape(b.text)) +
      children(b.id) +
      "</" +
      tag +
      ">"
    );
  }
  const url = base + (page.document.search?.canonical ?? page.slug);
  const article = page.document.article;
  const words = blocks
    .flatMap((b) => [
      b.text,
      ...(b.rich?.content.flatMap((p) => p.content?.map((t) => t.text) ?? []) ??
        []),
    ])
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const post = page.kind === "post";
  const featured =
    post && article?.featured
      ? assets.find((a) => a.id === article.featured)
      : undefined;
  const cover = featured
    ? '<img fetchpriority="high" src="' +
      escape(media + featured.id) +
      '" width="' +
      featured.width +
      '" height="' +
      featured.height +
      '" alt="' +
      escape(article?.featuredAlt ?? "") +
      '">'
    : "";
  const headings = blocks.filter(
    (b) => ["h2", "h3"].includes(b.tag) && b.text.trim(),
  );
  const contents =
    post && article?.contents && headings.length
      ? '<nav aria-label="Table of contents"><strong>Contents</strong><ol>' +
        headings
          .map(
            (h) =>
              '<li><a href="#b' + h.id + '">' + escape(h.text) + "</a></li>",
          )
          .join("") +
        "</ol></nav>"
      : "";
  const details = post
    ? "<header><p>" +
      [
        article?.author,
        article?.category,
        Math.max(1, Math.ceil(words / 220)) + " min read",
      ]
        .filter(Boolean)
        .map((v) => escape(String(v)))
        .join(" · ") +
      "</p></header>"
    : "";
  const search = page.document.search;
  const title = search?.title || page.title;
  const socialTitle = search?.socialTitle || title;
  const socialDescription = search?.socialDescription || description;
  const parents = (context.directory ?? [])
    .filter((p) => !p.slug || page.slug.startsWith(p.slug + "/"))
    .sort((a, b) => a.slug.length - b.slug.length);
  const trail =
    page.slug && search?.breadcrumbs && parents.length
      ? [...parents, page]
      : [];
  const crumbs = trail.length
    ? '<nav aria-label="Breadcrumbs"><ol style="display:flex;flex-wrap:wrap;gap:.5em;list-style:none;padding:0">' +
      trail
        .map(
          (p, i) =>
            "<li>" +
            (i ? '<span aria-hidden="true">/ </span>' : "") +
            (i === trail.length - 1
              ? '<span aria-current="page">' + escape(p.title) + "</span>"
              : '<a href="' +
                escape(base + p.slug) +
                '">' +
                escape(p.title) +
                "</a>") +
            "</li>",
        )
        .join("") +
      "</ol></nav>"
    : "";
  const jsonLD = (data: unknown) =>
    '<script type="application/ld+json">' +
    JSON.stringify(data).replaceAll("<", "\\u003c") +
    "</script>";
  const crumbList = trail.length
    ? jsonLD({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: trail.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.title,
          item: base + p.slug,
        })),
      })
    : "";
  const event =
    !post && search?.schema === "Event" && search.date && search.venue
      ? {
          startDate: search.date,
          location: { "@type": "Place", name: search.venue },
        }
      : undefined;
  const faq =
    !post && search?.schema === "FAQPage" ? faqEntries(blocks) : undefined;
  const icon = assets.find((a) => a.id === search?.icon);
  if (icon) context.recordFiles?.add(icon.id);
  const metadata = post
    ? '<script type="application/ld+json">' +
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        image: featured ? media + featured.id : undefined,
        headline: page.title,
        url,
        description: article?.excerpt || description,
        author: article?.author
          ? { "@type": "Person", name: article.author }
          : undefined,
        articleSection: article?.category,
        keywords: article?.tags,
      }).replaceAll("<", "\\u003c") +
      "</script>"
    : search?.schema &&
        (search.schema !== "Event" || event) &&
        (!faq || faq.length)
      ? jsonLD({
          "@context": "https://schema.org",
          "@type": search.schema,
          ...event,
          mainEntity: faq,
          name: page.title,
          headline: search.schema === "Article" ? page.title : undefined,
          url,
          description,
        })
      : "";
  const tags =
    post && blog && !noindex
      ? blogNavigation(page, blog, base, escape)
      : post && article?.tags?.length
        ? "<footer>" +
          article.tags.map((t) => "#" + escape(t)).join(" ") +
          "</footer>"
        : "";
  prioritized = !!featured;
  if (featured)
    preload =
      '<link rel="preload" as="image" href="' +
      escape(media + featured.id) +
      '">';
  const roots = blocks.filter((b) => b.parent === null);
  const header = roots.find((b) => b.id === context.landmarks?.header);
  const footer = roots.find((b) => b.id === context.landmarks?.footer);
  const content = roots
    .filter((b) => b !== header && b !== footer)
    .map(html)
    .join("");
  prioritized = true;
  const top = header ? html(header) : "";
  const bottom = footer ? html(footer) : "";
  const skip =
    skipTarget &&
    (switcher ||
      crumbs ||
      contents ||
      blocks.some((b) => b.tag === "nav" || b.tag === "header"))
      ? '<a class="flow-skip" href="#b' +
        skipTarget.id +
        '">Skip to content</a>'
      : "";
  const body =
    skip +
    top +
    "<main>" +
    switcher +
    crumbs +
    (event
      ? '<p><time datetime="' +
        event.startDate +
        '">' +
        event.startDate +
        "</time> · " +
        escape(event.location.name) +
        "</p>"
      : "") +
    (page.kind === "post"
      ? "<article>" + details + cover + contents + content + tags + "</article>"
      : content) +
    "</main>" +
    bottom;
  const tagsUsed = new Set(
    Array.from(body.matchAll(/<([a-z][a-z0-9]*)\b/g), (m) => m[1]),
  );
  if (tagsUsed.has("nav") && tagsUsed.has("details") && tagsUsed.has("a"))
    css += "nav details a{min-height:44px;padding-block:.4em}";
  const headingSelectors = ["h1", "h2", "h3"]
    .filter((tag) => tagsUsed.has(tag))
    .join(",");
  css =
    baseCSS +
    (headingSelectors
      ? headingSelectors +
        "{line-height:1.12;letter-spacing:-.04em;margin:.5em 0}"
      : "") +
    (tagsUsed.has("p") ? "p{margin:.6em 0}" : "") +
    (tagsUsed.has("img") ? "img{height:auto;max-width:100%}" : "") +
    (tagsUsed.has("a") ? "a{color:inherit}" : "") +
    css +
    (skip ? skipCSS : "");
  return (
    '<!doctype html><html lang="' +
    escape(lang) +
    (rtl ? '" dir="rtl">' : '" dir="auto">') +
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="' +
    (icon ? escape(media + icon.id) : "data:,") +
    '"><title>' +
    escape(title) +
    '</title><meta name="description" content="' +
    escape(description) +
    '"><meta name="robots" content="' +
    (noindex ? "noindex" : "index") +
    (search?.nofollow ? ",nofollow" : ",follow") +
    (search?.nosnippet ? ",nosnippet" : "") +
    (search?.noimageindex ? ",noimageindex" : "") +
    '"><link rel="canonical" href="' +
    escape(url) +
    '"><meta property="og:title" content="' +
    escape(socialTitle) +
    '"><meta property="og:description" content="' +
    escape(socialDescription) +
    '"><meta property="og:url" content="' +
    escape(url) +
    '"><meta property="og:type" content="' +
    (post ? "article" : "website") +
    '"><meta name="twitter:card" content="summary"><link rel="alternate" type="application/rss+xml" href="' +
    escape(base + "feed.xml") +
    '">' +
    links +
    (featured
      ? '<meta property="og:image" content="' +
        escape(media + featured.id) +
        '"><meta property="og:image:alt" content="' +
        escape(article?.featuredAlt ?? "") +
        '">'
      : "") +
    (search?.socialTitle || search?.socialDescription
      ? '<meta name="twitter:title" content="' +
        escape(socialTitle) +
        '"><meta name="twitter:description" content="' +
        escape(socialDescription) +
        '">'
      : "") +
    metadata +
    crumbList +
    Object.entries(search?.head ?? {})
      .map(
        ([key, value]) =>
          '<meta name="' + escape(key) + '" content="' + escape(value!) + '">',
      )
      .join("") +
    preload +
    "<style>" +
    css +
    "</style></head><body>" +
    body +
    "</body></html>"
  );
}

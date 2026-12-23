import { contrastIssues } from "../../packages/engine/seo";
import { it, expect } from "vitest";
import { starter, element } from "../../packages/engine";
import {
  portableLibrary,
  mergeLibrary,
  componentTree,
  instance,
  resolveDocument,
  resolveSiteDocument,
  detach,
  instantiate,
  initial,
  library,
  stylesFor,
} from "../../packages/engine/design";
import { validateLinks } from "../../apps/worker/design";
import { render } from "../../packages/engine/render";
const page = () =>
  starter({
    name: "Example",
    template: "Studio",
    kind: "Blog",
    locale: "en",
    timezone: "UTC",
  });
it("rekeys the tree and retains relative nesting", () => {
  const blocks = page().document.blocks;
  const copy = instantiate(componentTree(blocks, blocks[0]), null);
  expect(copy[0].id).not.toBe(blocks[0].id);
  expect(copy.slice(1).every((b) => b.parent === copy[0].id)).toBe(true);
});
it("renders only selected fields as escaped text", () => {
  const d = page(),
    b = element("collection"),
    collection = crypto.randomUUID();
  b.binding = { collection, fields: [0], limit: 1 };
  d.document.blocks.push(b);
  const html = render(d, "en", "/", "/", [], undefined, {
    library: initial.data,
    records: {
      [collection]: [{ data: ["<b>name", "secret"] }, { data: ["second"] }],
    },
  });
  expect(html).toContain("<li>&lt;b&gt;name</li>");
  expect(html).not.toContain("secret");
  expect(html).not.toContain("second");
});
it("validates token references and lets local properties take priority", () => {
  const token = crypto.randomUUID(),
    id = crypto.randomUUID();
  const lib = {
    ...initial.data,
    classes: [
      {
        name: "Lead",
        id,
        style: { padding: 30 },
        tablet: {},
        mobile: { padding: 10 },
        colorToken: token,
      },
    ],
  };
  expect(library.safeParse(lib).success).toBe(false);
  const design = library.parse({
    ...lib,
    tokens: [{ name: "Ink", id: token, color: "#123456" }],
  });
  const b = { ...element("h1", "Hello", { padding: 4 }), classes: [id] };
  expect(stylesFor(b, "style", design)).toEqual({
    padding: 4,
    color: "#123456",
  });
  expect(stylesFor(b, "mobile", design)).toEqual({ padding: 10 });
});

it("expands nested components with isolated instance IDs, local overrides and stable output", () => {
  const parent = element("header"),
    label = element("p", "Team", {}, parent.id),
    nav = element("nav");
  const a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    nested = instance(a, nav.id);
  nested.instance!.overrides = { [label.id]: "Editorial" };
  const lib = library.parse({
    ...initial.data,
    components: [
      { id: a, name: "Header", blocks: [parent, label] },
      { id: b, name: "Navigation", blocks: [nav, nested] },
    ],
  });
  const first = instance(b),
    second = instance(b);
  first.mobile.padding = 15;
  const doc = { ...page().document, blocks: [first, second] };
  const result = resolveDocument(doc, lib);
  expect(result.document.blocks[0].mobile.padding).toBe(15);
  expect(result.document.blocks[2].text).toBe("Editorial");
  expect(result.owners.get(result.document.blocks[2].id)).toBe(first.id);
  expect(new Set(result.document.blocks.map((b) => b.id)).size).toBe(6);
  expect(resolveDocument(doc, lib)).toEqual(result);
  expect(detach(doc, lib, first.id).filter((b) => b.instance)).toEqual([
    second,
  ]);
  expect(doc.blocks).toHaveLength(2);
});
it("rejects cycles, foreign components and excessive expansion", () => {
  const root = element("nav"),
    id = crypto.randomUUID();
  const data = {
    ...initial.data,
    components: [
      { id, name: "Recursive", blocks: [root, instance(id, root.id)] },
    ],
  };
  expect(library.safeParse(data).success).toBe(false);
  expect(() =>
    resolveDocument(
      { ...page().document, blocks: [instance(id)] },
      initial.data,
    ),
  ).toThrow();
  const lib = library.parse({
    ...initial.data,
    components: [{ id, name: "Hero", blocks: page().document.blocks }],
  });
  expect(() =>
    resolveDocument(
      {
        ...page().document,
        blocks: Array.from({ length: 40 }, () => instance(id)),
      },
      lib,
    ),
  ).toThrow();
});

it("applies linked slot content and variant styles through detach and library transfer", () => {
  const root = element("section"),
    leaf = element("p", "Default", {}, root.id);
  const alt = {
    name: "Heading",
    id: crypto.randomUUID(),
    blocks: [element("h2", "Inside")],
  };
  const variant = {
    name: "Dark",
    id: crypto.randomUUID(),
    style: { color: "#ffffff", padding: 16 },
  };
  const card = {
    name: "Card",
    id: crypto.randomUUID(),
    blocks: [root, leaf],
    properties: { [leaf.id]: "Caption" },
    slots: { [leaf.id]: "Content" },
    variants: [variant],
  };
  const data = { ...initial.data, components: [card, alt] };
  const lib = mergeLibrary(
    initial.data,
    portableLibrary({ format: "flow-library", schema: 1, data }),
  );
  const linked = instance(card.id);
  linked.instance = {
    component: card.id,
    slots: { [leaf.id]: alt.id },
    variant: variant.id,
  };
  linked.style.padding = 32;
  const document = { ...page().document, blocks: [linked] };
  const result = detach(document, lib, linked.id);
  expect(result[0].style).toEqual({ padding: 32, color: "#ffffff" });
  expect(result[1]).toMatchObject({
    parent: linked.id,
    text: "Inside",
    tag: "h2",
  });
  expect(() => mergeLibrary(lib, lib)).toThrow();
  linked.instance.slots = { [leaf.id]: card.id };
  expect(() => resolveDocument(document, lib)).toThrow();
  expect(() =>
    portableLibrary({
      format: "flow-library",
      schema: 1,
      data: {
        ...data,
        components: [
          {
            ...alt,
            blocks: [{ ...leaf, parent: null, image: "a".repeat(64) }],
          },
        ],
      },
    }),
  ).toThrow();
  expect(
    library.safeParse({
      ...data,
      components: [{ ...card, slots: { [root.id]: "Root" } }],
    }).success,
  ).toBe(false);
});

it("uses regional, language and default collection values without exposing unmapped fields", () => {
  const d = page(),
    b = element("collection"),
    collection = crypto.randomUUID();
  b.binding = {
    collection,
    fields: [0],
    limit: 6,
    translations: [
      { language: "fr", field: 0, translated: 1 },
      { language: "fr-CA", field: 0, translated: 2 },
    ],
  };
  expect(() =>
    validateLinks([b], initial.data, new Map([[collection, 2]])),
  ).toThrow();
  expect(() =>
    validateLinks([b], initial.data, new Map([[collection, 3]])),
  ).not.toThrow();
  d.document.blocks.push(b);
  d.document.language = "fr-CA";
  const rows = [
    ["Default", "Bonjour", "<Salut>", "private"],
    ["Default", "Allô", null],
    ["Default", "", ""],
    ["Default", "Hello", false],
    ["Default", "Hello", 0],
  ];
  const show = () =>
    render(d, "en", "/", "/", [], undefined, {
      library: initial.data,
      records: { [collection]: rows.map((data) => ({ data })) },
    });
  expect(show()).toContain(
    "<li>&lt;Salut&gt;</li><li>Allô</li><li>Default</li><li>false</li><li>0</li>",
  );
  expect(show()).not.toContain("private");
  d.document.language = "en";
  expect(show()).not.toContain("Bonjour");
  b.binding.translations!.push({ language: "fr", field: 0, translated: 3 });
  expect(show).toThrow();
});

it("preserves typed variables, local precedence and dark theme contrast through library transfer", () => {
  const font = crypto.randomUUID(),
    shadow = crypto.randomUUID(),
    space = crypto.randomUUID(),
    corner = crypto.randomUUID(),
    color = crypto.randomUUID(),
    style = crypto.randomUUID();
  const lib = library.parse({
    tokens: [
      { id: color, name: "Ink", color: "#111111", darkColor: "#ffffff" },
    ],
    variables: [
      {
        id: font,
        name: "Heading",
        kind: "typography",
        value: 38,
        fontFamily: "Georgia",
        fontWeight: "600",
      },
      { id: space, name: "Gutter", kind: "spacing", value: 16 },
      { id: corner, name: "Rounded", kind: "radius", value: 12 },
      { id: shadow, name: "Floating", kind: "shadow", value: 8 },
    ],
    classes: [
      {
        id: style,
        name: "Card",
        style: {},
        tablet: {},
        mobile: {},
        colorToken: color,
        variables: {
          fontSize: font,
          shadow,
          padding: space,
          borderRadius: corner,
        },
      },
    ],
    components: [],
  });
  const imported = mergeLibrary(
    initial.data,
    portableLibrary({ format: "flow-library", schema: 1, data: lib }),
  );
  const d = page(),
    b = element("h2", "Card", { padding: 20 });
  b.classes = [style];
  d.document.blocks = [b];
  expect(stylesFor(b, "style", imported)).toMatchObject({
    color: "#111111",
    padding: 20,
    fontSize: 38,
    fontWeight: "600",
    fontFamily: "Georgia",
    borderRadius: 12,
    shadow: 8,
  });
  const html = () =>
    render(d, "en", "/", "/", [], undefined, {
      library: imported,
      records: {},
    });
  expect(html()).toContain("box-shadow:0 8px 24px");
  expect(html()).toContain("@media(prefers-color-scheme:dark)");
  expect(contrastIssues(d, imported).join(" ")).toContain("dark theme");
  b.style.color = "#333333";
  expect(html()).not.toContain("prefers-color-scheme:dark");
  lib.classes[0].variables!.padding = shadow;
  expect(library.safeParse(lib).success).toBe(false);
});

it("renders typed dimensions, container queries and responsive state rules without executable CSS", () => {
  const d = page(),
    b = d.document.blocks[0];
  b.style = {
    width: "calc(100% - 2rem)",
    maxHeight: "80dvh",
    minWidth: "clamp(10ch, 35vw, 40em)",
    position: "relative",
    top: -20,
    rotation: 15,
    scalePercent: 125,
    blur: 1,
    lineHeight: 1.4,
    opacity: 0.8,
    zIndex: 3,
    transitionMs: 200,
    gradient: "linear-gradient(45deg, #000000, #dddddd)",
    containerType: "inline-size",
    compactAt: 480,
    states: {
      "focus-visible": { color: "#006633" },
      after: { backgroundColor: "#ffffff" },
    },
  };
  b.mobile = { states: { hover: { textDecoration: "underline" } } };
  const html = render(d, "en", "/", "/", []);
  for (const rule of [
    "width:calc(100% - 2rem)",
    "max-height:80dvh",
    "min-width:clamp(10ch, 35vw, 40em)",
    "top:-20px",
    "rotate:15deg",
    "scale:1.25 1.25",
    "filter:blur(1px)",
    "z-index:3",
    "opacity:0.8",
    "line-height:1.4",
    "prefers-reduced-motion:no-preference",
    "transition-duration:200ms",
    "background-image:linear-gradient",
    "container-type:inline-size",
    "@container(max-width:480px)",
    ":focus-visible{color:#006633}",
    "::after{content:",
    "@media(max-width:",
    ":hover{text-decoration:underline}",
  ])
    expect(html).toContain(rule);
  expect(html).not.toMatch(/(?:z-index|opacity|line-height):[\d.]+px/);
  for (const patch of [
    { width: "calc(url(bad))" },
    { width: "1px;display:none" },
    { gradient: "linear-gradient(0deg, #fff, url(bad))" },
    { states: { "hover,body": { color: "#ffffff" } } },
    { states: { hover: { content: "</style>" } } },
    { transitionMs: -1 },
    { blur: 99 },
  ]) {
    Object.assign(b, { style: patch });
    expect(() => render(d, "en", "/", "/", [])).toThrow();
  }
});
it("merges class interaction rules without changing the source or breaking hidden references", () => {
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  const data = library.parse({
    tokens: [],
    components: [],
    classes: [
      {
        id: a,
        name: "One",
        retired: true,
        style: {
          states: { hover: { color: "#123456", backgroundColor: "#abcdef" } },
        },
        mobile: {},
        tablet: {},
      },
      {
        id: b,
        name: "Two",
        style: { states: { hover: { color: "#000000" } } },
        mobile: {},
        tablet: {},
      },
    ],
  });
  const block = {
    ...element("a", "Link", {
      states: { hover: { textDecoration: "underline" } },
    }),
    classes: [a, b],
  };
  expect(stylesFor(block, "style", data).states?.hover).toEqual({
    color: "#000000",
    backgroundColor: "#abcdef",
    textDecoration: "underline",
  });
  expect(data.classes[0].style.states?.hover?.color).toBe("#123456");
});

it("expands global landmarks once with stable IDs without altering source drafts or imported site defaults", () => {
  const p = page(),
    header = element("header"),
    footer = element("footer");
  const components = [header, footer].map((b) => ({
    id: crypto.randomUUID(),
    name: b.tag,
    blocks: [b, element("p", "Shared " + b.tag, {}, b.id)],
  }));
  const lib = library.parse({
    ...initial.data,
    components,
    header: components[0].id,
    footer: components[1].id,
  });
  expect(library.safeParse({ ...lib, header: components[1].id }).success).toBe(
    false,
  );
  expect(
    library.safeParse({ ...lib, footer: crypto.randomUUID() }).success,
  ).toBe(false);
  const before = JSON.stringify(p);
  const view = resolveSiteDocument(p.document, lib);
  expect(view.document).toEqual(resolveSiteDocument(p.document, lib).document);
  expect(JSON.stringify(p)).toBe(before);
  const html = render(
    { ...p, document: view.document },
    "en",
    "/",
    "/",
    [],
    undefined,
    { library: lib, records: {}, landmarks: view.landmarks },
  );
  expect(html.match(/Shared header/g)).toHaveLength(1);
  expect(html).toContain("</header><main>");
  expect(html).toContain("</main><footer");
  expect(mergeLibrary(lib, initial.data).header).toBe(lib.header);
  expect(mergeLibrary(initial.data, lib).header).toBeUndefined();
});

it("keeps independent dimension variables from shared classes and block overrides", () => {
  const id = crypto.randomUUID();
  const lib = library.parse({
    ...initial.data,
    classes: [
      {
        id,
        name: "Sizes",
        style: { properties: { "--flow-a": "1px", "--flow-b": "2px" } },
        tablet: {},
        mobile: {},
      },
    ],
  });
  const block = {
    ...element("div", "", { properties: { "--flow-a": "5rem" } }),
    classes: [id],
  };
  expect(stylesFor(block, "style", lib).properties).toEqual({
    "--flow-a": "5rem",
    "--flow-b": "2px",
  });
});

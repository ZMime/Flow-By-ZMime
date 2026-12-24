import { templates } from "../../packages/core";
import { it, expect } from "vitest";
import { doc, element, starter, draft } from "../../packages/engine";
it.each(templates)("creates a valid editable %s document", (template) => {
  const input = {
    name: "Bird",
    locale: "en",
    kind: "Business" as const,
    template,
    timezone: "UTC",
  };
  const page = starter(input);
  expect(draft.parse(page)).toEqual(page);
  expect(page.document.blocks.filter((b) => b.tag === "h1")).toHaveLength(1);
  expect(starter(input).document.blocks[0].id).not.toBe(
    page.document.blocks[0].id,
  );
});
it("validates templates, rejecting unsafe CSS and cyclic nodes", () => {
  const page = starter({
    name: "Bird",
    locale: "en",
    kind: "Business",
    template: "Studio",
    timezone: "UTC",
  });
  expect(draft.parse(page)).toEqual(page);
  const b = element("div");
  b.parent = b.id;
  expect(doc.safeParse({ ...page.document, blocks: [b] }).success).toBe(false);
  expect(
    doc.safeParse({
      ...page.document,
      blocks: [{ ...b, parent: null, style: { color: "url(bad)" } }],
    }).success,
  ).toBe(false);
});

import { defaultMotion } from "../../packages/engine/motion";
import {
  instance,
  library,
  resolveDocument,
} from "../../packages/engine/design";
import { render } from "../../packages/engine/render";
it("retains linked design, accessible labels, CMS fields, responsive styles and search data over JSON storage", () => {
  const page = starter({
    name: "Archive",
    kind: "Business",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
  });
  const root = element("section"),
    heading = element("h1", "Events", {}, root.id);
  const component = crypto.randomUUID(),
    style = crypto.randomUUID(),
    collection = crypto.randomUUID();
  const design = library.parse({
    tokens: [],
    classes: [
      {
        id: style,
        name: "Heading",
        style: { padding: 17 },
        tablet: {},
        mobile: {},
      },
    ],
    components: [
      {
        id: component,
        name: "Introduction",
        blocks: [element("p", "Published introduction")],
      },
    ],
  });
  root.label = "Events list";
  heading.classes = [style];
  heading.motion = defaultMotion;
  heading.mobile = { fontSize: 19 };
  const list = element("collection", "", {}, root.id);
  list.binding = { collection, fields: [1], limit: 1 };
  const linked = instance(component);
  page.document.blocks = [root, heading, list, linked];
  page.document.search = { title: "Public calendar" };
  const restored = draft.parse(JSON.parse(JSON.stringify(page)));
  expect(restored).toEqual(page);
  const html = render(
    {
      ...restored,
      document: resolveDocument(restored.document, design).document,
    },
    "en",
    "https://site.example/",
    "/",
    [],
    undefined,
    {
      library: design,
      records: {
        [collection]: [{ data: ["internal note", "June exhibition"] }],
      },
    },
  );
  for (const fragment of [
    "Public calendar",
    "Events list",
    "Published introduction",
    "June exhibition",
    "padding:17px",
    "font-size:19px",
    "prefers-reduced-motion",
  ])
    expect(html).toContain(fragment);
  expect(html).not.toContain("internal note");
});

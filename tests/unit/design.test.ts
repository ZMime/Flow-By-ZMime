import { it, expect } from "vitest";
import { starter, element } from "../../packages/engine";
import {
  componentTree,
  instantiate,
  initial,
  library,
  stylesFor,
} from "../../packages/engine/design";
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

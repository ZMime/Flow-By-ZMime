import { expect, it } from "vitest";
import { element } from "../../packages/engine";
import { copyLayout, layout } from "../../packages/engine/template";
const root = element("section"),
  text = element("h1", "Sample", {}, root.id);
const input = {
  format: "flow-layout",
  schema: 1,
  revision: 2,
  title: "Welcome",
  blocks: [root, text],
};
it("preserves revision and rewrites all parent references", () => {
  expect(layout(input).revision).toBe(2);
  const [parent, child] = copyLayout(input);
  expect(parent.id).not.toBe(root.id);
  expect(child.parent).toBe(parent.id);
});
it("rejects unknown formats, detached blocks and site dependencies", () => {
  for (const change of [
    { schema: 2 },
    { revision: 0 },
    { blocks: [text] },
    { blocks: [element("collection")] },
    { blocks: [{ ...root, classes: [crypto.randomUUID()] }] },
    { blocks: [{ ...root, image: "a".repeat(64) }] },
  ])
    expect(() => layout({ ...input, ...change })).toThrow();
});

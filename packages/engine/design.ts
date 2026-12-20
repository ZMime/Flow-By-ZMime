import { z } from "zod";
import { name } from "../core";
import { doc, style, tree, type Block, type Style } from "./index";

const identity = { id: z.uuid(), name };
export const library = z
  .strictObject({
    tokens: z
      .array(
        z.strictObject({
          ...identity,
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        }),
      )
      .max(50),
    classes: z
      .array(
        z.strictObject({
          ...identity,
          style,
          tablet: style,
          mobile: style,
          colorToken: z.uuid().optional(),
          backgroundToken: z.uuid().optional(),
        }),
      )
      .max(60),
    components: z
      .array(z.strictObject({ ...identity, blocks: doc.shape.blocks.min(1) }))
      .max(30),
  })
  .superRefine((value, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    for (const list of [value.tokens, value.classes, value.components]) {
      if (
        new Set(list.map((i) => i.id)).size !== list.length ||
        new Set(list.map((i) => i.name)).size !== list.length
      )
        issue("Duplicate design name or identifier.");
    }
    for (const c of value.classes)
      for (const id of [c.colorToken, c.backgroundToken])
        if (id && !value.tokens.some((t) => t.id === id))
          issue("Unknown color.");
    for (const item of value.components)
      if (
        !doc.safeParse({
          schema: 1,
          noindex: false,
          description: "",
          blocks: item.blocks,
        }).success ||
        item.blocks.filter((b) => !b.parent).length !== 1
      )
        issue("Invalid component tree.");
  });
export type Library = z.infer<typeof library>;
export type Design = { version: number; data: Library };
export const initial: Design = {
  version: 0,
  data: { tokens: [], classes: [], components: [] },
};
export type Collection = {
  id: string;
  name: string;
  fields: { label: string }[];
};
export type RecordsByCollection = Record<string, { data: unknown[] }[]>;
export type Context = { library: Library; records: RecordsByCollection };
export function stylesFor(
  b: Block,
  mode: "style" | "tablet" | "mobile",
  lib: Library,
) {
  const merged: Style = {};
  for (const id of b.classes ?? []) {
    const c = lib.classes.find((item) => item.id === id);
    if (!c) continue;
    Object.assign(merged, c[mode]);
    if (mode === "style") {
      const color = lib.tokens.find((t) => t.id === c.colorToken);
      const background = lib.tokens.find((t) => t.id === c.backgroundToken);
      if (color) merged.color = color.color;
      if (background) merged.backgroundColor = background.color;
    }
  }
  return Object.assign(merged, b[mode]);
}
export function componentTree(blocks: Block[], root: Block) {
  return [{ ...root, parent: null }, ...tree(blocks, root.id)];
}
export function instantiate(blocks: Block[], parent: string | null) {
  const ids = new Map<string, string>();
  return blocks.map((b) => {
    const id = crypto.randomUUID();
    ids.set(b.id, id);
    return {
      ...b,
      id,
      parent: b.parent ? (ids.get(b.parent) ?? null) : parent,
    };
  });
}

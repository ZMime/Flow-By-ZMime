import { z } from "zod";
import { name } from "../core";
import {
  doc,
  style,
  tree,
  element,
  type Doc,
  type Block,
  type Style,
} from "./index";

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
    for (const item of value.components) {
      if (item.blocks[0]?.instance)
        issue("A component needs a regular root element.");
      try {
        expandBlocks(item.blocks, value.components);
      } catch {
        issue(
          "Invalid or recursive component reference. Check size, nesting and styles.",
        );
      }
    }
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

type Definition = { id: string; name: string; blocks: Block[] };
export function instance(id: string, parent: string | null = null): Block {
  return {
    ...element("instance", "", {}, parent),
    instance: { component: id },
  };
}
export const editableText = (b: Block) =>
  ["h1", "h2", "h3", "p", "a", "details", "img"].includes(b.tag);
function expandBlocks(blocks: Block[], components: Definition[]) {
  const used = new Set(blocks.map((b) => b.id));
  const owners = new Map<string, string>();
  const resolved: Block[] = [];
  let n = 0;
  function allocate() {
    let id: string;
    do {
      id = "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
    } while (used.has(id));
    used.add(id);
    return id;
  }
  function emit(b: Block, stack: string[], owner?: string) {
    if (resolved.length >= 150)
      throw Error("Component expansion exceeds 150 elements.");
    if (!b.instance) {
      resolved.push(b);
      if (owner) owners.set(b.id, owner);
      return;
    }
    const { component, overrides } = b.instance;
    const definition = components.find((d) => d.id === component);
    if (!definition || stack.includes(component) || stack.length >= 8)
      throw Error("Broken or recursive component reference.");
    const ids = new Map<string, string>();
    for (const src of definition.blocks) {
      const root = !src.parent;
      const id = root ? b.id : allocate();
      ids.set(src.id, id);
      const next = {
        ...src,
        id,
        parent: src.parent ? ids.get(src.parent)! : b.parent,
      };
      if (editableText(src)) next.text = overrides?.[src.id] ?? src.text;
      if (root) {
        for (const key of ["style", "tablet", "mobile"] as const)
          next[key] = { ...src[key], ...b[key] };
        next.classes = [
          ...new Set([...(src.classes ?? []), ...(b.classes ?? [])]),
        ];
        if (b.motion) next.motion = b.motion;
      }
      emit(next, [...stack, component], owner ?? b.id);
    }
  }
  for (const b of blocks) emit(b, []);
  if (
    !doc.safeParse({
      schema: 1,
      description: "",
      noindex: false,
      blocks: resolved,
    }).success
  )
    throw Error("Component nesting, binding or style limit exceeded.");
  return { blocks: resolved, owners };
}
export function resolveDocument(document: Doc, lib: Library) {
  if (!document.blocks.some((b) => b.instance))
    return { document, owners: new Map<string, string>() };
  const { blocks, owners } = expandBlocks(document.blocks, lib.components);
  return { document: { ...document, blocks }, owners };
}
export function detach(document: Doc, lib: Library, id: string) {
  const source = document.blocks.find((b) => b.id === id);
  if (!source?.instance) throw Error("Select a linked component.");
  const expanded = resolveDocument(document, lib);
  const replacement = expanded.document.blocks.filter(
    (b) => expanded.owners.get(b.id) === id,
  );
  return document.blocks.flatMap((b) => (b.id === id ? replacement : [b]));
}

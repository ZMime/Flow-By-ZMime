import { z } from "zod";
import { name } from "../core";
import {
  doc,
  devices,
  style,
  tree,
  element,
  type Doc,
  type Block,
  type Style,
} from "./index";

const identity = { id: z.uuid(), name };
export const variableKinds = [
  "typography",
  "spacing",
  "radius",
  "shadow",
] as const;
export const variableSlots = {
  fontSize: "typography",
  padding: "spacing",
  gap: "spacing",
  margin: "spacing",
  borderRadius: "radius",
  shadow: "shadow",
} as const;
const variable = z
  .strictObject({
    ...identity,
    kind: z.enum(variableKinds),
    value: z.number().int().min(0).max(240),
    fontFamily: style.shape.fontFamily,
    fontWeight: style.shape.fontWeight,
  })
  .refine(
    (v) =>
      v.kind === "typography"
        ? v.value >= 10
        : !v.fontFamily &&
          !v.fontWeight &&
          (v.kind !== "shadow" || v.value <= 48),
    "Invalid variable range or typography settings.",
  );
export type Variable = z.infer<typeof variable>;
export const library = z
  .strictObject({
    header: z.uuid().optional(),
    footer: z.uuid().optional(),
    variables: z.array(variable).max(100).optional(),
    tokens: z
      .array(
        z.strictObject({
          ...identity,
          darkColor: z
            .string()
            .regex(/^#[0-9a-fA-F]{6}$/)
            .optional(),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        }),
      )
      .max(50),
    classes: z
      .array(
        z.strictObject({
          ...identity,
          retired: z.boolean().optional(),
          style,
          tablet: style,
          landscape: style.optional(),
          mobile: style,
          variables: z
            .partialRecord(
              z.enum(
                Object.keys(variableSlots) as (keyof typeof variableSlots)[],
              ),
              z.uuid(),
            )
            .optional(),
          colorToken: z.uuid().optional(),
          backgroundToken: z.uuid().optional(),
        }),
      )
      .max(60),
    components: z
      .array(
        z.strictObject({
          ...identity,
          blocks: doc.shape.blocks.min(1),
          properties: z.record(z.uuid(), name).optional(),
          slots: z.record(z.uuid(), name).optional(),
          variants: z
            .array(z.strictObject({ ...identity, style }))
            .max(8)
            .optional(),
        }),
      )
      .max(30),
  })
  .superRefine((value, ctx) => {
    const issue = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    for (const list of [
      value.tokens,
      value.classes,
      value.components,
      value.variables ?? [],
    ]) {
      if (
        new Set(list.map((i) => i.id)).size !== list.length ||
        new Set(list.map((i) => i.name)).size !== list.length
      )
        issue("Duplicate design name or identifier.");
    }
    for (const c of value.classes)
      for (const [slot, id] of Object.entries(c.variables ?? {})) {
        if (
          !value.variables?.some(
            (v) =>
              v.id === id &&
              v.kind === variableSlots[slot as keyof typeof variableSlots],
          )
        )
          issue("Choose a matching design variable.");
      }
    for (const c of value.classes)
      for (const id of [c.colorToken, c.backgroundToken])
        if (id && !value.tokens.some((t) => t.id === id))
          issue("Unknown color.");
    for (const key of ["header", "footer"] as const) {
      if (
        value[key] &&
        !value.components.some(
          (item) => item.id === value[key] && item.blocks[0]?.tag === key,
        )
      )
        issue("Choose a component rooted at a " + key + " element.");
    }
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
      const variants = item.variants ?? [];
      if (
        new Set(variants.map((v) => v.id)).size !== variants.length ||
        new Set(variants.map((v) => v.name)).size !== variants.length
      )
        issue("Use distinct variant names and IDs.");
      for (const id of Object.keys(item.properties ?? {}))
        if (!item.blocks.some((b) => b.id === id && editableText(b)))
          issue("Unknown component property.");
      for (const id of Object.keys(item.slots ?? {}))
        if (
          !item.blocks.some(
            (b) => b.id === id && b.parent && editableText(b),
          ) ||
          item.blocks.some((b) => b.parent === id)
        )
          issue("Slots need a non-root text or image leaf.");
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
export type Landmarks = Partial<Record<"header" | "footer", string>>;
export type Context = {
  landmarks?: Landmarks;
  preferences?: string;
  library: Library;
  records: RecordsByCollection;
  recordFiles?: Set<string>;
  directory?: { slug: string; title: string }[];
};
export function stylesFor(
  b: Block,
  mode: (typeof devices)[number],
  lib: Library,
  dark = false,
) {
  const merged: Style = {};
  function overlay(value?: Style) {
    if (!value) return;
    const { states, properties, ...rest } = value;
    if (properties) merged.properties = { ...merged.properties, ...properties };
    Object.assign(merged, rest);
    if (states) {
      const next = (merged.states ??= {});
      for (const state of Object.keys(states) as (keyof typeof states)[])
        next[state] = { ...next[state], ...states[state] };
    }
  }
  for (const id of b.classes ?? []) {
    const c = lib.classes.find((item) => item.id === id);
    if (!c) continue;
    overlay(c[mode]);
    if (mode === "style") {
      const color = lib.tokens.find((t) => t.id === c.colorToken);
      const background = lib.tokens.find((t) => t.id === c.backgroundToken);
      if (color) merged.color = (dark && color.darkColor) || color.color;
      if (background)
        merged.backgroundColor =
          (dark && background.darkColor) || background.color;
      for (const [key, id] of Object.entries(c.variables ?? {})) {
        const item = lib.variables?.find((v) => v.id === id);
        if (!item) continue;
        merged[key as keyof typeof variableSlots] = item.value;
        if (item.kind === "typography") {
          if (item.fontFamily) merged.fontFamily = item.fontFamily;
          if (item.fontWeight) merged.fontWeight = item.fontWeight;
        }
      }
    }
  }
  overlay(b[mode]);
  return merged;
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

type Definition = Library["components"][number];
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
      const fill = definition.slots?.[src.id] && b.instance.slots?.[src.id];
      if (fill) {
        emit(
          {
            ...element("instance", "", {}, next.parent),
            id,
            instance: { component: fill },
          },
          [...stack, component],
          owner ?? b.id,
        );
        continue;
      }
      if (editableText(src)) next.text = overrides?.[src.id] ?? src.text;
      if (root) {
        for (const key of devices)
          next[key] = {
            ...src[key],
            ...(key === "style"
              ? definition.variants?.find((v) => v.id === b.instance?.variant)
                  ?.style
              : {}),
            ...b[key],
          };
        next.classes = [
          ...new Set([...(src.classes ?? []), ...(b.classes ?? [])]),
        ];
        if (b.fontFile) next.fontFile = b.fontFile;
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
// Add synthetic instances only for whole-site rendering. Drafts, templates and
// detached components retain their own trees and never copy the global layout.
export function resolveSiteDocument(document: Doc, lib: Library) {
  const landmarks: Landmarks = {};
  const blocks = [...document.blocks];
  let next = 0;
  for (const key of ["header", "footer"] as const) {
    const component = lib[key];
    if (!component) continue;
    let id: string;
    do {
      id = "00000000-0000-4000-9000-" + String(++next).padStart(12, "0");
    } while (blocks.some((b) => b.id === id));
    landmarks[key] = id;
    const root = { ...instance(component), id };
    if (key === "header") blocks.unshift(root);
    else blocks.push(root);
  }
  return { ...resolveDocument({ ...document, blocks }, lib), landmarks };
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

export function portableLibrary(input: unknown) {
  const result = z
    .strictObject({
      format: z.literal("flow-library"),
      schema: z.literal(1),
      data: library,
    })
    .safeParse(input);
  if (!result.success) throw Error("Choose a valid Flow library file.");
  const data = result.data.data;
  if (new TextEncoder().encode(JSON.stringify(result.data)).length > 245000)
    throw Error("Keep the library below 245 KB.");
  for (const component of data.components)
    for (const b of component.blocks) {
      if (
        b.fontFile ||
        b.download ||
        b.clip ||
        b.binding ||
        b.image ||
        b.tag === "collection"
      )
        throw Error(
          "Remove site-specific images and collections before sharing.",
        );
      if (b.classes?.some((id) => !data.classes.some((c) => c.id === id)))
        throw Error("A component references a missing class.");
      for (const target of Object.values(b.instance?.slots ?? {}))
        if (!data.components.some((c) => c.id === target))
          throw Error("A slot references a missing component.");
    }
  return data;
}
export function mergeLibrary(current: Library, extra: Library) {
  const merged = library.safeParse({
    ...current,
    ...(current.variables || extra.variables
      ? {
          variables: [...(current.variables ?? []), ...(extra.variables ?? [])],
        }
      : {}),
    tokens: [...current.tokens, ...extra.tokens],
    classes: [...current.classes, ...extra.classes],
    components: [...current.components, ...extra.components],
  });
  if (!merged.success)
    throw Error(
      "Check library limits and duplicate names or IDs. Existing items cannot be overwritten.",
    );
  return merged.data;
}

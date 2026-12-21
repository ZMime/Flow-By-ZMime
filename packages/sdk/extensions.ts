import { z } from "zod";
import { name } from "../core";
import { element, style, type Draft } from "../engine";
const identifier = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
export const manifest = z
  .strictObject({
    api: z.literal(1),
    id: identifier,
    name,
    version: z.number().int().positive(),
    permissions: z
      .array(z.enum(["designer.preset", "seo.review"]))
      .min(1)
      .max(2),
    preset: z
      .strictObject({
        heading: z.string().trim().min(1).max(160),
        text: z.string().trim().min(1).max(1200),
        style: style.pick({
          color: true,
          backgroundColor: true,
          padding: true,
          borderRadius: true,
          gap: true,
        }),
      })
      .optional(),
    seo: z
      .strictObject({
        maxTitle: z.number().int().min(10).max(100),
        minDescription: z.number().int().min(1).max(320),
      })
      .optional(),
  })
  .refine(
    (m) =>
      new Set(m.permissions).size === m.permissions.length &&
      m.permissions.includes("designer.preset") === !!m.preset &&
      m.permissions.includes("seo.review") === !!m.seo,
    "Declare exactly the permissions used by this extension.",
  );
export type Extension = z.infer<typeof manifest>;
export const registry = z
  .array(z.strictObject({ manifest, enabled: z.boolean() }))
  .max(12);
export type Registry = { version: number; items: z.infer<typeof registry> };
export const operation = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("install"), manifest }),
  z.strictObject({ action: z.literal("enable"), id: identifier }),
  z.strictObject({ action: z.literal("disable"), id: identifier }),
  z.strictObject({ action: z.literal("remove"), id: identifier }),
]);
export type Operation = z.infer<typeof operation>;
export function applyExtension(data: Registry, op: Operation) {
  const id = op.action === "install" ? op.manifest.id : op.id;
  const old = data.items.find((i) => i.manifest.id === id);
  const next = data.items.filter((i) => i !== old);
  if (op.action === "install") {
    if (old && op.manifest.version <= old.manifest.version)
      throw Error("Select a newer extension version.");
    next.push({ manifest: op.manifest, enabled: false });
  } else {
    if (!old) throw Error("Extension unavailable.");
    if (op.action !== "remove")
      next.push({ ...old, enabled: op.action === "enable" });
  }
  return { version: data.version + 1, items: registry.parse(next) };
}
export function presetBlocks(p: NonNullable<Extension["preset"]>) {
  const section = element("section", "", { ...p.style, display: "grid" });
  return [
    section,
    element("h2", p.heading, {}, section.id),
    element("p", p.text, {}, section.id),
  ];
}
export function extensionIssues(data: Registry, page: Draft) {
  return data.items.flatMap(({ manifest: m, enabled }) => {
    if (!enabled || !m.seo) return [];
    const prefix = m.name + " · /" + page.slug + " · ";
    const issues = [];
    if (page.title.length > m.seo.maxTitle)
      issues.push(
        prefix + "Shorten title to " + m.seo.maxTitle + " characters.",
      );
    if (page.document.description.trim().length < m.seo.minDescription)
      issues.push(
        prefix +
          "Expand description to at least " +
          m.seo.minDescription +
          " characters.",
      );
    return issues;
  });
}

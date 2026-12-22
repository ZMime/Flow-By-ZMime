import { z } from "zod";
import { name } from "../core";
import { element, style, type Draft } from "../engine";
const identifier = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
export const choices = z
  .array(name)
  .min(2)
  .max(20)
  .refine(
    (list) => new Set(list).size === list.length,
    "Use distinct choices.",
  );
export const manifest = z
  .strictObject({
    api: z.literal(1),
    id: identifier,
    name,
    version: z.number().int().positive(),
    permissions: z
      .array(
        z.enum([
          "designer.preset",
          "seo.review",
          "designer.component",
          "cms.choice",
          "dashboard.card",
          "publish.check",
          "mcp.review",
          "webhook.release",
        ]),
      )
      .min(1)
      .max(8),
    webhook: z.literal("release.built").optional(),
    component: z
      .strictObject({
        container: z.enum(["section", "article", "aside", "div"]),
        style,
        children: z
          .array(
            z.strictObject({
              tag: z.enum(["h2", "h3", "p"]),
              text: z.string().trim().min(1).max(500),
              style: style.optional(),
            }),
          )
          .min(1)
          .max(10),
      })
      .optional(),
    choice: z.strictObject({ label: name, options: choices }).optional(),
    dashboard: z
      .strictObject({ title: name, text: z.string().trim().min(1).max(500) })
      .optional(),
    publish: z
      .strictObject({
        rule: z.enum(["description", "indexable", "heading", "image-alt"]),
        mode: z.enum(["warn", "block"]),
        minLength: z.number().int().positive().max(320).optional(),
      })
      .optional(),
    mcp: z.literal("review").optional(),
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
      m.permissions.includes("seo.review") === !!m.seo &&
      m.permissions.includes("designer.component") === !!m.component &&
      m.permissions.includes("cms.choice") === !!m.choice &&
      m.permissions.includes("dashboard.card") === !!m.dashboard &&
      m.permissions.includes("publish.check") === !!m.publish &&
      m.permissions.includes("webhook.release") === !!m.webhook &&
      m.permissions.includes("mcp.review") === !!m.mcp &&
      (!m.publish?.minLength || m.publish.rule === "description") &&
      (!m.mcp || !!m.seo || !!m.publish) &&
      new TextEncoder().encode(JSON.stringify(m)).length <= 16384,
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

export function componentBlocks(config: NonNullable<Extension["component"]>) {
  const parent = element(config.container, "", config.style);
  return [
    parent,
    ...config.children.map((child) =>
      element(child.tag, child.text, child.style, parent.id),
    ),
  ];
}
export function publicationIssues(data: Registry, page: Draft) {
  return data.items.flatMap(({ enabled, manifest: m }) => {
    if (!enabled || !m.publish) return [];
    const d = page.document;
    const message = {
      description:
        d.description.trim().length < (m.publish.minLength ?? 1) &&
        "Use at least " +
          (m.publish.minLength ?? 1) +
          " description characters.",
      indexable:
        d.noindex && "Remove the noindex setting or exclude this page.",
      heading:
        !d.blocks.some((b) => b.tag === "h1" && b.text.trim()) &&
        "Add a level-one heading.",
      "image-alt":
        d.blocks.some((b) => b.tag === "img" && !b.text.trim()) &&
        "Supply image descriptions.",
    }[m.publish.rule];
    return message
      ? [
          {
            blocking: m.publish.mode === "block",
            message: m.name + " · /" + page.slug + " · " + message,
          },
        ]
      : [];
  });
}

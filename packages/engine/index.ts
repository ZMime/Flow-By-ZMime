import { motion } from "./motion";
import { z } from "zod";
import { name, type SiteInput } from "../core";
export const tags = [
  "section",
  "div",
  "header",
  "footer",
  "article",
  "aside",
  "nav",
  "details",
  "h1",
  "h2",
  "h3",
  "p",
  "a",
  "img",
  "rich",
  "collection",
  "form",
  "instance",
] as const;
export const containers: readonly string[] = tags.slice(0, 8);
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const size = z.number().int().min(0).max(240);
export const style = z
  .strictObject({
    color: hex,
    backgroundColor: hex,
    fontSize: size.min(10),
    padding: size,
    gap: size,
    margin: size,
    borderRadius: size,
    fontWeight: z.enum(["400", "500", "600", "700", "800"]),
    fontFamily: z.enum(["system-ui", "Georgia", "serif", "monospace"]),
    textAlign: z.enum(["left", "center", "right"]),
    display: z.enum(["block", "grid", "flex", "none"]),
    flexDirection: z.enum(["row", "column"]),
    alignItems: z.enum(["center", "start", "end", "stretch"]),
    justifyContent: z.enum(["center", "start", "end", "space-between"]),
    gridTemplateColumns: z.enum(["1fr", "1fr 1fr", "1fr 1fr 1fr"]),
    maxWidth: z.number().int().min(50).max(2400),
  })
  .partial();
export type Style = z.infer<typeof style>;
const path = z
  .string()
  .max(160)
  .regex(/^([a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*)?$/);
const rich = z.strictObject({
  type: z.literal("doc"),
  content: z
    .array(
      z.strictObject({
        type: z.literal("paragraph"),
        content: z
          .array(
            z.strictObject({
              type: z.literal("text"),
              text: z.string().min(1).max(20000),
              marks: z
                .array(
                  z.strictObject({
                    type: z.enum([
                      "bold",
                      "italic",
                      "strike",
                      "code",
                      "underline",
                    ]),
                  }),
                )
                .max(5)
                .optional(),
            }),
          )
          .max(500)
          .optional(),
      }),
    )
    .max(200),
});
export const fieldTypes = [
  "text",
  "email",
  "tel",
  "textarea",
  "checkbox",
] as const;
export const contact = z.strictObject({
  title: z.string().max(80),
  submit: z.string().max(48),
  success: z.string().max(400),
  redirect: path.optional(),
  consent: z.string().max(320),
  fields: z
    .array(
      z.strictObject({
        label: z.string().max(80),
        type: z.enum(fieldTypes),
        whenChecked: z.number().int().min(0).max(6).optional(),
        required: z.boolean(),
      }),
    )
    .min(1)
    .max(8)
    .refine(
      (fields) =>
        fields.every(
          (f, i) =>
            f.whenChecked === undefined ||
            (f.whenChecked < i &&
              fields[f.whenChecked].type === "checkbox" &&
              fields[f.whenChecked].whenChecked === undefined),
        ),
      "Choose an earlier unconditional checkbox.",
    ),
});
export type Contact = z.infer<typeof contact>;
export function formReady(form: Contact) {
  return (
    [
      form.title,
      form.submit,
      form.success,
      form.consent,
      ...form.fields.map((f) => f.label),
    ].every((v) => v.trim()) &&
    new Set(form.fields.map((f) => f.label.toLowerCase().trim())).size ===
      form.fields.length
  );
}
export const block = z.strictObject({
  id: z.uuid(),
  parent: z.uuid().nullable(),
  tag: z.enum(tags),
  instance: z
    .strictObject({
      component: z.uuid(),
      overrides: z.record(z.uuid(), z.string().max(20000)).optional(),
    })
    .optional(),
  motion: motion.optional(),
  expanded: z.boolean().optional(),
  text: z.string().max(20000),
  href: path.optional(),
  image: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  rich: rich.optional(),
  form: contact.optional(),
  classes: z.array(z.uuid()).max(5).optional(),
  binding: z
    .strictObject({
      collection: z.uuid(),
      fields: z.array(z.number().int().min(0).max(19)).min(1).max(6),
      limit: z.number().int().min(1).max(12),
    })
    .optional(),
  style,
  tablet: style,
  mobile: style,
});
export type Block = z.infer<typeof block>;
export const doc = z
  .strictObject({
    schema: z.literal(1),
    language: z
      .string()
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/)
      .optional(),
    translationKey: z
      .string()
      .regex(/^[a-z0-9-]{1,64}$/)
      .optional(),
    description: z.string().max(320),
    redirects: z
      .array(
        z.strictObject({
          from: path.min(1),
          status: z.union([z.literal(301), z.literal(302)]),
        }),
      )
      .max(10)
      .optional(),
    article: z
      .strictObject({
        contents: z.boolean().optional(),
        featured: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        featuredAlt: z.string().max(300).optional(),
        author: z.string().max(80).optional(),
        category: z.string().max(80).optional(),
        tags: z.array(name).max(12).optional(),
        excerpt: z.string().max(500).optional(),
      })
      .optional(),
    noindex: z.boolean(),
    blocks: z.array(block).max(150),
  })
  .refine((d) => {
    if (d.blocks.filter((b) => b.tag === "collection").length > 4) return false;
    const parents = new Map<string, number>();
    const ids = new Set<string>();
    for (const b of d.blocks) {
      if ((b.tag === "instance") !== !!b.instance) return false;
      if ((b.tag === "form") !== !!b.form) return false;
      const depth = b.parent === null ? 0 : (parents.get(b.parent) ?? 99) + 1;
      if (ids.has(b.id) || depth > 8) return false;
      ids.add(b.id);
      if (containers.includes(b.tag)) parents.set(b.id, depth);
    }
    return true;
  }, "Invalid element tree");
export type Doc = z.infer<typeof doc>;
export const draft = z.strictObject({
  title: name,
  slug: path,
  kind: z.enum(["page", "post"]),
  document: doc,
});
export type Draft = z.infer<typeof draft>;
export type Page = Draft & {
  id: string;
  version: number;
  archived: number;
  updated: number;
};
export type Summary = Omit<Page, "document">;
export type Asset = {
  alt?: string;
  id: string;
  name: string;
  width: number;
  height: number;
  bytes: number;
};
export function element(
  tag: Block["tag"],
  text = "",
  style: Style = {},
  parent: string | null = null,
): Block {
  return {
    id: crypto.randomUUID(),
    parent,
    tag,
    ...(tag === "form"
      ? {
          form: contact.parse({
            title: "Contact us",
            submit: "Send message",
            success: "Thank you. Your message has been received.",
            consent:
              "I agree to the use of my information to respond to this enquiry.",
            fields: [
              { label: "Name", type: "text", required: true },
              { label: "Email", type: "email", required: true },
              { label: "Message", type: "textarea", required: true },
            ],
          }),
        }
      : {}),
    text,
    style,
    tablet: {},
    mobile: {},
  };
}
export function starter(site: SiteInput): Draft {
  const journal = site.template === "Journal";
  const hero = element("section", "", {
    backgroundColor: journal ? "#f6f2e8" : "#ece7ff",
    color: journal ? "#193d34" : "#241857",
    padding: 64,
    fontFamily: journal ? "serif" : "system-ui",
  });
  hero.mobile.padding = 24;
  const title = element(
    "h1",
    site.name,
    { fontSize: 76, fontWeight: "600" },
    hero.id,
  );
  title.mobile.fontSize = 40;
  const blocks =
    site.template === "Blank"
      ? [element("h1", site.name)]
      : [
          hero,
          element(
            "p",
            journal ? "FIELD NOTES   /   01" : "INDEPENDENT STUDIO",
            { fontSize: 13, fontWeight: "600" },
            hero.id,
          ),
          title,
          element(
            "p",
            journal
              ? "Stories and observations from the world around us."
              : "We bring ideas to life through strategy, design and technology.",
            { fontSize: 22, maxWidth: 520 },
            hero.id,
          ),
        ];
  return {
    title: site.name,
    slug: "",
    kind: "page",
    document: {
      schema: 1,
      blocks,
      description: blocks.at(-1)?.text ?? site.name,
      noindex: false,
    },
  };
}
export function tree(blocks: Block[], parent: string | null = null): Block[] {
  return blocks
    .filter((b) => b.parent === parent)
    .flatMap((b) => [b, ...tree(blocks, b.id)]);
}
export function audit(page: Draft) {
  const { blocks, description } = page.document;
  const issues: string[] = [];
  if (!description) issues.push("Add a search description.");
  if (blocks.filter((b) => b.tag === "h1").length !== 1)
    issues.push("Use one main heading.");
  if (blocks.some((b) => b.tag === "img" && !b.text.trim()))
    issues.push("Check alternative text for images.");
  if (blocks.some((b) => b.tag === "img" && !b.image))
    issues.push("Choose an image for each image block.");
  if (blocks.length > 100) issues.push("Consider simplifying the page layout.");
  return issues;
}

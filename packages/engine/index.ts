import { headTags } from "./head";
import { pagePath as path } from "./paths";
import { advanced, dimension } from "./advanced";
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
  "figure",
  "svg",
  "h1",
  "h2",
  "h3",
  "p",
  "a",
  "img",
  "video",
  "audio",
  "ol",
  "ul",
  "table",
  "rich",
  "collection",
  "form",
  "consent",
  "embed",
  "button",
  "instance",
] as const;
export const containers: readonly string[] = [...tags.slice(0, 9), "button"];
export const iconPaths = {
  check: "M4 12l5 5L20 6",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  mail: "M2 5h20v14H2z M2 5l10 8L22 5",
  star: "M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z",
  plus: "M3 12h18M12 3v18",
  menu: "M3 5h18M3 12h18M3 19h18",
  close: "M5 5l14 14M5 19L19 5",
  home: "M2 11l10-9 10 9M5 9v12h14V9",
} as const;
export const icons = Object.keys(iconPaths) as (keyof typeof iconPaths)[];
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const size = z.number().int().min(0).max(240);
export const devices = ["style", "tablet", "landscape", "mobile"] as const;
export const defaultBreakpoints = { tablet: 900, landscape: 740, mobile: 540 };
export const breakpoints = z
  .strictObject({
    tablet: z.number().int().min(600).max(1600),
    landscape: z.number().int().min(420).max(1100),
    mobile: z.number().int().min(320).max(800),
  })
  .refine(
    (v) => v.tablet > v.landscape && v.landscape > v.mobile,
    "Use descending tablet, landscape and phone widths.",
  );
export const style = z
  .strictObject({
    ...advanced,
    color: hex,
    backgroundColor: hex,
    fontSize: size.min(10),
    fluidMin: size.min(10),
    padding: size,
    gap: size,
    margin: size,
    borderRadius: size,
    shadow: size.max(48),
    fontWeight: z.enum(["400", "500", "600", "700", "800"]),
    fontFamily: z.enum(["system-ui", "Georgia", "serif", "monospace"]),
    textAlign: z.enum(["left", "center", "right"]),
    display: z.enum([
      "block",
      "inline",
      "inline-block",
      "inline-flex",
      "grid",
      "flex",
      "none",
    ]),
    flexDirection: z.enum(["row", "column"]),
    alignItems: z.enum(["center", "start", "end", "stretch"]),
    justifyContent: z.enum(["center", "start", "end", "space-between"]),
    gridTemplateColumns: z.enum(["1fr", "1fr 1fr", "1fr 1fr 1fr"]),
    maxWidth: z.union([
      z.number().int().min(50).max(2400),
      dimension.refine((v) => v !== "auto"),
    ]),
  })
  .partial();
export type Style = z.infer<typeof style>;
export const rich = z.strictObject({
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
  "radio",
  "select",
] as const;
export const contact = z.strictObject({
  title: z.string().max(80),
  submit: z.string().max(48),
  success: z.string().max(400),
  redirect: path.optional(),
  turnstile: z.boolean().optional(),
  consent: z.string().max(320),
  fields: z
    .array(
      z
        .strictObject({
          label: z.string().max(80),
          hint: z.string().max(240).optional(),
          purpose: z
            .enum([
              "name",
              "given-name",
              "family-name",
              "organization",
              "postal-code",
            ])
            .optional(),
          type: z.enum(fieldTypes),
          options: z
            .array(
              z
                .string()
                .max(80)
                .regex(/^[^\r\n\0]*$/),
            )
            .max(12)
            .optional(),
          whenChecked: z.number().int().min(0).max(6).optional(),
          required: z.boolean(),
        })
        .refine(
          (f) =>
            (!f.purpose || f.type === "text") &&
            (f.type === "select" || f.type === "radio") ===
              (f.options !== undefined),
        ),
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
    form.fields.every(
      ({ options }) =>
        !options ||
        (options.length >= 2 &&
          options.every((o) => o.trim()) &&
          new Set(options.map((o) => o.trim().toLowerCase())).size ===
            options.length),
    ) &&
    new Set(form.fields.map((f) => f.label.toLowerCase().trim())).size ===
      form.fields.length
  );
}
export const block = z.strictObject({
  id: z.uuid(),
  parent: z.uuid().nullable(),
  tag: z.enum(tags),
  icon: z.enum(icons).optional(),
  mobileCrop: z.boolean().optional(),
  instance: z
    .strictObject({
      component: z.uuid(),
      variant: z.uuid().optional(),
      slots: z.record(z.uuid(), z.uuid()).optional(),
      overrides: z.record(z.uuid(), z.string().max(20000)).optional(),
    })
    .optional(),
  motion: motion.optional(),
  expanded: z.boolean().optional(),
  label: z.string().trim().max(100).optional(),
  widget: z
    .enum(["accordion", "carousel", "slider", "tabs", "dialog", "lightbox"])
    .optional(),
  text: z.string().max(20000),
  href: path.optional(),
  cells: z
    .array(z.array(z.string().max(500)).min(1).max(8))
    .min(2)
    .max(31)
    .refine((rows) => rows.every((r) => r.length === rows[0].length))
    .optional(),
  clip: z
    .string()
    .regex(/^[a-f0-9]{64}\.(mp4|wav)$/)
    .optional(),
  transcript: z.string().max(20000).optional(),
  download: z
    .string()
    .regex(/^[a-f0-9]{64}\.(pdf|txt)$/)
    .optional(),
  fontFile: z
    .string()
    .regex(/^[a-f0-9]{64}\.woff2$/)
    .optional(),
  modernImage: z
    .string()
    .regex(/^[a-f0-9]{64}\.(webp|avif)$/)
    .optional(),
  priority: z.boolean().optional(),
  smallImage: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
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
      translations: z
        .array(
          z.strictObject({
            language: z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/),
            field: z.number().int().min(0).max(19),
            translated: z.number().int().min(0).max(19),
          }),
        )
        .max(60)
        .optional(),
    })
    .refine(
      ({ fields, translations = [] }) =>
        translations.every(
          (t) => fields.includes(t.field) && t.field !== t.translated,
        ) &&
        new Set(translations.map((t) => t.field + "-" + t.language)).size ===
          translations.length,
      "Use one translation per selected field and language.",
    )
    .optional(),
  style,
  tablet: style,
  landscape: style.optional(),
  mobile: style,
});
export type Block = z.infer<typeof block>;
export function faqEntries(blocks: Block[]) {
  return blocks.flatMap((b) => {
    if (b.tag !== "details" || !b.text.trim()) return [];
    const answer = blocks
      .filter((c) => c.parent === b.id && c.tag === "p")
      .map((c) => c.text.trim())
      .filter(Boolean)
      .join(" ");
    return answer
      ? [
          {
            "@type": "Question",
            name: b.text.trim(),
            acceptedAnswer: { "@type": "Answer", text: answer },
          },
        ]
      : [];
  });
}
export const doc = z
  .strictObject({
    schema: z.literal(1),
    breakpoints: breakpoints.optional(),
    language: z
      .string()
      .regex(/^[a-z]{2}(-[A-Z]{2})?$/)
      .optional(),
    translationKey: z
      .string()
      .regex(/^[a-z0-9-]{1,64}$/)
      .optional(),
    description: z.string().max(320),
    search: z
      .strictObject({
        title: z.string().trim().min(1).max(120).optional(),
        head: headTags.optional(),
        socialTitle: z.string().trim().min(1).max(120).optional(),
        socialDescription: z.string().trim().min(1).max(320).optional(),
        breadcrumbs: z.boolean().optional(),
        canonical: path.optional(),
        nofollow: z.boolean().optional(),
        nosnippet: z.boolean().optional(),
        noimageindex: z.boolean().optional(),
        icon: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
        date: z.iso.date().optional(),
        venue: z.string().trim().min(1).max(160).optional(),
        schema: z
          .enum([
            "WebSite",
            "WebPage",
            "Organization",
            "LocalBusiness",
            "Person",
            "Product",
            "Service",
            "Article",
            "Event",
            "FAQPage",
          ])
          .optional(),
      })
      .optional(),
    notFound: z.boolean().optional(),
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
      if (b.icon !== undefined && b.tag !== "svg") return false;
      if ((b.modernImage || b.priority) && (b.tag !== "img" || !b.image))
        return false;
      if (b.modernImage && b.smallImage) return false;
      if (b.mobileCrop && !b.smallImage) return false;
      if (
        b.smallImage &&
        (b.tag !== "img" || !b.image || b.smallImage === b.image)
      )
        return false;
      if (
        (b.clip !== undefined || b.transcript !== undefined) &&
        b.tag !== "video" &&
        b.tag !== "audio"
      )
        return false;
      if (b.clip && !b.clip.endsWith(b.tag === "audio" ? ".wav" : ".mp4"))
        return false;
      if ((b.tag === "table") !== !!b.cells) return false;
      if (b.widget && !["section", "div"].includes(b.tag)) return false;
      if (b.download && (b.tag !== "a" || b.href !== undefined)) return false;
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
    ...(tag === "table"
      ? {
          cells: [
            ["Column 1", "Column 2"],
            ["", ""],
          ],
        }
      : {}),
    ...(tag === "form"
      ? {
          form: contact.parse({
            title: "Contact us",
            submit: "Send message",
            success: "Thank you. Your message has been received.",
            consent:
              "I agree to the use of my information to respond to this enquiry.",
            fields: [
              { label: "Name", type: "text", purpose: "name", required: true },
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
const layouts = {
  Business: [
    "#153e34",
    "#dcf5df",
    "OPERATIONS CONSULTING",
    "We help growing teams plan their next stage.",
    "Planning",
    "Map costs, staffing and delivery dates before committing to a new project.",
    "Operations",
    "Give every handoff an owner and a clear deadline.",
  ],
  Agency: [
    "#241341",
    "#ffd6ba",
    "DIGITAL AGENCY",
    "We build identities and websites for independent brands.",
    "01  /  Identity",
    "Naming, lettering and a visual language that works from packaging to storefront.",
    "02  /  Digital",
    "Accessible storefronts and editorial sites built around your customers.",
  ],
  SaaS: [
    "#0d2456",
    "#c4efff",
    "PROJECT SOFTWARE",
    "Plan a launch without losing track of the details.",
    "One shared timeline",
    "See milestones, dependencies and review dates in the same view.",
    "A quieter inbox",
    "Collect decisions next to the work and send one weekly digest.",
  ],
  Blog: [
    "#49282b",
    "#ffe4df",
    "A PERSONAL BLOG",
    "Notes from a kitchen overlooking the allotments.",
    "April  /  First shoots",
    "The peas came up overnight. I spent the morning tying a loose net between hazel sticks.",
    "March  /  Seed exchange",
    "I traded a handful of calendula seeds for three varieties of climbing beans.",
  ],
  News: [
    "#121d31",
    "#eff1f8",
    "CITY DESK    •    MORNING EDITION",
    "Local reporting on transport, housing and public space.",
    "Transport",
    "The proposed river crossing would give cyclists a direct route to the station.",
    "Community",
    "Library volunteers are collecting memories of the old market square.",
  ],
  Portfolio: [
    "#221e1b",
    "#e6ded3",
    "SELECTED PHOTOGRAPHY",
    "A study of light and landscape along the coast.",
    "01    Salt flats",
    "A series of early morning photographs from the tidal pools.",
    "02    Night ferry",
    "Deck lights, passing ships and portraits of the overnight crew.",
  ],
  Local: [
    "#422b10",
    "#ffeaac",
    "NEIGHBOURHOOD BAKERY",
    "Fresh bread, coffee and a sunny table by the window.",
    "On the counter",
    "Rye sourdough, cardamom buns and savoury pastries baked each morning.",
    "Visit the bakery",
    "Tuesday to Sunday, from 8 am until the last loaf sells.",
  ],
  Services: [
    "#142f49",
    "#cfe4eb",
    "PROFESSIONAL SERVICES",
    "Practical accounting support for small businesses.",
    "Monthly bookkeeping",
    "Reconcile payments and review a clear summary of income and costs.",
    "Year-end accounts",
    "Prepare records for filing and plan for upcoming tax payments.",
  ],
  Product: [
    "#252b16",
    "#e0edb5",
    "THE FIELD BAG",
    "A small canvas bag for the things you reach for every day.",
    "Made to last",
    "A double-layer base and replaceable hardware make everyday repairs simple.",
    "Inside the bag",
    "A padded divider separates your camera from a notebook and keys.",
  ],
  Soon: [
    "#342057",
    "#eadfff",
    "COMING SOON",
    "Our new space opens this autumn.",
    "Opening weekend",
    "Meet the makers and explore the first collection.",
    "What comes next",
    "We’ll share workshop dates and booking details here.",
  ],
} as const;
export function starter(site: SiteInput): Draft {
  const key = site.template;
  if (key !== "Studio" && key !== "Journal" && key !== "Blank") {
    const [ink, paper, label, intro, first, body, second, note] = layouts[key];
    const editorial = ["News", "Blog", "Portfolio", "Local"].includes(key);
    const dark = ["Soon", "Product", "Agency", "SaaS"].includes(key);
    const fontFamily = editorial ? "Georgia" : "system-ui";
    const hero = element("section", "", {
      backgroundColor: dark ? ink : paper,
      color: dark ? paper : ink,
      padding: 64,
      fontFamily,
      textAlign: key === "Soon" ? "center" : "left",
    });
    hero.mobile.padding = 24;
    const title = element(
      "h1",
      site.name,
      { fontSize: editorial ? 72 : 64, fontWeight: editorial ? "400" : "700" },
      hero.id,
    );
    title.mobile.fontSize = 36;
    const grid = element("div", "", {
      display: "grid",
      gridTemplateColumns: key === "Blog" ? "1fr" : "1fr 1fr",
      gap: 18,
      padding: 32,
      color: ink,
      backgroundColor: "#ffffff",
      fontFamily,
    });
    grid.mobile = { gridTemplateColumns: "1fr", padding: 12 };
    const blocks = [
      hero,
      element("p", label, { fontFamily: "monospace", fontSize: 14 }, hero.id),
      title,
      element("p", intro, { fontSize: 24 }, hero.id),
      grid,
    ];
    for (const [heading, copy] of [
      [first, body],
      [second, note],
    ] as const) {
      const panel = element(
        "section",
        "",
        {
          padding: 24,
          ...(editorial ? {} : { backgroundColor: paper, borderRadius: 16 }),
        },
        grid.id,
      );
      blocks.push(
        panel,
        element("h2", heading, { fontSize: 28 }, panel.id),
        element("p", copy, { fontSize: 18 }, panel.id),
      );
    }
    return {
      title: site.name,
      slug: "",
      kind: "page",
      document: { schema: 1, blocks, description: intro, noindex: false },
    };
  }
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
export function accessibilityIssues(page: Draft) {
  const { blocks } = page.document;
  const issues: string[] = [];
  if (blocks.some((b) => b.tag === "a" && !b.text.trim()))
    issues.push("Give each link a descriptive name.");
  const headings = tree(blocks).filter((b) =>
    ["h1", "h2", "h3"].includes(b.tag),
  );
  if (
    headings.some(
      (b, i) => Number(b.tag[1]) > 1 + Number(headings[i - 1]?.tag[1] ?? 0),
    )
  )
    issues.push("Avoid skipping heading levels.");
  if (headings.some((b) => !b.text.trim()))
    issues.push("Give every heading a name.");
  if (
    blocks.some(
      (b) => ["video", "audio"].includes(b.tag) && !b.transcript?.trim(),
    )
  )
    issues.push("Provide transcripts for audio and video.");
  if (blocks.filter((b) => b.tag === "h1").length !== 1)
    issues.push("Use one main heading.");
  if (blocks.some((b) => b.tag === "img" && !b.text.trim()))
    issues.push("Check alternative text for images.");
  if (blocks.some((b) => b.tag === "img" && !b.image))
    issues.push("Choose an image for each image block.");
  if (
    blocks.some(
      (b) => ["video", "audio"].includes(b.tag) && (!b.clip || !b.text.trim()),
    )
  )
    issues.push("Choose a hosted clip and name each video or audio element.");
  return issues;
}
export function audit(page: Draft) {
  const { blocks, description } = page.document;
  const issues = accessibilityIssues(page);
  if (!description) issues.push("Add a search description.");
  if (blocks.length > 100) issues.push("Consider simplifying the page layout.");
  return issues;
}

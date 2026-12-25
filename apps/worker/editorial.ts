import { copyPageAccess } from "./pageAccess";
import { optimizePNG } from "./optimize";
import { listAssets, editAsset, storeImage } from "./content";
import { hashBytes } from "./releases";
import { snapshot } from "./publishing";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { name } from "../../packages/core";
import { draft, element, tree, type Draft } from "../../packages/engine";
import { componentTree, instantiate } from "../../packages/engine/design";
import {
  formerPaths,
  checkAssets,
  readPage,
  savePage,
  openDraftWrite,
  replayDraft,
  draftReceiptStatements,
  type DraftReceipt,
} from "./content";
import { login, query, type C } from "./service";
import type { Permit, Output } from "./workflows";

const id = z.uuid(),
  version = z.number().int().positive();
const basic = {
  site: id,
  page: id,
  version,
  dryRun: z.boolean().default(true),
  confirm: z.boolean().default(false),
};
const shared = { ...basic, request: id.optional() };
const common = z.strictObject(shared);
type Edit = z.infer<typeof common>;
const slug = draft.shape.slug;
export function editorialTools(
  c: C,
  server: McpServer,
  permit: Permit,
  output: Output,
) {
  server.registerTool(
    "apply_document_patch",
    {
      description:
        "Apply up to 20 text and alt-text replacements as one draft revision. Supply the exact previous value for each block.",
      inputSchema: z.strictObject({
        ...shared,
        changes: z
          .array(
            z.strictObject({
              element: id,
              previous: z.string().max(2000),
              text: z.string().max(2000),
            }),
          )
          .min(1)
          .max(20),
      }),
    },
    async (input) => {
      const { d, prior, receipt } = await load(input, "apply_document_patch");
      if (prior) return output({ ...prior, saved: true });
      const seen = new Set<string>();
      for (const change of input.changes) {
        const b = d.document.blocks.find((b) => b.id === change.element);
        if (
          !b ||
          seen.has(b.id) ||
          ["rich", "instance", "form", "collection"].includes(b.tag) ||
          b.text !== change.previous
        )
          throw Error("Use distinct plain elements and their current text.");
        seen.add(b.id);
        b.text = change.text;
      }
      return save(receipt, input, d, {
        affected: seen.size,
        elements: [...seen],
      });
    },
  );
  server.registerTool(
    "create_preview",
    {
      description:
        "Compile a private page to untrusted HTML in memory. Request subsequent chunks using the returned digest and offset. Never publishes or creates a public URL.",
      annotations: { readOnlyHint: true },
      inputSchema: z.strictObject({
        site: id,
        page: id,
        offset: z.number().int().nonnegative().default(0),
        digest: z.string().length(64).optional(),
      }),
    },
    async (input) => {
      const s = await permit(input.site, "create_preview", "read");
      const { pages, files } = await snapshot(c, s, input.page);
      const page = pages.find((p) => p.id === input.page);
      if (!page) throw Error("Page unavailable.");
      const html = files.get("pages/" + (page.slug || "_home") + ".html");
      if (!html) throw Error("Preview unavailable.");
      const digest = hashBytes(html);
      if ((input.offset || input.digest) && input.digest !== digest)
        throw Error("Restart preview with the latest draft.");
      if (input.offset >= html.length) throw Error("Offset outside preview.");
      const end = input.offset + 9000;
      return output({
        version: page.version,
        digest,
        html: html.slice(input.offset, end),
        next: end < html.length ? end : null,
      });
    },
  );
  async function load(input: Edit, tool: string) {
    const { grant } = await permit(input.site, tool, "editorial");
    const {
      current: p,
      receipt,
      prior,
    } = await openDraftWrite(c, grant, tool, input);
    if (prior) return { prior };
    if (
      p.version !== input.version ||
      (p.archived && tool !== "restore_page_version")
    )
      throw Error("Review the current draft first.");
    if (!input.dryRun && !input.confirm)
      throw Error("Review the preview and confirm the edit before saving.");
    return {
      receipt,
      grant,
      d: draft.parse({
        kind: p.kind,
        title: p.title,
        slug: p.slug,
        document: p.document,
      }),
    };
  }
  async function save(
    receipt: DraftReceipt | undefined,
    input: Edit,
    d: Draft,
    summary: object,
    archived = false,
  ) {
    const checked = draft.parse(d);
    if (input.dryRun) {
      await checkAssets(c, input.site, checked.document);
      return output({ ...summary, saved: false, version: input.version });
    }
    const result = await savePage(
      c,
      input.site,
      input.page,
      {
        ...checked,
        archived,
        version: input.version,
      },
      undefined,
      receipt
        ? {
            ...receipt,
            element:
              "element" in summary ? id.parse(summary.element) : undefined,
            copy:
              "copy" in summary ? id.optional().parse(summary.copy) : undefined,
          }
        : undefined,
    );
    return output(
      receipt
        ? { ...result, saved: true }
        : { ...result, ...summary, saved: true },
    );
  }
  server.registerTool(
    "duplicate_page",
    {
      description:
        "Copy an active draft with a new UUID, title and path. Omits redirects and translation group.",
      inputSchema: z.strictObject({
        ...shared,
        copy: id,
        title: name,
        slug: slug.min(1),
      }),
    },
    async (input) => {
      const { d, prior, receipt, grant } = await load(input, "duplicate_page");
      const result = () =>
        output({
          saved: !input.dryRun,
          page: input.copy,
          title: input.title,
          slug: input.slug,
        });
      if (prior) return result();
      if (d.kind === "post" && !input.slug.startsWith("blog/"))
        throw Error("Use a blog/ path.");
      const document = {
        ...d.document,
        redirects: [],
        translationKey: undefined,
      };
      await checkAssets(c, input.site, document);
      const conflict = await query(
        c,
        "SELECT 1 FROM pages WHERE site=? AND (id=? OR slug=?)",
        input.site,
        input.copy,
        input.slug,
      ).first();
      if (conflict) {
        if (receipt && (await replayDraft(c, receipt))) return result();
        throw Error("Choose an unused path and ID.");
      }
      if (!input.dryRun) {
        const [saved] = await c.env.DB.batch([
          query(
            c,
            `INSERT INTO pages(site,id,title,slug,kind,document,author,updated)
 SELECT site,?,?,?,kind,?,?,? FROM pages WHERE site=? AND id=? AND version=? AND archived=0
 AND EXISTS(SELECT 1 FROM mcp_connections m JOIN sites s ON m.site=s.id
 JOIN workspace_members w ON w.workspace=s.workspace AND w.user=m.user
 WHERE m.site=pages.site AND m.id=? AND m.user=? AND s.archived=0 AND w.role IN ('owner','admin'))
 AND NOT EXISTS(SELECT 1 FROM mcp_draft_writes WHERE connection=? AND request=?)
 ON CONFLICT DO NOTHING`,
            input.copy,
            input.title,
            input.slug,
            JSON.stringify(document),
            login(c).id,
            Date.now(),
            input.site,
            input.page,
            input.version,
            grant,
            login(c).id,
            grant,
            receipt?.request ?? null,
          ),
          ...(receipt
            ? draftReceiptStatements(c, input.site, input.copy, 1, {
                ...receipt,
                copy: input.copy,
              })
            : []),
          copyPageAccess(c, input.site, input.page, input.copy),
        ]);
        if (
          !saved.meta.changes &&
          !(receipt && (await replayDraft(c, receipt)))
        )
          throw Error(
            "Reload the source and check the destination path and ID.",
          );
      }
      return result();
    },
  );
  server.registerTool(
    "archive_page",
    {
      description:
        "Archive a non-home draft. Does not change the current public release.",
      annotations: { destructiveHint: true },
      inputSchema: z.strictObject(shared),
    },
    async (input) => {
      const { d, prior, receipt } = await load(input, "archive_page");
      if (prior) return output({ ...prior, saved: true });
      if (!d.slug) throw Error("The home page cannot be archived.");
      return save(
        receipt,
        input,
        d,
        { title: d.title, slug: d.slug, archived: true },
        true,
      );
    },
  );
  server.registerTool(
    "restore_page_version",
    {
      description:
        "Restore a saved draft revision as a new active revision. Also unarchives.",
      annotations: { destructiveHint: true },
      inputSchema: z.strictObject({ ...shared, revision: version }),
    },
    async (input) => {
      const { d, prior, receipt } = await load(input, "restore_page_version");
      if (prior) return output({ ...prior, saved: true });
      const row = await query(
        c,
        "SELECT title,slug,document FROM page_versions WHERE site=? AND page=? AND version=?",
        input.site,
        input.page,
        input.revision,
      ).first<{ title: string; slug: string; document: string }>();
      if (!row || (!d.slug && row.slug)) throw Error("Revision unavailable.");
      return save(
        receipt,
        input,
        { ...row, document: JSON.parse(row.document), kind: d.kind },
        { title: row.title, slug: row.slug, revision: input.revision },
      );
    },
  );
  for (const tool of ["update_page", "update_post"] as const) {
    server.registerTool(
      tool,
      {
        description:
          "Edit a draft title and optional non-home path. Review internal links before publishing.",
        inputSchema: z.strictObject({
          ...shared,
          title: name,
          slug: slug.optional(),
        }),
      },
      async (input) => {
        const { d, prior, receipt } = await load(input, tool);
        if (prior) return output({ ...prior, saved: true });
        const path = input.slug ?? d.slug;
        if (
          (tool === "update_post") !== (d.kind === "post") ||
          !path !== !d.slug ||
          (d.kind === "post" && !path.startsWith("blog/"))
        )
          throw Error("Check draft type and path.");
        if (
          path !== d.slug &&
          (await query(
            c,
            "SELECT 1 FROM pages WHERE site=? AND slug=?",
            input.site,
            path,
          ).first())
        )
          throw Error("Path already taken.");
        return save(
          receipt,
          input,
          { ...d, title: input.title, slug: path },
          {
            previous: { title: d.title, slug: d.slug },
            title: input.title,
            slug: path,
          },
        );
      },
    );
  }
  for (const tool of ["manage_categories", "manage_tags"] as const) {
    server.registerTool(
      tool,
      {
        description:
          "Replace a post's category or tag list. Supply an empty list to clear.",
        inputSchema: z.strictObject({
          ...shared,
          values: z.array(name).max(tool === "manage_tags" ? 12 : 1),
        }),
      },
      async (input) => {
        const { d, prior, receipt } = await load(input, tool);
        if (prior) return output({ ...prior, saved: true });
        if (d.kind !== "post") throw Error("Choose a post.");
        const a = d.document.article ?? {};
        const field = tool === "manage_tags" ? "tags" : "category";
        const next = field === "tags" ? input.values : input.values[0];
        d.document.article = { ...a, [field]: next };
        return save(receipt, input, d, { field, previous: a[field], next });
      },
    );
  }
  server.registerTool(
    "create_element",
    {
      description: "Append a simple draft element to the root or a container.",
      inputSchema: z.strictObject({
        ...shared,
        parent: id.optional(),
        tag: z.enum(["section", "div", "h2", "h3", "p", "aside"]),
        text: z.string().max(2000).default(""),
      }),
    },
    async (input) => {
      const { d, prior, receipt } = await load(input, "create_element");
      if (prior) return output({ ...prior, saved: true });
      const b = element(input.tag, input.text, {}, input.parent ?? null);
      d.document.blocks.push(b);
      return save(receipt, input, d, {
        element: b.id,
        tag: b.tag,
        text: b.text,
      });
    },
  );
  for (const tool of [
    "move_element",
    "duplicate_element",
    "remove_element",
  ] as const) {
    server.registerTool(
      tool,
      {
        description:
          tool === "move_element"
            ? "Move a subtree before another sibling."
            : "Duplicate or remove the selected subtree.",
        annotations: { destructiveHint: tool === "remove_element" },
        inputSchema: z.strictObject({
          ...shared,
          element: id,
          before: tool === "move_element" ? id : id.optional(),
        }),
      },
      async (input) => {
        const { d, prior, receipt } = await load(input, tool);
        if (prior) return output({ ...prior, saved: true });
        const nodes = tree(d.document.blocks);
        const root = nodes.find((b) => b.id === input.element);
        if (!root) throw Error("Element unavailable.");
        const subtree = componentTree(nodes, root);
        const ids = new Set(subtree.map((n) => n.id));
        const rest = nodes.filter((b) => !ids.has(b.id));
        let copy: string | undefined;
        if (tool === "move_element") {
          const target = rest.find((b) => b.id === input.before);
          if (!target || target.parent !== root.parent)
            throw Error("Select another sibling.");
          rest.splice(rest.indexOf(target), 0, root, ...subtree.slice(1));
          d.document.blocks = rest;
        } else if (tool === "duplicate_element") {
          const clones = instantiate(subtree, root.parent);
          copy = clones[0].id;
          nodes.splice(nodes.indexOf(root) + subtree.length, 0, ...clones);
          d.document.blocks = nodes;
        } else d.document.blocks = rest;
        return save(receipt, input, d, {
          element: root.id,
          copy,
          affected: ids.size,
        });
      },
    );
  }
  for (const tool of ["list_assets", "find_unused_assets"] as const) {
    server.registerTool(
      tool,
      {
        description:
          "List image metadata and counts in active drafts, components and collection records. Other releases and revisions may still reference these images.",
        inputSchema: z.strictObject({
          site: id,
          offset: z.number().int().nonnegative().default(0),
          limit: z.number().int().min(1).max(30).default(30),
        }),
      },
      async (input) => {
        await permit(input.site, tool, "read");
        const rows = (await listAssets(c, input.site)).filter(
          (r) =>
            tool === "list_assets" ||
            (!r.drafts && !r.components && !r.records),
        );
        return output({
          total: rows.length,
          assets: rows.slice(input.offset, input.offset + input.limit),
          next:
            input.offset + input.limit < rows.length
              ? input.offset + input.limit
              : null,
        });
      },
    );
  }
  server.registerTool(
    "optimize_asset",
    {
      description:
        "Losslessly recompress a saved 8-bit PNG. Preview first, then confirm to add the smaller variant. Draft links and the original remain unchanged.",
      inputSchema: z.strictObject({ ...write, asset: mediaId }),
    },
    async (input) => {
      const s = await permit(input.site, "optimize_asset", "editorial");
      confirmUpload(input);
      const row = await query(
        c,
        "SELECT name FROM assets WHERE site=? AND id=?",
        s.id,
        input.asset,
      ).first<{ name: string }>();
      if (!row) throw Error("Image unavailable.");
      const object = await c.env.BUCKET.get(
        "sites/" + s.id + "/media/" + input.asset,
      );
      if (!object || object.size > 172500) throw Error("Image unavailable.");
      const bytes = Buffer.from(await object.arrayBuffer());
      if (hashBytes(bytes) !== input.asset)
        throw Error("Asset integrity check failed.");
      const result = optimizePNG(bytes);
      const changed = result.length < bytes.length;
      const id = changed
        ? await storeImage(
            c,
            s,
            {
              name:
                row.name.replace(/\.png$/i, "").slice(0, 66) + "-optimized.png",
              base64: result.toString("base64"),
            },
            input.dryRun,
          )
        : input.asset;
      return output({
        id,
        original: input.asset,
        before: bytes.length,
        after: result.length,
        saved: changed && !input.dryRun,
      });
    },
  );
  server.registerTool(
    "upload_asset",
    {
      description:
        "Validate and store a PNG by content hash. Review the hash before confirming.",
      inputSchema: z.strictObject({
        ...write,
        name,
        base64: z.base64().max(230000),
      }),
    },
    async (input) => {
      const s = await permit(input.site, "upload_asset", "editorial");
      confirmUpload(input);
      return output({
        id: await storeImage(c, s, input, input.dryRun),
        saved: !input.dryRun,
      });
    },
  );
  server.registerTool(
    "update_asset_metadata",
    {
      description:
        "Change an image folder and default alt text. Existing blocks retain their own alt text.",
      inputSchema: z.strictObject({
        ...write,
        asset: mediaId,
        version: z.number().int().nonnegative(),
        folder: z.string().trim().max(64),
        alt: z.string().trim().max(300),
      }),
    },
    async (input) => {
      await permit(input.site, "update_asset_metadata", "editorial");
      confirmUpload(input);
      const prev = (await listAssets(c, input.site)).find(
        (row) => row.id === input.asset,
      );
      if (!prev || prev.version !== input.version)
        throw Error("Reload image details.");
      const result = input.dryRun
        ? {}
        : await editAsset(
            c,
            input.site,
            input.asset,
            input.version,
            input.folder,
            input.alt,
          );
      return output({
        ...result,
        saved: !input.dryRun,
        previous: { folder: prev.folder, alt: prev.alt },
        folder: input.folder,
        alt: input.alt,
      });
    },
  );
  server.registerTool(
    "suggest_redirects",
    {
      description: "Find unused former paths from a page's revision history.",
      inputSchema: z.strictObject({ site: id, page: id }),
    },
    async (input) => {
      await permit(input.site, "suggest_redirects", "read");
      const current = await readPage(c, input.site, input.page);
      if (current.archived) throw Error("Choose an active page.");
      return output({
        version: current.version,
        to: current.slug,
        suggestions: await formerPaths(c, input.site, input.page),
      });
    },
  );
  server.registerTool(
    "create_redirect",
    {
      description:
        "Append a relative former path to a draft. Review the full site before publishing.",
      inputSchema: z.strictObject({
        ...shared,
        from: slug.min(1),
        status: z.union([z.literal(301), z.literal(302)]),
      }),
    },
    async (input) => {
      const { d, prior, receipt } = await load(input, "create_redirect");
      if (prior) return output({ ...prior, saved: true });
      if (
        await query(
          c,
          `SELECT 1 FROM pages p LEFT JOIN json_each(p.document,'$.redirects') r ON 1=1 WHERE p.site=? AND p.archived=0 AND (p.slug=? OR json_extract(r.value,'$.from')=?)`,
          input.site,
          input.from,
          input.from,
        ).first()
      )
        throw Error("Source path already in use.");
      const rule = { from: input.from, status: input.status };
      d.document.redirects = [...(d.document.redirects ?? []), rule];
      return save(receipt, input, d, { ...rule, to: d.slug });
    },
  );
  server.registerTool(
    "validate_structured_data",
    {
      description:
        "Compile the site and check generated JSON-LD fields. No external search engine validation.",
      inputSchema: z.strictObject({ site: id, page: id }),
    },
    async (input) => {
      const s = await permit(input.site, "validate_structured_data", "read");
      const { files, pages } = await snapshot(c, s);
      const page = pages.find((p) => p.id === input.page);
      if (!page) throw Error("Page unavailable.");
      const html = files.get("pages/" + (page.slug || "_home") + ".html");
      const entries = Array.from(
        (html ?? "").matchAll(
          /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        ),
        (m) => JSON.parse(m[1]),
      );
      const expected =
        page.kind === "post" ? "BlogPosting" : page.document.search?.schema;
      if (!entries.length)
        return output({ present: false, expected: !!expected });
      const common = z.object({
        "@context": z.literal("https://schema.org"),
        url: z.url(),
        description: z.string(),
      });
      const primary =
        page.kind === "post"
          ? common.extend({
              "@type": z.literal("BlogPosting"),
              headline: z.literal(page.title),
              author: z
                .object({ "@type": z.literal("Person"), name: z.string() })
                .optional(),
            })
          : common.extend({
              "@type": z.literal(expected ?? "none"),
              ...(expected === "Event"
                ? {
                    startDate: z.iso.date(),
                    location: z.object({
                      "@type": z.literal("Place"),
                      name: z.string().min(1),
                    }),
                  }
                : {}),
              ...(expected === "FAQPage"
                ? {
                    mainEntity: z
                      .array(
                        z.object({
                          "@type": z.literal("Question"),
                          name: z.string().min(1),
                          acceptedAnswer: z.object({
                            "@type": z.literal("Answer"),
                            text: z.string().min(1),
                          }),
                        }),
                      )
                      .min(1),
                  }
                : {}),
              name: z.literal(page.title),
            });
      const trail = z.object({
        "@context": z.literal("https://schema.org"),
        "@type": z.literal("BreadcrumbList"),
        itemListElement: z
          .array(
            z.object({
              "@type": z.literal("ListItem"),
              position: z.number().int().positive(),
              item: z.url(),
              name: z.string(),
            }),
          )
          .min(2),
      });
      const issues = entries.flatMap(
        (item) =>
          (item["@type"] === "BreadcrumbList" ? trail : primary).safeParse(item)
            .error?.issues ?? [],
      );
      return output({
        present: true,
        valid:
          !issues.length &&
          (!expected || entries.some((item) => item["@type"] === expected)),
        issues,
        types: entries.map((item) => item["@type"]),
      });
    },
  );
}
const mediaId = z.string().regex(/^[a-f0-9]{64}$/);
const write = { site: id, dryRun: shared.dryRun, confirm: shared.confirm };
function confirmUpload(input: { dryRun: boolean; confirm: boolean }) {
  if (!input.dryRun && !input.confirm)
    throw Error("Review the preview and confirm first.");
}

import { manifestFor, compareManifests } from "./releases";
import { provision } from "./provision";
import { domainStatus } from "./domains";
import { publicationTools } from "./publicationTools";
import { editorialTools } from "./editorial";
import { collectionTools } from "./collectionTools";
import { libraryWorkflows } from "./libraryWorkflows";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { metrics } from "./analytics";
import { snapshot } from "./publishing";
import { digest } from "../../packages/auth";
import { name, type Site } from "../../packages/core";
import { draft, element, doc } from "../../packages/engine";
import {
  siteUsage,
  insertPage,
  readPage,
  savePage,
  openDraftWrite,
  checkAssets,
} from "./content";
import { query, login, type C } from "./service";
export type Capability =
  | "export"
  | "provision"
  | "publication"
  | "editorial"
  | "collections"
  | "library"
  | "author"
  | "analytics"
  | "read"
  | "edit"
  | "design";
export type Permit = (
  site: string,
  action: string,
  permission: Capability,
) => Promise<Site & { grant: string }>;
export type Output = (
  v: unknown,
  pagination?: { offset: number; limit: number },
) => {
  content: { type: "text"; text: string }[];
};
export function workflows(
  c: C,
  server: McpServer,
  permit: Permit,
  output: Output,
) {
  provision(c, server, permit, output);
  publicationTools(c, server, permit, output);
  editorialTools(c, server, permit, output);
  collectionTools(c, server, permit, output);
  for (const tool of [
    "list_domains",
    "get_domain_status",
    "diagnose_domain",
    "list_releases",
  ] as const) {
    server.registerTool(
      tool,
      {
        description:
          tool === "list_releases"
            ? "Read release summaries in descending order. Continue with pagination.next as offset."
            : "Inspect configured hostnames and canonical URL. DNS and TLS require separate verification.",
        annotations: { readOnlyHint: true },
        inputSchema: z.strictObject({
          site: z.uuid(),
          offset: z.number().int().nonnegative().max(2147483647).default(0),
          limit: z.number().int().min(1).max(50).default(50),
        }),
      },
      async ({ site, offset, limit }) => {
        await permit(site, tool, "read");
        if (tool === "list_releases")
          return output(
            (
              await query(
                c,
                "SELECT id,created,files,bytes,base FROM releases WHERE site=? ORDER BY created DESC,id LIMIT ? OFFSET ?",
                site,
                limit + 1,
                offset,
              ).all()
            ).results,
            { offset, limit },
          );
        const data = await domainStatus(c, site);
        if (tool === "list_domains")
          return output(data.names.slice(offset, offset + limit + 1), {
            offset,
            limit,
          });
        if (offset !== 0 || limit !== 50)
          throw Error("Use list_domains for pagination.");
        return output(
          tool === "diagnose_domain"
            ? {
                expected: data.expected,
                checks: data.checks,
                dns: null,
                tls: null,
              }
            : data,
        );
      },
    );
  }
  server.registerTool(
    "compare_releases",
    {
      description:
        "Compare two stored releases of the same site. Returns page, redirect, shared input and file changes from the first release to the second.",
      annotations: { readOnlyHint: true },
      inputSchema: z.strictObject({
        site: z.uuid(),
        from: z.uuid(),
        to: z.uuid(),
        offset: z.number().int().nonnegative().default(0),
      }),
    },
    async ({ site, from, to, offset }) => {
      await permit(site, "compare_releases", "read");
      const [before, after] = await Promise.all([
        manifestFor(c.env, site, from),
        manifestFor(c.env, site, to),
      ]);
      if (!before || !after)
        throw Error("No comparison data for these releases.");
      const changes = compareManifests(before, after);
      return output({
        changes: changes.slice(offset, offset + 25),
        next: offset + 25 < changes.length ? offset + 25 : null,
      });
    },
  );
  libraryWorkflows(c, server, permit, output);
  server.registerTool(
    "get_site_usage",
    {
      description:
        "Read site file sizes and backup date. Requires analytics access.",
      inputSchema: z.strictObject({ site: z.uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ site }) => {
      await permit(site, "get_site_usage", "analytics");
      return output(await siteUsage(c, site));
    },
  );
  server.registerTool(
    "get_site",
    {
      description:
        "Read the granted website name, default language, kind and timezone.",
      inputSchema: z.strictObject({ site: z.uuid() }),
      annotations: { readOnlyHint: true },
    },
    async ({ site }) => {
      const { name, locale, kind, timezone } = await permit(
        site,
        "get_site",
        "read",
      );
      return output({ site, name, locale, kind, timezone });
    },
  );
  const performanceTools = {
    inspect_page_weight:
      "Read one draft's compiled HTML bytes and unique image bytes. Supply a page ID.",
    get_performance_report:
      "Estimate static sizes across active drafts. No field measurements.",
    audit_performance:
      "Find pages over the workspace budget or with static performance and accessibility warnings.",
    suggest_optimizations:
      "Suggest changes for the largest over-budget draft pages.",
  };
  for (const [tool, description] of Object.entries(performanceTools)) {
    server.registerTool(
      tool,
      {
        description,
        inputSchema: z.strictObject({
          site: z.uuid(),
          page: tool === "inspect_page_weight" ? z.uuid() : z.uuid().optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ site, page }) => {
        const s = await permit(site, tool, "read");
        const { report } = await snapshot(c, s);
        const entries = report.weights
          .filter((w) => !page || w.page === page)
          .sort((a, b) => b.total - a.total);
        if (!entries.length) throw Error("Active draft unavailable.");
        const over = entries.filter((w) => w.overBudget);
        return output({
          basis:
            "Uncompressed HTML and unique images, hosted fonts and full clips per page",
          budget: report.guard.budget,
          strict: report.guard.strict,
          releaseBlocked: report.blocked,
          fieldMetrics: null,
          checked: entries.length,
          overBudget: over.length,
          pages:
            tool === "audit_performance"
              ? entries.filter(
                  (w) =>
                    w.overBudget ||
                    w.diagnostics.issues.length ||
                    w.diagnostics.accessibility,
                )
              : tool === "suggest_optimizations"
                ? over.map(({ page, slug, recommendation, total }) => ({
                    page,
                    slug,
                    recommendation,
                    excess: total - report.guard.budget,
                  }))
                : entries,
        });
      },
    );
  }
  const site = z.uuid(),
    page = z.uuid(),
    days = z.number().int().min(1).max(30).default(7);
  for (const tool of [
    "get_site_analytics",
    "get_page_analytics",
    "get_form_statistics",
  ] as const) {
    server.registerTool(
      tool,
      {
        description:
          tool === "get_page_analytics"
            ? "Read aggregate traffic for a draft's current published path."
            : tool === "get_form_statistics"
              ? "Count accepted forms during the selected analytics window. No submitted values."
              : "Report first-party site traffic in UTC. No visitor identifiers.",
        inputSchema: z.strictObject({
          site,
          days,
          page: tool === "get_page_analytics" ? page : page.optional(),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ site, page, days }) => {
        await permit(site, tool, "analytics");
        const path = page
          ? "/" + (await readPage(c, site, page)).slug
          : undefined;
        const report = await metrics(c, site).report(days, path);
        if (tool === "get_form_statistics")
          return output({
            enabled: report.enabled,
            days,
            forms: report.forms,
            views: report.views,
            trend: report.trend,
          });
        return output({
          ...report,
          uniqueVisitors: null,
          performance: "Worker preparation time only",
          estimates: ["countries", "devices", "sources"],
        });
      },
    );
  }
  for (const tool of ["create_page", "create_post"] as const) {
    const post = tool === "create_post";
    server.registerTool(
      tool,
      {
        description:
          "Preview a new " +
          (post ? "blog post under blog/" : "page") +
          ". Reuse the same request UUID when saving or retrying. No publication.",
        inputSchema: z.strictObject({
          site,
          request: z.uuid(),
          title: name,
          slug: draft.shape.slug.min(1).max(post ? 155 : 160),
          body: z.string().max(20000),
          language: doc.shape.language,
          translationKey: doc.shape.translationKey,
          description: doc.shape.description.default(""),
          dryRun: z.boolean().default(true),
        }),
        annotations: { destructiveHint: false, idempotentHint: true },
      },
      async ({
        site,
        request,
        title,
        slug,
        body,
        description,
        language,
        translationKey,
        dryRun,
      }) => {
        const { grant } = await permit(site, tool, "author");
        const fingerprint = digest(
          JSON.stringify([
            tool,
            title,
            slug,
            body,
            description,
            ...(language || translationKey ? [language, translationKey] : []),
          ]),
        );
        const previous = async () => {
          const prior = await query(
            c,
            "SELECT page,fingerprint FROM mcp_draft_requests WHERE site=? AND connection=? AND request=?",
            site,
            grant,
            request,
          ).first<{ page: string; fingerprint: string }>();
          if (prior && prior.fingerprint !== fingerprint)
            throw Error("Use a new request UUID for a different draft.");
          return prior?.page;
        };
        const saved = await previous();
        if (saved) return output({ id: saved, created: true });
        const article = element("rich");
        article.rich = {
          type: "doc",
          content: [
            body
              ? { type: "paragraph", content: [{ type: "text", text: body }] }
              : { type: "paragraph" },
          ],
        };
        const value = draft.parse({
          title,
          kind: post ? "post" : "page",
          slug: (post ? "blog/" : "") + slug,
          document: {
            schema: 1,
            language,
            translationKey,
            description,
            noindex: false,
            blocks: [element("h1", title), article],
          },
        });
        if (dryRun) {
          const conflict = !!(await query(
            c,
            "SELECT 1 FROM pages WHERE site=? AND slug=?",
            site,
            value.slug,
          ).first());
          return output({
            title,
            slug: value.slug,
            description,
            body,
            conflict,
            created: false,
          });
        }
        await checkAssets(c, site, value.document);
        const id = crypto.randomUUID();
        try {
          await c.env.DB.batch([
            insertPage(c, site, value, login(c).id, id),
            query(
              c,
              "INSERT INTO mcp_draft_requests VALUES(?,?,?,?,?)",
              grant,
              request,
              site,
              id,
              fingerprint,
            ),
          ]);
        } catch {
          const winner = await previous();
          if (winner) return output({ id: winner, created: true });
          throw Error(
            "Draft creation unconfirmed. Check site access, path and request UUID.",
          );
        }
        return output({ id, created: true });
      },
    );
  }
  server.registerTool(
    "update_seo_metadata",
    {
      description:
        "Preview or save a title, search description and indexing preference on a versioned draft. Reuse request UUID on save retries. No publication.",
      inputSchema: z.strictObject({
        site,
        page,
        version: z.number().int().positive(),
        request: z.uuid().optional(),
        title: name.optional(),
        search: doc.shape.search.nullable(),
        language: doc.shape.language.nullable(),
        translationKey: doc.shape.translationKey.nullable(),
        description: doc.shape.description.optional(),
        noindex: z.boolean().optional(),
        dryRun: z.boolean().default(true),
      }),
      annotations: { destructiveHint: false },
    },
    async (input) => {
      const {
        site,
        page,
        version,
        title,
        description,
        noindex,
        search,
        language,
        translationKey,
        dryRun,
      } = input;
      const { grant: connection } = await permit(
        site,
        "update_seo_metadata",
        "author",
      );
      const { current, receipt, prior } = await openDraftWrite(
        c,
        connection,
        "update_seo_metadata",
        input,
      );
      if (prior) return output(prior);
      if (current.archived || version !== current.version)
        throw Error("Reload the active draft.");
      if (
        search === undefined &&
        language === undefined &&
        translationKey === undefined &&
        title === undefined &&
        description === undefined &&
        noindex === undefined
      )
        throw Error("Supply a change.");
      const previous = {
        search: current.document.search,
        language: current.document.language,
        translationKey: current.document.translationKey,
        title: current.title,
        description: current.document.description,
        noindex: current.document.noindex,
      };
      const next = {
        search: search === undefined ? previous.search : (search ?? undefined),
        language:
          language === undefined ? previous.language : (language ?? undefined),
        translationKey:
          translationKey === undefined
            ? previous.translationKey
            : (translationKey ?? undefined),
        title: title ?? previous.title,
        description: description ?? previous.description,
        noindex: noindex ?? previous.noindex,
      };
      if (dryRun) return output({ version, previous, next });
      return output(
        await savePage(
          c,
          site,
          page,
          {
            kind: current.kind,
            slug: current.slug,
            title: next.title,
            document: {
              ...current.document,
              search: next.search,
              language: next.language,
              translationKey: next.translationKey,
              description: next.description,
              noindex: next.noindex,
            },
            version,
            archived: false,
          },
          undefined,
          receipt,
        ),
      );
    },
  );
  server.registerTool(
    "validate_release",
    {
      description:
        "Compile saved drafts for review. Returns warnings and estimated bytes. Never stages or activates a release.",
      inputSchema: z.strictObject({ site }),
      annotations: { readOnlyHint: true },
    },
    async ({ site }) => {
      const s = await permit(site, "validate_release", "author");
      const { report } = await snapshot(c, s);
      return output(report);
    },
  );
}

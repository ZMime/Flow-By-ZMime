import { activeApproval, approvalBindings } from "./oauth";
import { Hono } from "hono";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { access, audit, fail, query, type App, type C } from "./service";
import { active, snapshot, publishRelease, switchRelease } from "./publishing";
import type { Permit, Output } from "./workflows";

const ttl = 30 * 60 * 1000;
const action = z.enum([
  "publish_site",
  "publish_page",
  "schedule_post",
  "rollback_release",
]);
const payload = z.strictObject({
  tool: action,
  etag: z.string().nullable(),
  page: z.uuid().optional(),
  release: z.uuid().optional(),
  due: z.number().int().optional(),
  versions: z.array(z.string()),
  summary: z.string(),
  warnings: z.array(z.string()),
});
type Proposal = z.infer<typeof payload>;
export function publicationTools(
  c: C,
  server: McpServer,
  permit: Permit,
  output: Output,
) {
  for (const tool of action.options) {
    server.registerTool(
      tool,
      {
        description:
          "Preview or request " +
          tool +
          ". A site manager must approve in Flow within 30 minutes. Use a unique request UUID. Schedule times are Unix milliseconds.",
        inputSchema: z.strictObject({
          site: z.uuid(),
          request: z.uuid(),
          dryRun: z.boolean().default(true),
          confirm: z.boolean().default(false),
          ...(tool === "publish_page" || tool === "schedule_post"
            ? { page: z.uuid() }
            : {}),
          ...(tool === "schedule_post" ? { due: z.number().int() } : {}),
          ...(tool === "rollback_release" ? { release: z.uuid() } : {}),
        }),
      },
      async (input) => {
        const page = z.uuid().optional().parse(input.page),
          release = z.uuid().optional().parse(input.release),
          due = z.number().int().optional().parse(input.due);
        const site = await permit(input.site, tool, "publication");
        const { etag, value } = await active(c, site.id);
        const proposal: Proposal = {
          tool,
          etag: etag ?? null,
          versions: [],
          warnings: [],
          summary: "",
        };
        if (tool === "rollback_release") {
          const row = await query(
            c,
            "SELECT created,base FROM releases WHERE site=? AND id=?",
            site.id,
            release,
          ).first<{ created: number; base: string }>();
          if (!row || release === value?.id)
            throw Error("Choose a different release from this site.");
          proposal.release = release;
          proposal.summary =
            "Activate " +
            release +
            " from " +
            new Date(row.created).toISOString() +
            " for " +
            row.base;
        } else {
          const { pages, report } = await snapshot(c, site, undefined, page);
          const target = pages.find((p) => p.id === page);
          if (tool === "schedule_post") {
            if (
              target?.kind !== "post" ||
              !due ||
              due <= Date.now() ||
              due > Date.now() + 366 * 86400000
            )
              throw Error("Choose a post and a future time within one year.");
            proposal.due = due;
          }
          proposal.page = page;
          proposal.summary =
            (target
              ? target.title + " /" + target.slug + " v" + target.version
              : pages.length + " saved drafts") +
            " · " +
            report.base;
          proposal.versions = report.versions;
          proposal.warnings = report.warnings
            .slice(0, 20)
            .map((x) => x.slice(0, 250));
        }
        if (input.dryRun) return output({ proposal, state: "preview" });
        if (!input.confirm)
          throw Error(
            "Review the preview and confirm before requesting approval.",
          );
        const data = JSON.stringify(proposal);
        await query(
          c,
          `INSERT OR IGNORE INTO publication_requests(id,connection,request,payload,created)
SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM publication_requests WHERE connection=? AND state='pending' AND created>?)<5`,
          crypto.randomUUID(),
          site.grant,
          input.request,
          data,
          Date.now(),
          site.grant,
          Date.now() - ttl,
        ).run();
        const row = await query(
          c,
          "SELECT id,payload,state,created FROM publication_requests WHERE connection=? AND request=?",
          site.grant,
          input.request,
        ).first<{
          id: string;
          payload: string;
          state: string;
          created: number;
        }>();
        if (!row || row.payload !== data || row.created <= Date.now() - ttl)
          throw Error(
            "Use a new request ID or clear pending requests in Flow.",
          );
        return output({
          id: row.id,
          state: row.state,
          expires: row.created + ttl,
        });
      },
    );
  }
}
export const approvals = new Hono<App>();
const pending = `FROM publication_requests r JOIN mcp_connections m ON m.id=r.connection WHERE m.site=? AND r.state='pending' AND r.created>? AND ${activeApproval}`;
approvals.get("/approvals", async (c) => {
  const s = await access(c, "manage");
  const list = await query(
    c,
    "SELECT r.id,r.payload,r.created,m.client,m.subject " +
      pending +
      " ORDER BY r.created LIMIT 25",
    s.id,
    Date.now() - ttl,
    ...approvalBindings(c),
  ).all<{
    id: string;
    payload: string;
    created: number;
    client: string;
    subject: string;
  }>();
  return c.json(
    list.results.map(({ payload: data, ...row }) => ({
      ...row,
      ...payload.parse(JSON.parse(data)),
      expires: row.created + ttl,
    })),
  );
});
approvals.post("/approvals", async (c) => {
  const s = await access(c, "manage");
  if (s.archived) fail(409, "Site archived.");
  const { id, decision } = z
    .strictObject({ id: z.uuid(), decision: z.enum(["approve", "reject"]) })
    .parse(await c.req.json());
  const row = await query(
    c,
    `UPDATE publication_requests SET state=? WHERE id IN (SELECT r.id ${pending} AND r.id=?) RETURNING payload`,
    decision === "reject" ? "rejected" : "processing",
    s.id,
    Date.now() - ttl,
    ...approvalBindings(c),
    id,
  ).first<{ payload: string }>();
  if (!row) fail(409, "Request expired or already reviewed.");
  await audit(c, "publication." + decision + "." + id, s.workspace, s.id).run();
  if (decision === "reject") return c.json({ rejected: true });
  const input = payload.parse(JSON.parse(row.payload));
  let done = false;
  try {
    const { etag } = await active(c, s.id);
    if ((etag ?? null) !== input.etag)
      fail(409, "Live release changed. Request a fresh review.");
    const result = input.release
      ? await switchRelease(c, s, { id: input.release, etag: input.etag })
      : await publishRelease(c, s, {
          page: input.page,
          versions: input.versions,
          etag: input.etag,
          mode: input.due ? "schedule" : "publish",
          due: input.due,
        });
    done = true;
    return result;
  } finally {
    await query(
      c,
      "UPDATE publication_requests SET state=? WHERE id=?",
      done ? "approved" : "failed",
      id,
    ).run();
  }
});

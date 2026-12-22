import { activeApproval, approvalBindings } from "./oauth";
import { Hono } from "hono";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { siteInput, name } from "../../packages/core";
import { site as create } from "./createSite";
import { reviewCopy, approvedCopy } from "./backups";
import { query, login, audit, access, fail, type App, type C } from "./service";
import type { Permit, Output } from "./workflows";

const ttl = 1800000;
const proposal = z.discriminatedUnion("tool", [
  z.strictObject({
    tool: z.literal("create_site"),
    workspace: z.uuid(),
    settings: siteInput,
  }),
  z.strictObject({
    tool: z.literal("clone_site"),
    workspace: z.uuid(),
    name,
    hash: z.string().length(64),
    pages: z.number(),
    images: z.number(),
    items: z.number(),
  }),
]);
const fields = {
  site: z.uuid(),
  request: z.uuid(),
  dryRun: z.boolean().default(true),
  confirm: z.boolean().default(false),
};
export function provision(
  c: C,
  server: McpServer,
  permit: Permit,
  output: Output,
) {
  async function submit(
    grant: string,
    input: { request: string; dryRun: boolean; confirm: boolean },
    data: z.infer<typeof proposal>,
  ) {
    if (input.dryRun) return output({ state: "preview", proposal: data });
    if (!input.confirm)
      throw Error("Review and confirm the private website request first.");
    const payload = JSON.stringify(data),
      now = Date.now();
    await query(
      c,
      `INSERT OR IGNORE INTO site_proposals(id,connection,request,payload,created) SELECT ?,?,?,?,?
   WHERE (SELECT COUNT(*) FROM site_proposals WHERE connection=? AND state='pending' AND created>?)<5`,
      crypto.randomUUID(),
      grant,
      input.request,
      payload,
      now,
      grant,
      now - ttl,
    ).run();
    const row = await query(
      c,
      "SELECT id,payload,state,created FROM site_proposals WHERE connection=? AND request=?",
      grant,
      input.request,
    ).first<{ id: string; payload: string; state: string; created: number }>();
    if (!row || row.payload !== payload || row.created <= now - ttl)
      throw Error(
        "Request changed, expired or pending queue full. Review in Flow.",
      );
    return output({ id: row.id, state: row.state, expires: row.created + ttl });
  }
  const description =
    "Preview by default. With confirm and dryRun false, request an unpublished site in the source site's workspace. A manager must approve in Flow. No access to the new site is granted.";
  server.registerTool(
    "create_site",
    {
      description,
      inputSchema: z.strictObject({ ...fields, settings: siteInput }),
    },
    async (input) => {
      const s = await permit(input.site, "create_site", "provision");
      return submit(s.grant, input, {
        tool: "create_site",
        workspace: s.workspace,
        settings: input.settings,
      });
    },
  );
  server.registerTool(
    "clone_site",
    { description, inputSchema: z.strictObject({ ...fields, name }) },
    async (input) => {
      const s = await permit(input.site, "clone_site", "provision");
      return submit(s.grant, input, {
        tool: "clone_site",
        workspace: s.workspace,
        name: input.name,
        ...(await reviewCopy(c, s)),
      });
    },
  );
}
export const proposals = new Hono<App>();
const pending = `FROM site_proposals p JOIN mcp_connections m ON m.id=p.connection JOIN sites s ON s.id=m.site
 JOIN workspace_members w ON w.workspace=s.workspace AND w.user=m.user
 WHERE s.id=? AND s.archived=0 AND w.role IN ('owner','admin') AND p.state='pending' AND p.created>? AND ${activeApproval}`;
proposals.get("/site-requests", async (c) => {
  const s = await access(c, "manage");
  const rows = await query(
    c,
    "SELECT p.id,p.payload,p.created,m.client,m.subject " +
      pending +
      " ORDER BY p.created LIMIT 25",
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
    rows.results.map(({ payload, ...row }) => {
      const item = proposal.parse(JSON.parse(payload));
      const summary =
        item.tool === "create_site"
          ? [
              item.settings.name,
              item.settings.kind,
              item.settings.template,
              item.settings.locale,
              item.settings.timezone,
            ].join(" · ")
          : item.name +
            " · " +
            item.pages +
            " drafts · " +
            item.images +
            " images · " +
            item.items +
            " records";
      return {
        ...row,
        summary,
        tool: item.tool,
        workspace: item.workspace,
        expires: row.created + ttl,
      };
    }),
  );
});
proposals.post("/site-requests", async (c) => {
  const s = await access(c, "manage"),
    user = login(c);
  const input = z
    .strictObject({ id: z.uuid(), decision: z.enum(["approve", "reject"]) })
    .parse(await c.req.json());
  const row = await query(
    c,
    `UPDATE site_proposals SET state=? WHERE id IN (SELECT p.id ${pending} AND p.id=?) RETURNING payload`,
    input.decision === "approve" ? "processing" : "rejected",
    s.id,
    Date.now() - ttl,
    ...approvalBindings(c),
    input.id,
  ).first<{ payload: string }>();
  if (!row) fail(409, "Request expired or already reviewed.");
  await audit(
    c,
    "site.request." + input.decision + "." + input.id,
    s.workspace,
    s.id,
  ).run();
  if (input.decision === "reject") return c.json({ rejected: true });
  let success = false;
  try {
    const item = proposal.parse(JSON.parse(row.payload));
    if (item.workspace !== s.workspace)
      fail(409, "The site moved. Request a new review.");
    if (item.tool === "clone_site") {
      const response = await approvedCopy(c, s, item.name, item.hash);
      success = true;
      return response;
    }
    const id = crypto.randomUUID();
    await c.env.DB.batch(create(c, s.workspace, id, item.settings, user.id));
    success = true;
    return c.json({ id }, 201);
  } finally {
    await query(
      c,
      "UPDATE site_proposals SET state=? WHERE id=?",
      success ? "approved" : "failed",
      input.id,
    ).run();
  }
});

import { archivePattern } from "../../packages/engine/blog";
import { available, settings, reportFor, provider } from "./providers";
import { throttle } from "./service";
import { Hono } from "hono";
import { z } from "zod";
import { csvCell } from "./csv";
import { draft } from "../../packages/engine";
import {
  classify,
  daily,
  workspaceTotals,
} from "../../packages/core/analytics";
import { access, query, login, audit, fail, type C, type App } from "./service";
export function metrics(c: C, site: string) {
  const store = c.env.INSIGHTS;
  if (!store) fail(409, "The operator has not enabled analytics storage.");
  return store.get(store.idFromName(site));
}
export function measure(c: C, site: string, path: string, started?: number) {
  if (!c.env.INSIGHTS) return;
  const group = classify(c.req.raw.headers, new URL(c.req.url).origin);
  if (!group) return;
  const country = String(c.req.raw.cf?.country || "");
  c.executionCtx.waitUntil(
    (async () => {
      await metrics(c, site).record({
        ...group,
        country: /^[A-Z]{2}$/.test(country) ? country : "Unknown",
        elapsed: started === undefined ? 0 : Math.max(0, Date.now() - started),
        form: started === undefined,
        path: "/" + path,
      });
    })().catch(() => {}),
  );
}
export const analytics = new Hono<App>();
const windowSize = z.coerce.number().int().min(1).max(30).default(7);
analytics.get("/sites/:id/analytics", async (c) => {
  const s = await access(c, "manage");
  c.header("Cache-Control", "private, no-store");
  if (!c.env.INSIGHTS) return c.json({ available: false });
  const days = windowSize.parse(c.req.query("days"));
  const slug = z
    .union([draft.shape.slug, z.string().regex(archivePattern)])
    .optional()
    .parse(c.req.query("slug"));
  const data = await metrics(c, s.id).report(
    days,
    slug === undefined ? undefined : "/" + slug,
  );
  if (c.req.query("format") === "csv") {
    const rows: (string | number)[][] = [
      [
        "From UTC",
        "Through UTC",
        "Filter",
        "Group",
        "Label",
        "Page views",
        "Accepted forms",
        "Mean Worker ms",
      ],
      [
        data.from,
        data.through,
        data.path ?? "All",
        "Period",
        "Current",
        data.views,
        data.forms,
        data.averageMs ?? "",
      ],
    ];
    const prev = data.previous;
    if (prev)
      rows.push([
        prev.from,
        prev.through,
        data.path ?? "All",
        "Period",
        "Previous",
        prev.views,
        prev.forms,
        "",
      ]);
    for (const day of daily(data))
      rows.push([
        day.label,
        day.label,
        data.path ?? "All",
        "Day",
        day.label,
        day.views,
        day.forms,
        "",
      ]);
    for (const group of [
      "pages",
      "sources",
      "referrers",
      "devices",
      "countries",
    ] as const)
      for (const item of data[group])
        rows.push([
          data.from,
          data.through,
          data.path ?? "All",
          group,
          item.label,
          item.views,
          group === "pages" ? item.forms : "",
          "",
        ]);
    await audit(c, "analytics.export", s.workspace, s.id).run();
    return c.body(
      "\ufeff" +
        rows
          .map((row) => row.map((v) => csvCell(String(v))).join(","))
          .join("\r\n"),
      200,
      {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="flow-analytics-' + data.through + '.csv"',
      },
    );
  }
  return c.json({ available: true, ...data });
});
analytics.post("/sites/:id/analytics", async (c) => {
  const s = await access(c, "manage");
  const { enabled, version } = z
    .strictObject({
      enabled: z.boolean(),
      version: z.number().int().nonnegative(),
    })
    .parse(await c.req.json());
  await audit(c, "analytics.request." + enabled, s.workspace, s.id).run();
  if (!(await metrics(c, s.id).configure(enabled, version)))
    fail(409, "Analytics settings changed. Reopen the report.");
  return c.json({ enabled });
});
analytics.get("/workspaces/:workspace/analytics", async (c) => {
  const w = z.uuid().parse(c.req.param("workspace"));
  const role = await query(
    c,
    "SELECT role FROM workspace_members WHERE workspace=? AND user=?",
    w,
    login(c).id,
  ).first<string>("role");
  if (!role || !["admin", "owner"].includes(role))
    fail(404, "Workspace unavailable.");
  c.header("Cache-Control", "private, no-store");
  if (!c.env.INSIGHTS) return c.json({ available: false });
  const days = windowSize.parse(c.req.query("days"));
  const offset = z.coerce
    .number()
    .int()
    .nonnegative()
    .default(0)
    .parse(c.req.query("offset"));
  const list = (
    await query(
      c,
      "SELECT id,name FROM sites WHERE workspace=? AND archived=0 ORDER BY name,id LIMIT 11 OFFSET ?",
      w,
      offset,
    ).all<{ id: string; name: string }>()
  ).results;
  const sites = await Promise.all(
    list.slice(0, 10).map(async (site) => {
      const {
        views,
        forms,
        enabled,
        trend,
        averageMs,
        previous,
        from,
        through,
      } = await metrics(c, site.id).report(days);
      return {
        ...site,
        views,
        forms,
        enabled,
        trend,
        averageMs,
        previous,
        from,
        through,
        days,
      };
    }),
  );
  let summary;
  try {
    summary = workspaceTotals(sites);
  } catch {
    fail(409, "The reporting day changed. Refresh the report.");
  }
  if (c.req.query("format") === "csv") {
    const rows = [
      [
        "Website",
        "Website ID",
        "Enabled",
        "From UTC",
        "Through UTC",
        "Period",
        "Page views",
        "Accepted forms",
        "Mean Worker ms",
      ],
    ];
    for (const site of sites) {
      const fields = [site.name, site.id, site.enabled ? "yes" : "no"];
      rows.push([
        ...fields,
        site.from,
        site.through,
        "Current",
        String(site.views),
        String(site.forms),
        String(site.averageMs ?? ""),
      ]);
      if (site.previous)
        rows.push([
          ...fields,
          site.previous.from,
          site.previous.through,
          "Previous",
          String(site.previous.views),
          String(site.previous.forms),
          "",
        ]);
      for (const d of daily(site))
        rows.push([
          ...fields,
          d.label,
          d.label,
          "Day",
          String(d.views),
          String(d.forms),
          "",
        ]);
    }
    await audit(c, "analytics.workspace.export", w).run();
    return c.body(
      "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n"),
      200,
      {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="flow-workspace-' + offset + '.csv"',
      },
    );
  }
  return c.json({
    available: true,
    days,
    sites,
    summary,
    more: list.length > 10,
  });
});
analytics.get("/sites/:id/providers", async (c) => {
  const site = await access(c, "manage");
  c.header("Cache-Control", "private, no-store");
  let options;
  try {
    options = settings(c.env.FLOW_REPORT_PROVIDERS, site.id);
  } catch {
    fail(503, "Check provider settings for this site.");
  }
  const input = z
    .strictObject({
      provider: provider.optional(),
      days: z.coerce.number().int().min(1).max(30).default(7),
    })
    .parse(c.req.query());
  if (!input.provider)
    return c.json({
      providers: available(options),
      verification: !!options.verification,
    });
  if (!available(options).includes(input.provider))
    fail(404, "Provider not configured.");
  await throttle(c, "reports:" + site.id, 30);
  await audit(
    c,
    "analytics.read." + input.provider,
    site.workspace,
    site.id,
  ).run();
  try {
    return c.json(await reportFor(options, input.provider, input.days));
  } catch {
    fail(
      503,
      "Report unavailable. Check access, date range and provider quotas.",
    );
  }
});

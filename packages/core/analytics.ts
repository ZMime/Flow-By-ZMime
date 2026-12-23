export type Observation = {
  path: string;
  source: string;
  referrer: string;
  device: string;
  country: string;
  elapsed: number;
  form: boolean;
};
export type Count = { label: string; views: number; forms: number };
export type Report = {
  enabled: boolean;
  version: number;
  days: number;
  from: string;
  through: string;
  path: string | null;
  previous: {
    from: string;
    through: string;
    views: number;
    forms: number;
  } | null;
  views: number;
  forms: number;
  averageMs: number | null;
  pages: Count[];
  devices: Count[];
  countries: Count[];
  sources: Count[];
  referrers: Count[];
  trend: Count[];
};
export function classify(headers: Headers, origin: string) {
  const ua = headers.get("user-agent") || "";
  if (
    headers.get("dnt") === "1" ||
    headers.get("sec-gpc") === "1" ||
    /bot|spider|crawler|headless|preview/i.test(ua) ||
    /prefetch|prerender/i.test(
      (headers.get("purpose") || "") + (headers.get("sec-purpose") || ""),
    )
  )
    return null;
  const device = !ua
    ? "Unknown"
    : /ipad|tablet|android(?!.*mobile)/i.test(ua)
      ? "Tablet"
      : /mobi|iphone|android/i.test(ua)
        ? "Phone"
        : "Desktop";
  let source = "Direct or unknown",
    referrer = "Unknown";
  try {
    const from = new URL(headers.get("referer") || "");
    if (from.origin === origin) source = referrer = "Internal";
    else if (["https:", "http:"].includes(from.protocol)) {
      const domains = [
        "google.com",
        "bing.com",
        "duckduckgo.com",
        "yahoo.com",
        "linkedin.com",
        "facebook.com",
        "instagram.com",
        "reddit.com",
        "x.com",
        "t.co",
        "youtube.com",
      ];
      const i = domains.findIndex(
        (d) => from.hostname === d || from.hostname.endsWith("." + d),
      );
      source = i < 0 ? "Referral" : i < 4 ? "Search" : "Social";
      referrer = domains[i] ?? "Other external";
    }
  } catch {}
  return { device, source, referrer };
}

export function daily(
  report: Pick<Report, "from" | "days" | "trend">,
): Count[] {
  return Array.from({ length: report.days }, (_, i) => {
    const label = new Date(Date.parse(report.from) + i * 86400000)
      .toISOString()
      .slice(0, 10);
    return (
      report.trend.find((d) => d.label === label) ?? {
        label,
        views: 0,
        forms: 0,
      }
    );
  });
}

export type WorkspaceSite = Pick<
  Report,
  | "from"
  | "through"
  | "days"
  | "enabled"
  | "views"
  | "forms"
  | "previous"
  | "trend"
  | "averageMs"
> & { id: string; name: string };
export function workspaceTotals(sites: WorkspaceSite[]) {
  if (!sites.length) return null;
  const { from, through, days, previous } = sites[0];
  if (
    sites.some(
      (s) =>
        s.from !== from ||
        s.through !== through ||
        s.days !== days ||
        s.previous?.from !== previous?.from ||
        s.previous?.through !== previous?.through,
    )
  )
    throw Error("Reporting dates changed. Refresh for a consistent period.");
  const trend = daily({ from, days, trend: [] });
  let views = 0,
    forms = 0,
    enabled = 0;
  const prior = previous ? { ...previous, views: 0, forms: 0 } : null;
  for (const site of sites) {
    views += site.views;
    forms += site.forms;
    enabled += Number(site.enabled);
    if (prior && site.previous) {
      prior.views += site.previous.views;
      prior.forms += site.previous.forms;
    }
    for (const day of site.trend) {
      const match = trend.find((r) => r.label === day.label);
      if (match) {
        match.views += day.views;
        match.forms += day.forms;
      }
    }
  }
  return { from, through, days, views, forms, trend, enabled, previous: prior };
}

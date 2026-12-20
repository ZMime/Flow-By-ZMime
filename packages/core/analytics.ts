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

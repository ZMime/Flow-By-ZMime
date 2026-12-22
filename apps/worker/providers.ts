import { z } from "zod";
const token = z
  .string()
  .min(1)
  .max(4096)
  .regex(/^[!-~]+$/);
const tag = z.string().regex(/^[a-f0-9]{32}$/);
const config = z.strictObject({
  google: z
    .strictObject({
      clientId: token,
      clientSecret: token,
      refreshToken: token,
      property: z.string().regex(/^\d+$/).optional(),
      searchSite: z
        .string()
        .max(500)
        .regex(/^(https:\/\/[^\s?#]+\/|sc-domain:[a-z0-9.-]+)$/)
        .optional(),
    })
    .optional(),
  cloudflare: z.strictObject({ account: tag, siteTag: tag, token }).optional(),
  crux: z
    .strictObject({
      key: token,
      origin: z.url().refine((v) => {
        const u = new URL(v);
        return (
          u.protocol === "https:" && (v === u.origin || v === u.origin + "/")
        );
      }),
    })
    .optional(),
  verification: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,256}$/)
    .optional(),
});
export const provider = z.enum(["ga4", "search", "cloudflare", "crux"]);
type Provider = z.infer<typeof provider>;
type Settings = z.infer<typeof config>;
export function settings(raw: string | undefined, id: string): Settings {
  if (!raw) return {};
  try {
    const map = JSON.parse(raw);
    return Object.hasOwn(map, id) ? config.parse(map[id]) : {};
  } catch {
    throw Error("Invalid reporting settings.");
  }
}
export function available(s: Settings) {
  return provider.options.filter((p) =>
    p === "ga4"
      ? s.google?.property
      : p === "search"
        ? s.google?.searchSite
        : s[p],
  );
}
const numeric = z.number().finite().nonnegative();
const count = numeric.int();
const metric = z.object({
  percentiles: z.object({
    p75: z.union([
      numeric,
      z
        .string()
        .regex(/^\d+(\.\d+)?$/)
        .transform(Number),
    ]),
  }),
});
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export async function reportFor(
  s: Settings,
  p: Provider,
  days: number,
  now = Date.now(),
  send: typeof fetch = fetch,
) {
  if (!available(s).includes(p)) throw Error("Provider unavailable.");
  const startDate = date(now - days * 86400000),
    endDate = date(now - 86400000);
  const period = startDate + " – " + endDate;
  async function post(
    url: string,
    body: object,
    headers: Record<string, string> = {},
  ) {
    const form = body instanceof URLSearchParams;
    const response = await send(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        "Content-Type": form
          ? "application/x-www-form-urlencoded"
          : "application/json",
        ...headers,
      },
      body: form ? body : JSON.stringify(body),
    });
    if (!response.ok) throw Error("Provider rejected report.");
    return response.json();
  }
  if (p === "crux") {
    const c = s.crux!;
    const result = await post(
      "https://chromeuxreport.googleapis.com/v1/records:queryRecord",
      {
        origin: new URL(c.origin).origin,
        metrics: [
          "largest_contentful_paint",
          "interaction_to_next_paint",
          "cumulative_layout_shift",
        ],
      },
      { "X-Goog-Api-Key": c.key },
    );
    const day = z
      .object({ year: count, month: count, day: count })
      .transform((d) => date(Date.UTC(d.year, d.month - 1, d.day)));
    const { record } = z
      .object({
        record: z.object({
          collectionPeriod: z.object({ firstDate: day, lastDate: day }),
          metrics: z.record(z.string(), metric),
        }),
      })
      .parse(result);
    return {
      period:
        record.collectionPeriod.firstDate +
        " – " +
        record.collectionPeriod.lastDate,
      values: {
        "LCP p75 (ms)":
          record.metrics.largest_contentful_paint?.percentiles.p75,
        "INP p75 (ms)":
          record.metrics.interaction_to_next_paint?.percentiles.p75,
        "CLS p75": record.metrics.cumulative_layout_shift?.percentiles.p75,
      },
    };
  }
  if (p === "cloudflare") {
    const c = s.cloudflare!;
    const result = await post(
      "https://api.cloudflare.com/client/v4/graphql",
      {
        query: `query Flow($account: String!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject!) {
viewer { accounts(filter: {accountTag: $account}) { rumPageloadEventsAdaptiveGroups(limit: 1, filter: $filter) { count sum { visits } } } }
}`,
        variables: {
          account: c.account,
          filter: {
            siteTag: c.siteTag,
            datetime_geq: startDate + "T00:00:00Z",
            datetime_lt: date(now) + "T00:00:00Z",
          },
        },
      },
      { Authorization: "Bearer " + c.token },
    );
    const data = z
      .object({
        errors: z.array(z.unknown()).max(0).nullish(),
        data: z.object({
          viewer: z.object({
            accounts: z
              .array(
                z.object({
                  rumPageloadEventsAdaptiveGroups: z.array(
                    z.object({ count, sum: z.object({ visits: count }) }),
                  ),
                }),
              )
              .length(1),
          }),
        }),
      })
      .parse(result);
    const row = data.data.viewer.accounts[0].rumPageloadEventsAdaptiveGroups[0];
    return {
      period,
      values: { "Page loads": row?.count, Visits: row?.sum.visits },
    };
  }
  const g = s.google!;
  const auth = await post(
    "https://oauth2.googleapis.com/token",
    new URLSearchParams({
      client_id: g.clientId,
      client_secret: g.clientSecret,
      refresh_token: g.refreshToken,
      grant_type: "refresh_token",
    }),
  );
  const headers = {
    Authorization:
      "Bearer " + z.object({ access_token: token }).parse(auth).access_token,
  };
  if (p === "search") {
    const result = await post(
      "https://www.googleapis.com/webmasters/v3/sites/" +
        encodeURIComponent(g.searchSite!) +
        "/searchAnalytics/query",
      { startDate, endDate, type: "web", rowLimit: 1 },
      headers,
    );
    const row = z
      .object({
        rows: z
          .array(
            z.object({
              clicks: count,
              impressions: count,
              ctr: numeric.max(1),
              position: numeric,
            }),
          )
          .optional(),
      })
      .parse(result).rows?.[0];
    return {
      period,
      values: {
        Clicks: row?.clicks,
        Impressions: row?.impressions,
        "CTR (%)": row ? Number((row.ctr * 100).toFixed(2)) : undefined,
        "Average position": row ? Number(row.position.toFixed(2)) : undefined,
      },
    };
  }
  const result = await post(
    "https://analyticsdata.googleapis.com/v1beta/properties/" +
      g.property +
      ":runReport",
    {
      dateRanges: [{ startDate, endDate }],
      metrics: ["activeUsers", "sessions", "screenPageViews"].map((name) => ({
        name,
      })),
    },
    headers,
  );
  const row = z
    .object({
      rows: z
        .array(
          z.object({
            metricValues: z
              .array(
                z.object({
                  value: z.string().regex(/^\d+$/).transform(Number),
                }),
              )
              .length(3),
          }),
        )
        .optional(),
    })
    .parse(result).rows?.[0]?.metricValues;
  return {
    period,
    values: {
      "Active users": row?.[0].value,
      Sessions: row?.[1].value,
      "Page and screen views": row?.[2].value,
    },
  };
}

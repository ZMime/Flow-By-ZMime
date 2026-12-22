import { it, expect } from "vitest";
import { settings, available, reportFor } from "../../apps/worker/providers";
const options = {
  google: {
    clientId: "test",
    clientSecret: "fixture",
    refreshToken: "mock",
    property: "12",
    searchSite: "sc-domain:example.org",
  },
  cloudflare: {
    account: "a".repeat(32),
    siteTag: "b".repeat(32),
    token: "fixture",
  },
  crux: { key: "test", origin: "https://example.org" },
};
const now = Date.UTC(2026, 1, 2);
it("keeps provider configuration site-specific and rejects unsafe verification tags", () => {
  const raw = JSON.stringify({ a: options });
  expect(available(settings(raw, "a"))).toEqual([
    "ga4",
    "search",
    "cloudflare",
    "crux",
  ]);
  expect(available(settings(raw, "b"))).toEqual([]);
  expect(() =>
    settings(JSON.stringify({ a: { verification: '"><script>' } }), "a"),
  ).toThrow();
});
it("uses scoped Google endpoints and exposes only expected totals", async () => {
  const send: typeof fetch = async (url, input) => {
    expect(input?.redirect).toBe("error");
    if (String(url).includes("oauth2.googleapis.com")) {
      expect(String(input?.body)).toContain("grant_type=refresh_token");
      return Response.json({ access_token: "ephemeral" });
    }
    expect(new Headers(input?.headers).get("authorization")).toBe(
      "Bearer ephemeral",
    );
    if (String(url).includes("/12:runReport"))
      return Response.json({
        rows: [
          { metricValues: ["10", "15", "35"].map((value) => ({ value })) },
        ],
      });
    expect(String(url)).toContain("sc-domain%3Aexample.org");
    return Response.json({
      rows: [{ clicks: 12, impressions: 100, position: 3.1, ctr: 0.12 }],
    });
  };
  expect((await reportFor(options, "ga4", 7, now, send)).values).toMatchObject({
    "Active users": 10,
    Sessions: 15,
  });
  expect(
    (await reportFor(options, "search", 7, now, send)).values,
  ).toMatchObject({ "CTR (%)": 12 });
});
it("filters Cloudflare by account, site and complete date range and rejects GraphQL failures", async () => {
  const result = await reportFor(
    options,
    "cloudflare",
    7,
    now,
    async (_, input) => {
      expect(JSON.parse(String(input?.body)).variables).toMatchObject({
        account: options.cloudflare.account,
        filter: {
          siteTag: options.cloudflare.siteTag,
          datetime_geq: "2026-01-26T00:00:00Z",
          datetime_lt: "2026-02-02T00:00:00Z",
        },
      });
      return Response.json({
        data: {
          viewer: {
            accounts: [
              {
                rumPageloadEventsAdaptiveGroups: [
                  { count: 44, sum: { visits: 11 } },
                ],
              },
            ],
          },
        },
      });
    },
  );
  expect(result.values).toEqual({ "Page loads": 44, Visits: 11 });
  await expect(
    reportFor(options, "cloudflare", 7, now, async () =>
      Response.json({ errors: [{}] }),
    ),
  ).rejects.toThrow();
});
it("reports available field measurements without filling absent metrics", async () => {
  const day = { year: 2026, month: 1, day: 2 };
  const r = await reportFor(options, "crux", 1, now, async () =>
    Response.json({
      record: {
        collectionPeriod: { firstDate: day, lastDate: { ...day, day: 29 } },
        metrics: { cumulative_layout_shift: { percentiles: { p75: "0.04" } } },
      },
    }),
  );
  expect(r.period).toBe("2026-01-02 – 2026-01-29");
  expect(JSON.parse(JSON.stringify(r.values))).toEqual({ "CLS p75": 0.04 });
  await expect(
    reportFor(
      options,
      "crux",
      1,
      now,
      async () => new Response("private", { status: 403 }),
    ),
  ).rejects.toThrow("Provider rejected report");
});

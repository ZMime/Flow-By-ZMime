import { it, expect } from "vitest";
import { classify, daily } from "../../packages/core/analytics";
it("drops tracking opt-outs, known bots, raw referrers and unknown user agents", () => {
  const read = (h: Record<string, string>) =>
    classify(new Headers(h), "https://site.test");
  for (const h of [
    { dnt: "1" },
    { "sec-gpc": "1" },
    { "user-agent": "Googlebot" },
    { purpose: "prefetch" },
  ] as Record<string, string>[])
    expect(read(h)).toBeNull();
  expect(
    read({
      referer: "https://www.google.com/search?private=secret",
      "user-agent": "iPhone Mobile",
    }),
  ).toEqual({ source: "Search", referrer: "google.com", device: "Phone" });
  expect(read({ referer: "https://private-google.com/id" })).toEqual({
    source: "Referral",
    referrer: "Other external",
    device: "Unknown",
  });
});

it("uses the server UTC window across leap days and fills missing dates", () => {
  expect(
    daily({
      from: "2024-02-28",
      days: 3,
      trend: [{ label: "2024-02-29", views: 7, forms: 1 }],
    }),
  ).toEqual([
    { label: "2024-02-28", views: 0, forms: 0 },
    { label: "2024-02-29", views: 7, forms: 1 },
    { label: "2024-03-01", views: 0, forms: 0 },
  ]);
});

import { workspaceTotals } from "../../packages/core/analytics";
it("combines workspace counts across sites and preserves missing comparison periods", () => {
  const site = {
    id: "one",
    name: "Site",
    days: 2,
    enabled: true,
    from: "2026-02-28",
    through: "2026-03-01",
    views: 2,
    forms: 1,
    trend: [{ label: "2026-02-28", views: 2, forms: 1 }],
    previous: { from: "2026-02-26", through: "2026-02-27", views: 1, forms: 0 },
    averageMs: 4,
  };
  const other = { ...site, id: "two", enabled: false };
  expect(workspaceTotals([site, other])).toMatchObject({
    enabled: 1,
    views: 4,
    forms: 2,
    trend: [
      { label: "2026-02-28", views: 4, forms: 2 },
      { label: "2026-03-01", views: 0, forms: 0 },
    ],
    previous: { views: 2, forms: 0 },
  });
  expect(workspaceTotals([{ ...site, previous: null }])?.previous).toBeNull();
  expect(workspaceTotals([])).toBeNull();
  expect(() =>
    workspaceTotals([site, { ...site, from: "2026-03-01" }]),
  ).toThrow(/dates changed/);
});

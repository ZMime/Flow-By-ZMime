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

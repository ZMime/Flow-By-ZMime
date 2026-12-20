import { it, expect } from "vitest";
import { classify } from "../../packages/core/analytics";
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

import { expect, it } from "vitest";
import { routing, aliasTarget } from "../../apps/worker/domains";
it("isolates primary hosts by site and preserves paths and queries", () => {
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  const map = routing(
    JSON.stringify({
      "one.example": a,
      "two.example": b,
      "www.one.example": a,
      "news.two.example": b,
    }),
  );
  const url = new URL("https://news.two.example//third.example/path?lang=en");
  expect(aliasTarget(map, url, true)).toBe(
    "https://two.example//third.example/path?lang=en",
  );
  expect(aliasTarget(map, url, false)).toBeUndefined();
  expect(aliasTarget(map, new URL("https://www.one.example/page"), true)).toBe(
    "https://one.example/page",
  );
  expect(
    aliasTarget(map, new URL("https://two.example/"), true),
  ).toBeUndefined();
  expect(
    aliasTarget(map, new URL("https://absent.example/"), true),
  ).toBeUndefined();
});
it("does not accept malformed or administrative hostnames", () => {
  for (const host of [
    "example.com/path",
    "*.example.com",
    "ExAmple.com",
    "admin.example",
    "user@site.example",
    "site.example:80",
    "127.0.0.1",
  ])
    expect(() =>
      routing(JSON.stringify({ [host]: crypto.randomUUID() }), "admin.example"),
    ).toThrow();
});

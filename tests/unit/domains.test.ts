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

import { publicRoute } from "../../apps/worker/publishing";
import type { C } from "../../apps/worker/service";
import { digest } from "../../packages/auth";
it("binds the route response to the active origin, release, host and fresh nonce", async () => {
  const site = crypto.randomUUID(),
    release = crypto.randomUUID(),
    nonce = crypto.randomUUID();
  const admin = "https://admin.example.org",
    host = "site.example.org";
  async function probe(origin: string, challenge: string, method = "HEAD") {
    const headers = new Headers();
    const context = {
      env: {
        FLOW_DOMAINS: JSON.stringify({ [host]: site }),
        BUCKET: {
          get: async () => ({
            json: async () => ({ origin: admin, id: release }),
          }),
        },
      },
      req: {
        method,
        url: "https://" + host + "/.well-known/flow-route?nonce=" + challenge,
        header: () => origin,
      },
      header: (key: string, value: string) => headers.set(key, value),
      body: () => new Response(null, { status: 204, headers }),
      notFound: () => new Response(null, { status: 404 }),
    } as unknown as C;
    return (await publicRoute(context))!;
  }
  expect((await probe("https://other.example", nonce)).status).toBe(404);
  expect((await probe(admin, "bad")).status).toBe(404);
  expect((await probe(admin, nonce, "GET")).status).toBe(404);
  const response = await probe(admin, nonce);
  expect(response.status).toBe(204);
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(admin);
  expect(response.headers.get("X-Flow-Route")).toBe(
    digest(JSON.stringify(["https://" + host, site, release, nonce])),
  );
});
it.each([301, 302])(
  "combines aliases with %i path changes in one hop",
  async (status) => {
    const site = crypto.randomUUID();
    const c = {
      env: {
        FLOW_DOMAINS: JSON.stringify({
          "one.example": site,
          "www.one.example": site,
        }),
        FLOW_ALIAS_REDIRECTS: "true",
        BUCKET: {
          get: async () => ({
            json: async () => ({
              origin: "https://admin.example",
              id: crypto.randomUUID(),
              routes: [{ from: "old", to: "new", status }],
            }),
          }),
        },
      },
      req: { method: "GET", url: "https://www.one.example/old?src=a%2Bb" },
      redirect: Response.redirect,
    } as unknown as C;
    const response = await publicRoute(c);
    expect(response?.status).toBe(status);
    expect(response?.headers.get("location")).toBe(
      "https://one.example/new?src=a%2Bb",
    );
  },
);

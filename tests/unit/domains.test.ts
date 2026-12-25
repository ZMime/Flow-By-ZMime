import { expect, it } from "vitest";
import { routing, aliasTarget, httpsTarget } from "../../apps/worker/domains";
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
  expect(aliasTarget(map, url, "www")).toBeUndefined();
  expect(aliasTarget(map, url, "false")).toBeUndefined();
  expect(
    aliasTarget(map, new URL("https://www.one.example/post?q=1"), "www"),
  ).toBe("https://one.example/post?q=1");
  const bare = new URL("https://one.example/post");
  expect(
    aliasTarget({ "www.one.example": a, "one.example": a }, bare, "www"),
  ).toBe("https://www.one.example/post");
  expect(
    aliasTarget({ "www.one.example": b, "one.example": a }, bare, "www"),
  ).toBeUndefined();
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
it("upgrades reads only on mapped HTTP hosts and respects the alias mode", () => {
  const site = crypto.randomUUID(),
    map = { "one.example": site, "www.one.example": site };
  const url = new URL("http://www.one.example//other.example/a?b=c%2Bd");
  expect(httpsTarget(map, url, "GET", "www")).toBe(
    "https://one.example//other.example/a?b=c%2Bd",
  );
  expect(httpsTarget(map, url, "HEAD")).toBe(
    "https://www.one.example//other.example/a?b=c%2Bd",
  );
  expect(httpsTarget(map, url, "POST", "true")).toBeUndefined();
  expect(httpsTarget({}, url, "GET", "true")).toBeUndefined();
  expect(
    httpsTarget(map, new URL("https://one.example"), "GET"),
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
        FLOW_ALIAS_REDIRECTS: status === 301 ? "www" : "true",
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

import { vi } from "vitest";
it("rejects duplicate hostname entries instead of silently reassigning a domain", () => {
  const first = crypto.randomUUID(),
    second = crypto.randomUUID();
  expect(() =>
    routing('{"one.example":"' + first + '","one.example":"' + second + '"}'),
  ).toThrow("only once");
  expect(() =>
    routing(
      '{"one.example":"' + first + '","one\\u002eexample":"' + second + '"}',
    ),
  ).toThrow("only once");
});
it("isolates shared paths by hostname, tenant and active release across switches and cache outages", async () => {
  const a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    v1 = crypto.randomUUID(),
    v2 = crypto.randomUUID();
  const map: Record<string, string> = {
    "one.example": a,
    "www.one.example": a,
    "two.example": b,
  };
  const active: Record<string, string | null> = { [a]: v1, [b]: v1 };
  const cached = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (key: Request) => cached.get(key.url)?.clone()),
    put: vi.fn(async (key: Request, value: Response) => {
      cached.set(key.url, value);
    }),
  };
  vi.stubGlobal("caches", { default: cache });
  let reads = 0;
  const get = async (host: string, path = "/shared", validator?: string) => {
    const pending: Promise<unknown>[] = [];
    const c = {
      env: {
        FLOW_DOMAINS: JSON.stringify(map),
        BUCKET: {
          get: async (key: string) => {
            const site = key.split("/")[1];
            if (key.endsWith("active.json"))
              return {
                json: async () => ({
                  id: active[site],
                  origin: "https://admin.example",
                }),
              };
            reads++;
            return { body: key };
          },
        },
      },
      req: {
        method: "GET",
        url: "https://" + host + path,
        header: (key: string) =>
          key === "If-None-Match" ? validator : undefined,
      },
      executionCtx: { waitUntil: (p: Promise<unknown>) => pending.push(p) },
      notFound: () => new Response(null, { status: 404 }),
    } as unknown as C;
    const response = await publicRoute(c);
    await Promise.all(pending);
    return response;
  };
  try {
    const [first, other] = await Promise.all([
      get("one.example"),
      get("two.example"),
    ]);
    expect(await first!.text()).toContain(a + "/releases/" + v1);
    expect(await other!.text()).toContain(b + "/releases/" + v1);
    expect(first!.headers.get("cache-control")).toBe("no-cache");
    const etag = first!.headers.get("etag")!;
    expect(etag).toBeTruthy();
    expect(other!.headers.get("etag")).not.toEqual(etag);
    expect((await get("one.example", "/shared?ref=home", etag))!.status).toBe(
      304,
    );
    expect((await get("two.example", "/shared", etag))!.status).toBe(200);
    expect((await get("two.example", "/shared", "*"))!.status).toBe(304);
    expect(reads).toBe(2);
    await get("www.one.example");
    expect(reads).toBe(3);
    active[a] = v2;
    expect((await get("one.example", "/shared", etag))!.status).toBe(200);
    expect(await (await get("one.example"))!.text()).toContain(
      a + "/releases/" + v2,
    );
    map["one.example"] = b;
    expect(await (await get("one.example"))!.text()).toContain(
      b + "/releases/" + v1,
    );
    active[b] = null;
    expect((await get("one.example"))!.status).toBe(404);
    cache.match.mockRejectedValueOnce(Error("cache offline"));
    cache.put.mockRejectedValueOnce(Error("cache offline"));
    expect(await (await get("www.one.example"))!.text()).toContain(
      a + "/releases/" + v2,
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

import { reviewHosts } from "../../apps/worker/routing";
it("requires every review hostname to belong to an isolated review site", () => {
  const site = crypto.randomUUID(),
    map = { "stage.example": site, "alt.example": site };
  for (const raw of [
    '{"stage.example":"preview"}',
    '{"unknown.example":"preview"}',
    '{"stage.example":"wrong"}',
    '{"stage.example":"preview","stage.example":"staging","alt.example":"preview"}',
  ])
    expect(() => reviewHosts(raw, map)).toThrow();
  expect(reviewHosts(undefined, map)).toEqual({});
});
it("serves only the active release without indexing, postbacks or alias redirects on review hosts", async () => {
  const site = crypto.randomUUID(),
    version = crypto.randomUUID();
  const get = async (url: string, method = "GET") =>
    publicRoute({
      env: {
        FLOW_DOMAINS: JSON.stringify({
          "stage.example": site,
          "preview.example": site,
        }),
        FLOW_REVIEW_HOSTS: JSON.stringify({
          "stage.example": "staging",
          "preview.example": "preview",
        }),
        FLOW_ALIAS_REDIRECTS: "true",
        BUCKET: {
          get: async (key: string) =>
            key.endsWith("active.json")
              ? {
                  json: async () => ({
                    origin: "https://admin.example",
                    id: version,
                    consent: true,
                  }),
                }
              : {
                  body: key,
                  customMetadata: {
                    forms: "yes",
                    base: "https://stage.example/",
                  },
                },
        },
      },
      req: { url, method },
      notFound: () => new Response(null, { status: 404 }),
      executionCtx: { waitUntil: () => {} },
    } as unknown as C);
  vi.stubGlobal("caches", {
    default: { match: async () => undefined, put: async () => {} },
  });
  try {
    await Promise.all(
      [
        "https://stage.example/",
        "https://preview.example/",
        "https://admin.example/s/" + site + "/",
      ].map(async (base) => {
        const page = await get(base);
        expect(page!.headers.has("etag")).toBe(false);
        expect(await page!.text()).toContain(site + "/releases/" + version);
        expect(page!.headers.get("content-security-policy")).toContain(
          "form-action 'none'",
        );
        expect(page!.headers.get("x-robots-tag")).toContain("noindex");
        expect(page!.headers.get("cache-control")).toContain("no-store");
        expect(await (await get(base + "robots.txt"))!.text()).toContain(
          "Disallow: /",
        );
        expect((await get(base + "sitemap.xml"))?.status).toBe(404);
        expect((await get(base + "_preferences"))?.status).toBe(404);
        expect((await get(base + "_submit/test", "POST"))?.status).toBe(404);
      }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

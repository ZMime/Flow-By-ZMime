import { expect, it } from "vitest";
import { flowClient } from "../../packages/sdk";
it("rejects insecure origins and malformed paths before dispatch", () => {
  const id = crypto.randomUUID();
  for (const host of [
    "http://example.com",
    "https://example.com/path",
    "https://me@example.com",
    "https://example.com/?query",
  ])
    expect(() => flowClient(host, id, "test")).toThrow();
  expect(() => flowClient("https://example.com", "../", "test")).toThrow();
  expect(() =>
    flowClient("https://example.com", id, "test").page("../"),
  ).toThrow();
});
it("keeps keys out of URLs, disallows redirects and omits cookies", async () => {
  const id = crypto.randomUUID();
  const client = flowClient(
    "https://example.com",
    id,
    "sample",
    async (url, opts) => {
      expect(url).toBe(
        "https://example.com/api/v1/integrations/" + id + "/usage",
      );
      expect(opts).toMatchObject({
        redirect: "error",
        credentials: "omit",
        headers: { Authorization: "Bearer sample" },
      });
      return Response.json({ pages: 2 });
    },
  );
  expect((await client.usage()).pages).toBe(2);
});

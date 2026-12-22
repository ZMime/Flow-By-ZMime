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
it("previews without a write key and sends explicit idempotency on commit", async () => {
  const site = crypto.randomUUID(),
    request = crypto.randomUUID();
  const client = flowClient(
    "https://example.org",
    site,
    "test",
    async (url, options) => {
      expect(String(url)).toBe(
        "https://example.org/api/v1/integrations/" + site + "/drafts",
      );
      const body = JSON.parse(String(options?.body));
      expect(options?.method).toBe("POST");
      expect(options?.credentials).toBe("omit");
      expect(options?.redirect).toBe("error");
      expect(new Headers(options?.headers).get("Idempotency-Key")).toBe(
        body.preview ? null : request,
      );
      return Response.json({ saved: !body.preview, version: 1 });
    },
  );
  const change = {
    draft: {
      kind: "post" as const,
      slug: "blog/new",
      title: "Test",
      document: {
        schema: 1 as const,
        description: "",
        noindex: true,
        blocks: [],
      },
    },
  };
  expect((await client.previewDraft(change)).saved).toBe(false);
  expect((await client.saveDraft(change, request)).saved).toBe(true);
  expect(() => client.saveDraft(change, "bad")).toThrow("UUID");
});

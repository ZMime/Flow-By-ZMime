import { it, expect, vi, afterEach } from "vitest";
import { mediaURL, readRemoteImage } from "../../packages/core/importMedia";
const origin = "https://images.example.org",
  path = "/wp-content/uploads/2024/11/photo.jpg";
afterEach(() => vi.unstubAllGlobals());
it("restricts WordPress downloads to canonical public upload paths", () => {
  expect(mediaURL(origin + path)?.origin).toBe(origin);
  for (const value of [
    "http://example.org",
    "https://127.0.0.1",
    "https://localhost",
    "https://user@example.org",
    "https://x.local",
    "https://example.org:8888",
    "https://x.example;",
    "https://x.example/../",
  ])
    expect(mediaURL(value + path)).toBeUndefined();
  for (const suffix of [
    "?key=value",
    "#fragment",
    "/../../private.svg",
    "%20.jpg",
  ])
    expect(mediaURL(origin + path + suffix)).toBeUndefined();
});
it("checks the source and omits credentials and redirects", async () => {
  const request = vi.fn(
    async () =>
      new Response("bytes", { headers: { "Content-Type": "image/jpeg" } }),
  );
  vi.stubGlobal("fetch", request);
  await expect(
    readRemoteImage(origin + path, "https://other.org"),
  ).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
  expect((await readRemoteImage(origin + path, origin)).name).toBe("photo.jpg");
  expect(request).toHaveBeenCalledWith(
    new URL(origin + path),
    expect.objectContaining({
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      mode: "cors",
    }),
  );
});
it("rejects markup and oversized responses with or without a declared length", async () => {
  for (const response of [
    new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } }),
    new Response("a", {
      headers: { "content-type": "image/png", "content-length": "10000001" },
    }),
    new Response(new Uint8Array(10000001), {
      headers: { "content-type": "image/png" },
    }),
  ]) {
    vi.stubGlobal("fetch", async () => response);
    await expect(readRemoteImage(origin + path, origin)).rejects.toThrow();
  }
});

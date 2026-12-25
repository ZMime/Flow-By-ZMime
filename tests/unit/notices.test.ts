import { afterEach, test, expect, vi } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { dailyCheck } from "../../apps/worker/notices";
import type { Bindings } from "../../apps/worker/service";
import { version } from "../../package.json";

const due = Date.UTC(2026, 0, 1, 4);
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
function setup() {
  const first = vi.fn(async () => ({ owner: "test" }) as object | null);
  const put = vi.fn(async (_key: string, _record: string) => {});
  const record = vi.fn(async (..._fields: unknown[]) => {});
  const env = {
    DB: {
      prepare: () => ({
        first,
        bind: (...fields: unknown[]) => ({ run: () => record(...fields) }),
      }),
    },
    BUCKET: { put },
    FLOW_RELEASE_CHECKS: "daily",
    FLOW_RELEASE_PUBLIC_KEY: publicKey
      .export({ type: "spki", format: "pem" })
      .toString(),
  } as unknown as Bindings;
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  return { env, first, put, request, record };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test("checks only after setup at 04:00 UTC with an explicit daily opt-in and pin", async () => {
  const { env, first, put, request } = setup();
  for (const mode of [undefined, "manual", "offline", "other"])
    await dailyCheck({ ...env, FLOW_RELEASE_CHECKS: mode }, due);
  await dailyCheck({ ...env, FLOW_RELEASE_PUBLIC_KEY: undefined }, due);
  await dailyCheck(env, due - 300000);
  await dailyCheck(env, due + 300000);
  expect(first).not.toHaveBeenCalled();
  first.mockResolvedValueOnce(null);
  await dailyCheck(env, due);
  expect(request).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

test("scheduled checks save verified metadata without a patch and retain it on a bad signature", async () => {
  const { env, put, request, record } = setup();
  const manifest = JSON.stringify({
    project: "ZMime/Flow-By-ZMime",
    format: 1,
    from: version,
    version: "123.0.1",
    security: true,
    channel: "stable",
    base: "a".repeat(64),
    target: "b".repeat(64),
    sha256: "c".repeat(64),
    bytes: 123,
    issued: Date.now(),
    expires: Date.now() + 86400000,
  });
  const signature = sign(null, Buffer.from(manifest), privateKey);
  const feed = [
    {
      tag_name: "v123.0.1",
      assets: [{ name: "flow.json" }, { name: "flow.sig" }],
    },
  ];
  for (const sig of [signature, Buffer.alloc(64)]) {
    request
      .mockResolvedValueOnce(Response.json(feed))
      .mockResolvedValueOnce(new Response(manifest))
      .mockResolvedValueOnce(new Response(new Uint8Array(sig)));
  }
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  await dailyCheck(env, due);
  expect(request).toHaveBeenCalledTimes(3);
  expect(log).not.toHaveBeenCalled();
  const saved = JSON.parse(put.mock.calls[0][1]);
  expect(saved).toMatchObject({
    source: "github",
    installed: version,
    release: {
      data: Buffer.from(manifest).toString("base64"),
      signature: signature.toString("base64"),
    },
  });
  await dailyCheck(env, due + 86400000);
  expect(request).toHaveBeenCalledTimes(6);
  expect(log).toHaveBeenCalledOnce();
  expect(record.mock.calls).toEqual([
    [expect.any(Number), version, "stable", "github", "verified", "123.0.1"],
    [expect.any(Number), version, "stable", "github", "failed", null],
  ]);
  expect(put.mock.calls.map(([key]) => key)).toEqual([
    "installation/update-notice.json",
    "installation/update-failure.json",
  ]);
  expect(JSON.parse(put.mock.calls[1][1])).toEqual({
    installed: version,
    channel: "stable",
    failedAt: expect.any(Number),
  });
  const urls = [
    "https://api.github.com/repos/ZMime/Flow-By-ZMime/releases?per_page=30&page=1",
    "https://github.com/ZMime/Flow-By-ZMime/releases/download/v123.0.1/flow.json",
    "https://github.com/ZMime/Flow-By-ZMime/releases/download/v123.0.1/flow.sig",
  ];
  expect(request.mock.calls.map(([url]) => url)).toEqual([...urls, ...urls]);
});

test("an unavailable release service only records a redacted failure and retries within a fixed bound", async () => {
  const { env, request, put } = setup();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.useFakeTimers();
  try {
    request
      .mockRejectedValueOnce(Error("offline"))
      .mockImplementation(() =>
        Promise.resolve(new Response("private outage detail", { status: 503 })),
      );
    const pending = dailyCheck(env, due);
    await vi.runAllTimersAsync();
    await pending;
    expect(request).toHaveBeenCalledTimes(3);
    expect(put).toHaveBeenCalledOnce();
    expect(put.mock.calls[0][0]).toBe("installation/update-failure.json");
    expect(put.mock.calls[0][1]).not.toContain("private");
    request.mockResolvedValueOnce(Response.json([]));
    await dailyCheck(env, due + 86400000);
    expect(put.mock.calls[1][0]).toBe("installation/update-notice.json");
    expect(JSON.parse(put.mock.calls[1][1]).release).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

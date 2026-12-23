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
  const env = {
    DB: { prepare: () => ({ first }) },
    BUCKET: { put },
    FLOW_RELEASE_CHECKS: "daily",
    FLOW_RELEASE_PUBLIC_KEY: publicKey
      .export({ type: "spki", format: "pem" })
      .toString(),
  } as unknown as Bindings;
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  return { env, first, put, request };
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
  const { env, put, request } = setup();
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
  expect(put).toHaveBeenCalledOnce();
  const urls = [
    "https://api.github.com/repos/ZMime/Flow-By-ZMime/releases?per_page=30&page=1",
    "https://github.com/ZMime/Flow-By-ZMime/releases/download/v123.0.1/flow.json",
    "https://github.com/ZMime/Flow-By-ZMime/releases/download/v123.0.1/flow.sig",
  ];
  expect(request.mock.calls.map(([url]) => url)).toEqual([...urls, ...urls]);
});

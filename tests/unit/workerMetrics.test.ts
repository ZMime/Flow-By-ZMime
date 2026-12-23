import { expect, it, vi } from "vitest";
import { workerMetrics } from "../../apps/worker/workerMetrics";
const config = {
  account: "a".repeat(32),
  script: "flow",
  token: "test-token",
  plan: "free",
};
const raw = JSON.stringify(config);
const data = (rows: unknown[]) => ({
  data: { viewer: { accounts: [{ workersInvocationsAdaptive: rows }] } },
});
const row = (status: string, requests: number) => ({
  dimensions: { status },
  sum: { requests, errors: status === "ok" ? 0 : requests, subrequests: 1 },
});
it("reads one script since midnight UTC and reports CPU failures and plan warnings", async () => {
  const send = vi.fn(async () =>
    Response.json(data([row("ok", 79998), row("exceededCpu", 2)])),
  );
  const result = await workerMetrics(
    raw,
    send,
    new Date("2026-11-03T02:00:00+05:00"),
  );
  expect(result).toEqual({
    state: "ready",
    requests: 80000,
    errors: 2,
    subrequests: 2,
    cpuFailures: 2,
    limit: 100000,
    warning: true,
  });
  expect(send).toHaveBeenCalledWith(
    "https://api.cloudflare.com/client/v4/graphql",
    expect.objectContaining({
      redirect: "error",
      body: expect.stringContaining("2026-11-02T00:00:00.000Z"),
    }),
  );
  expect(
    await workerMetrics(JSON.stringify({ ...config, plan: "paid" }), send),
  ).toMatchObject({ limit: null, warning: false });
});
it("keeps missing data distinct from zero and strips provider and credential details", async () => {
  const send = vi.fn(async () => new Response(raw, { status: 403 }));
  expect(await workerMetrics(undefined, send)).toEqual({ state: "disabled" });
  expect(await workerMetrics("{}", send)).toEqual({ state: "invalid" });
  expect(send).not.toHaveBeenCalled();
  expect(await workerMetrics(raw, send)).toEqual({ state: "denied" });
  expect(await workerMetrics(raw, async () => Response.json(data([])))).toEqual(
    { state: "empty" },
  );
  for (const value of [
    { ...data([row("ok", 0)]), errors: [{ message: raw }] },
    data([row("ok", -1)]),
    {},
  ])
    expect(await workerMetrics(raw, async () => Response.json(value))).toEqual({
      state: "unavailable",
    });
  expect(
    await workerMetrics(raw, async () => {
      throw Error(raw);
    }),
  ).toEqual({ state: "unavailable" });
});

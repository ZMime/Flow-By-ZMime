import { z } from "zod";

const config = z.strictObject({
  account: z.string().regex(/^[a-f0-9]{32}$/),
  script: z.string().regex(/^[a-zA-Z0-9_-]{1,255}$/),
  token: z.string().regex(/^[!-~]{1,1024}$/),
  plan: z.enum(["free", "paid"]),
});
const count = z.number().nonnegative();
const response = z.object({
  errors: z.array(z.unknown()).length(0).nullish(),
  data: z.object({
    viewer: z.object({
      accounts: z
        .array(
          z.object({
            workersInvocationsAdaptive: z
              .array(
                z.object({
                  dimensions: z.object({ status: z.string() }),
                  sum: z.object({
                    requests: count,
                    errors: count,
                    subrequests: count,
                  }),
                }),
              )
              .max(99),
          }),
        )
        .length(1),
    }),
  }),
});
const query = `query Usage($accountTag: string, $datetimeStart: string, $datetimeEnd: string, $scriptName: string) {
 viewer { accounts(filter: {accountTag:$accountTag}) {
 workersInvocationsAdaptive(limit:100, filter:{scriptName:$scriptName, datetime_geq:$datetimeStart, datetime_leq:$datetimeEnd}) {
 dimensions { status }
 sum { requests errors subrequests }
 }
 } }
}`;
// Workers limits, checked 2026-12-23. This is a plan reference, never a billing estimate.
const freeRequests = 100_000;
export async function workerMetrics(
  raw?: string,
  send: typeof fetch = fetch,
  now = new Date(),
) {
  if (!raw) return { state: "disabled" } as const;
  let settings: z.infer<typeof config>;
  try {
    settings = config.parse(JSON.parse(raw));
  } catch {
    return { state: "invalid" } as const;
  }
  const { account, script, token, plan } = settings;
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  try {
    const result = await send("https://api.cloudflare.com/client/v4/graphql", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({
        query,
        variables: {
          accountTag: account,
          scriptName: script,
          datetimeStart: start.toISOString(),
          datetimeEnd: now.toISOString(),
        },
      }),
    });
    if ([401, 403].includes(result.status)) return { state: "denied" } as const;
    if (!result.ok) return { state: "unavailable" } as const;
    const rows = response.parse(await result.json()).data.viewer.accounts[0]
      .workersInvocationsAdaptive;
    if (!rows.length) return { state: "empty" } as const;
    let requests = 0,
      errors = 0,
      subrequests = 0,
      cpuFailures = 0;
    for (const row of rows) {
      requests += row.sum.requests;
      errors += row.sum.errors;
      subrequests += row.sum.subrequests;
      if (row.dimensions.status === "exceededCpu")
        cpuFailures += row.sum.requests;
    }
    return {
      state: "ready",
      requests,
      errors,
      subrequests,
      cpuFailures,
      limit: plan === "free" ? freeRequests : null,
      warning: plan === "free" && requests >= freeRequests * 0.8,
    } as const;
  } catch {
    return { state: "unavailable" } as const;
  }
}

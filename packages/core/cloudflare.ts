import { z } from "zod";

const id = z.string().regex(/^[0-9a-f]{32}$/);
const name = z
  .string()
  .max(253)
  .regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
  );
const settings = z.strictObject({
  account: id,
  script: z.string().regex(/^[a-zA-Z0-9_-]{1,255}$/),
  token: z.string().regex(/^[!-~]{1,1024}$/),
});
export type Connection = z.infer<typeof settings>;
const envelope = z.object({
  success: z.literal(true),
  result: z.unknown(),
  result_info: z
    .object({
      page: z.int().positive().optional(),
      total_pages: z.int().nonnegative().optional(),
      total_count: z.int().nonnegative().optional(),
      per_page: z.int().positive().optional(),
    })
    .nullish(),
});
const zone = z.object({
  id,
  name,
  status: z.string(),
  account: z.object({ id }),
  name_servers: z.array(name).nullish(),
});
const domain = z.object({
  id,
  hostname: name,
  service: z.string(),
  zone_id: id,
  environment: z.string(),
  enabled: z.boolean().optional(),
});
const dns = z.object({
  name: z.string(),
  type: z.string().regex(/^[A-Z0-9]+$/),
});
const route = z.object({ pattern: z.string().min(1) });
const cert = z.object({
  hosts: z.array(z.string()),
  status: z.string(),
  certificates: z
    .array(
      z.object({
        expires_on: z.string().nullish(),
        status: z.string().optional(),
        hosts: z.array(z.string()).optional(),
      }),
    )
    .nullish(),
});
// Keep build commands, variables, request details and author identity out
// of the dashboard, including on errors.
const buildList = z
  .array(
    z.object({
      build_uuid: z.uuid(),
      created_on: z.iso.datetime({ offset: true }),
      status: z
        .enum(["queued", "initializing", "running", "stopped"])
        .optional(),
      build_outcome: z
        .enum(["success", "fail", "skipped", "cancelled", "terminated"])
        .nullish(),
    }),
  )
  .max(10);
const deployments = z.object({
  deployments: z.array(
    z.object({
      id: z.uuid(),
      created_on: z.iso.datetime({ offset: true }),
      versions: z
        .array(
          z.object({
            version_id: z.uuid(),
            percentage: z.number().min(0).max(100),
          }),
        )
        .min(1),
    }),
  ),
});
export class ProviderError extends Error {}
function stop(message: string): never {
  throw new ProviderError(message);
}
function checked<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    stop("Unexpected Cloudflare response. Check the API and retry.");
  return result.data;
}
function covers(pattern: string, host: string) {
  return (
    pattern === host ||
    (pattern.startsWith("*.") &&
      host.slice(host.indexOf(".")) === pattern.slice(1))
  );
}
function matchesRoute(pattern: string, host: string) {
  const authority = pattern
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .split("/")[0];
  return (
    authority === host ||
    (authority.startsWith("*") && host.endsWith(authority.slice(1)))
  );
}
export function cloudflare(input: Connection, send: typeof fetch = fetch) {
  const parsed = settings.safeParse(input);
  if (!parsed.success)
    stop("Check the account ID, script name and token configuration.");
  const { account, script, token } = parsed.data;
  const workers = "/accounts/" + account + "/workers";
  const bindings = workers + "/domains";
  async function request(path: string, method = "GET", body?: unknown) {
    try {
      const res = await send("https://api.cloudflare.com/client/v4" + path, {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if ([401, 403].includes(res.status))
        stop(
          "Cloudflare denied access. Check token expiry and resource permissions.",
        );
      if (res.status === 429)
        stop("Cloudflare rate limit reached. Wait before retrying.");
      if (!res.ok)
        stop(
          "Cloudflare request failed (HTTP " +
            res.status +
            "). Refresh the current state before retrying.",
        );
      if (method === "DELETE" && res.status === 204)
        return { result: null, result_info: null };
      return checked(envelope, await res.json());
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      stop(
        "Cloudflare unavailable. Recheck the current state before retrying.",
      );
    }
  }
  async function list<T>(path: string, schema: z.ZodType<T>, paged = false) {
    const rows: T[] = [];
    let total: number | undefined;
    for (let page = 1; page <= 30; page++) {
      const suffix =
        (path.includes("?") ? "&" : "?") + "page=" + page + "&per_page=50";
      const { result, result_info: info } = await request(
        path + (paged ? suffix : ""),
      );
      const batch = checked(z.array(schema), result);
      rows.push(...batch);
      if (info?.page !== undefined && info.page !== page)
        stop("Inconsistent Cloudflare page. Refresh and retry.");
      if (total !== undefined && total !== info?.total_count)
        stop("Cloudflare records changed. Refresh and retry.");
      total = info?.total_count;
      if (paged && info?.total_pages === undefined && total === undefined)
        stop("Missing pagination information. Check records manually.");
      if (
        (info?.total_pages ?? 0) > page ||
        (total !== undefined && rows.length < total)
      ) {
        if (!paged || !batch.length)
          stop("Incomplete Cloudflare listing. Check records manually.");
        continue;
      }
      if (total !== undefined && rows.length !== total)
        stop("Inconsistent Cloudflare count. Refresh and retry.");
      return rows;
    }
    stop("Cloudflare listing too large. Narrow the token scope.");
  }
  async function zones() {
    const items = await list("/zones?account.id=" + account, zone, true);
    if (items.some((x) => x.account.id !== account))
      stop("Unexpected zone account. Verify token scope.");
    return items;
  }
  async function inspect(host: string) {
    if (!name.safeParse(host).success)
      stop("Enter one lowercase public hostname.");
    const candidates = (await zones())
      .filter((x) => host === x.name || host.endsWith("." + x.name))
      .sort((a, b) => b.name.length - a.name.length);
    const selected = candidates[0];
    if (!selected || candidates[1]?.name === selected.name)
      stop("No unique authorized zone. Check the account and zone access.");
    const base = "/zones/" + selected.id;
    const names = [host];
    for (let n = host; n !== selected.name;) {
      n = n.slice(n.indexOf(".") + 1);
      names.push("*." + n);
      if (n !== selected.name) names.push(n);
    }
    if (names.length > 13)
      stop("Too many subdomain levels. Check DNS manually.");
    const [all, records, routes, packs] = await Promise.all([
      list(bindings, domain),
      Promise.all(
        names.map(async (n) => {
          const entries = await list(
            base + "/dns_records?name=" + encodeURIComponent(n),
            dns,
            true,
          );
          if (entries.some((x) => x.name.toLowerCase() !== n))
            stop("Unexpected DNS response. Check records manually.");
          return entries.filter(
            (x) =>
              n === host ||
              (n.startsWith("*.")
                ? ["A", "AAAA", "CNAME", "HTTPS", "SVCB"].includes(x.type)
                : ["NS", "CNAME", "DNAME"].includes(x.type)),
          );
        }),
      ),
      list(base + "/workers/routes", route),
      list(base + "/ssl/certificate_packs?status=all", cert),
    ]);
    const found = all.filter((x) => x.hostname === host);
    if (found.length > 1)
      stop("Multiple bindings found. Check this hostname manually.");
    const binding = found[0];
    const own =
      !!binding &&
      binding.service === script &&
      binding.environment === "production" &&
      binding.zone_id === selected.id;
    const conflicts: string[] = [];
    if (selected.status !== "active")
      conflicts.push("Zone is not active. Verify nameservers and ownership.");
    if (binding && !own)
      conflicts.push(
        "Already assigned to another Worker, environment or zone.",
      );
    if (own && binding.enabled === false)
      conflicts.push("This Worker binding is disabled.");
    if (routes.some((x) => matchesRoute(x.pattern, host)))
      conflicts.push("A Worker route may intercept requests.");
    const entries = records.flat();
    if (entries.some((x) => x.name !== host))
      conflicts.push(
        "Check wildcard DNS or a delegated subdomain before changing traffic.",
      );
    if (
      entries.some(
        (x) =>
          x.name === host &&
          (["A", "AAAA", "CNAME", "NS", "HTTPS", "SVCB", "DNAME"].includes(
            x.type,
          ) ||
            (!binding && !["TXT", "MX", "CAA", "SPF"].includes(x.type))),
      ) &&
      !own
    )
      conflicts.push(
        "Existing DNS records may serve traffic. Review them with the zone owner.",
      );
    const certificates = packs
      .filter((p) => p.hosts.some((h) => covers(h, host)))
      .map((p) => ({
        status: p.status,
        expires: (p.certificates ?? [])
          .filter((c) => !c.hosts || c.hosts.some((h) => covers(h, host)))
          .map((c) => c.expires_on)
          .filter((x): x is string => !!x && Number.isFinite(Date.parse(x))),
      }));
    return {
      host,
      zone: selected.name,
      zoneId: selected.id,
      status: selected.status,
      nameservers: selected.name_servers ?? [],
      records: entries,
      conflicts,
      binding: binding ? (own ? "matched" : "other") : "missing",
      bindingId: own ? binding.id : null,
      certificates,
    };
  }
  async function history() {
    const result = checked(
      deployments,
      (await request(workers + "/scripts/" + script + "/deployments")).result,
    );
    return result.deployments
      .sort((a, b) => Date.parse(b.created_on) - Date.parse(a.created_on))
      .slice(0, 5);
  }
  return {
    zones,
    inspect,
    history,
    async builds(workerTag: string) {
      if (!id.safeParse(workerTag).success)
        stop("Check the configured Worker script tag.");
      const { result, result_info } = await request(
        "/accounts/" +
          account +
          "/builds/workers/" +
          workerTag +
          "/builds?page=1&per_page=10",
      );
      if (result_info?.page !== undefined && result_info.page !== 1)
        stop("Unexpected build history page.");
      return checked(buildList, result).sort(
        (a, b) => Date.parse(b.created_on) - Date.parse(a.created_on),
      );
    },
    async change(
      host: string,
      action: "attach" | "detach",
      confirmation: string,
      verify: (report: Awaited<ReturnType<typeof inspect>>) => Promise<void>,
    ) {
      const before = await inspect(host);
      const expected = [
        action,
        account,
        script,
        host,
        action === "attach" ? before.zoneId : before.bindingId,
      ].join("/");
      if (confirmation !== expected)
        stop("Confirmation mismatch. Inspect the hostname again.");
      if (action === "attach") {
        if (before.binding !== "missing" || before.conflicts.length)
          stop("Resolve conflicts with the zone owner before attaching.");
        await verify(before);
        await request(bindings, "PUT", {
          hostname: host,
          service: script,
          environment: "production",
          zone_id: before.zoneId,
          enabled: true,
          previews_enabled: false,
        });
      } else if (action === "detach" && before.bindingId) {
        await request(bindings + "/" + before.bindingId, "DELETE");
      } else
        stop(
          "Only this Worker's exact production binding can be disconnected.",
        );
      const after = await inspect(host);
      if (
        action === "attach"
          ? after.binding !== "matched"
          : after.binding !== "missing"
      )
        stop("Change not confirmed. Inspect again before retrying.");
      return after;
    },
  };
}
export async function monitor<T>(
  raw: string | undefined,
  check: (
    api: Pick<ReturnType<typeof cloudflare>, "inspect" | "history" | "builds">,
  ) => Promise<T>,
  send: typeof fetch = fetch,
) {
  if (!raw) return { state: "disabled" } as const;
  try {
    const api = cloudflare(JSON.parse(raw), send);
    return { state: "ready", data: await check(api) } as const;
  } catch (error) {
    return {
      state: "error",
      message:
        error instanceof ProviderError
          ? error.message
          : "Check the Cloudflare monitoring secret.",
    } as const;
  }
}

type Provider = ReturnType<typeof cloudflare>;
export type Snapshot<K extends "inspect" | "history" | "builds"> = Awaited<
  ReturnType<typeof monitor<Awaited<ReturnType<Provider[K]>>>>
>;

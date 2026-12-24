import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";

const uuid = z.uuid();
const version = z.object({ version_id: uuid, percentage: z.literal(100) });
const deployment = z.object({
  id: uuid,
  created_on: z.iso.datetime({ offset: true }),
  versions: z.array(z.object({ version_id: uuid, percentage: z.number() })),
});
const binding = z.looseObject({ type: z.string(), name: z.string().min(1) });
const worker = z.object({
  id: uuid,
  resources: z.object({ bindings: z.array(binding) }),
});
const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
export class RolloutError extends Error {}
function ensure(value: unknown, message: string): asserts value {
  if (!value) throw new RolloutError(message);
}
export type Target = {
  account: string;
  script: string;
  database: string;
  bucket: string;
  admin: string;
  sites: string[];
};
type Allocation = { deployment: string; version: string };
type RecordEvent = (event: string, fields: Record<string, string>) => void;
type Probe = { index: string; pages: string[] };
function https(value: string) {
  const url = new URL(value);
  ensure(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      !url.port &&
      url.hostname.includes(".") &&
      !url.hostname.endsWith(".local") &&
      !/^[0-9.]+$/.test(url.hostname),
    "Expected a public HTTPS address.",
  );
  return url;
}
export function checkTarget(target: Target) {
  ensure(
    /^[a-f0-9]{32}$/.test(target.account) &&
      /^[a-zA-Z0-9_-]{1,255}$/.test(target.script),
    "Invalid Worker target.",
  );
  ensure(
    uuid.safeParse(target.database).success && !!target.bucket,
    "Missing provisioned D1 or R2 identifier.",
  );
  ensure(
    https(target.admin).origin === target.admin,
    "Use the exact installation origin.",
  );
  for (const site of target.sites) {
    const u = https(site);
    ensure(
      u.href === site &&
        (u.origin === target.admin
          ? /^\/s\/[0-9a-f-]{36}\/$/.test(u.pathname)
          : u.pathname === "/"),
      "Check the public release address.",
    );
  }
}
export function uploadResult(output: string, script: string) {
  const rows = output
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))
    .filter((x) => x.type === "version-upload");
  ensure(
    rows.length === 1 &&
      rows[0].worker_name === script &&
      rows[0].version === 1,
    "No unambiguous Worker upload receipt.",
  );
  return uuid.parse(rows[0].version_id);
}
export function provider(
  target: Target,
  token: string,
  send: typeof fetch = fetch,
) {
  checkTarget(target);
  ensure(/^[!-~]{1,1024}$/.test(token) && !!token, "Missing Worker token.");
  const base =
    "https://api.cloudflare.com/client/v4/accounts/" +
    target.account +
    "/workers/scripts/" +
    target.script;
  async function api(path: string, body?: unknown) {
    const r = await send(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    ensure(
      r.ok,
      "Worker API rejected the request. Inspect access and deployment status.",
    );
    return z
      .object({ success: z.literal(true), result: z.unknown() })
      .parse(await r.json()).result;
  }
  async function current(): Promise<Allocation> {
    const { deployments } = z
      .object({ deployments: z.array(deployment).nonempty() })
      .parse(await api("/deployments"));
    const [head, second] = deployments.sort(
      (a, b) => Date.parse(b.created_on) - Date.parse(a.created_on),
    );
    ensure(
      !second || Date.parse(head.created_on) > Date.parse(second.created_on),
      "Ambiguous deployment order.",
    );
    ensure(
      head.versions.length === 1 && version.safeParse(head.versions[0]).success,
      "A split rollout is in progress.",
    );
    return { deployment: head.id, version: head.versions[0].version_id };
  }
  async function bindings(id: string) {
    const remote = worker.parse(await api("/versions/" + uuid.parse(id)));
    ensure(remote.id === id, "Version identifier mismatch.");
    const rows = remote.resources.bindings.sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    const db = rows.find((x) => x.name === "DB"),
      bucket = rows.find((x) => x.name === "BUCKET");
    ensure(
      new Set(rows.map((x) => x.name)).size === rows.length &&
        db?.type === "d1" &&
        (db.database_id ?? db.id) === target.database &&
        bucket?.type === "r2_bucket" &&
        bucket.bucket_name === target.bucket &&
        rows.some((x) => x.name === "ASSETS" && x.type === "assets"),
      "Unexpected resource bindings.",
    );
    return rows;
  }
  async function activate(id: string) {
    const body = {
      strategy: "percentage",
      versions: [{ version_id: uuid.parse(id), percentage: 100 }],
    };
    const result = z
      .object({ id: uuid })
      .parse(await api("/deployments", body));
    return { deployment: result.id, version: id };
  }
  async function read(url: string) {
    return send(url, {
      method: "GET",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      headers: { "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(10000),
    });
  }
  async function html(url: string) {
    const response = await read(url);
    ensure(
      response.status === 200 &&
        response.headers.get("content-type")?.startsWith("text/html"),
      "Unexpected website response.",
    );
    const bytes = new Uint8Array(await response.arrayBuffer());
    ensure(
      bytes.length > 0 && bytes.length <= 4000000,
      "Unexpected document size.",
    );
    return digest(bytes);
  }
  async function health(expected: string): Promise<Probe> {
    const state = await read(target.admin + "/api/v1/state");
    ensure(state.status === 200, "Installation health check failed.");
    z.object({
      version: z.literal(expected),
      installed: z.literal(true),
      database: z.literal(true),
      storage: z.literal(true),
      user: z.null(),
      sites: z.array(z.unknown()).length(0),
      workspaces: z.array(z.unknown()).length(0),
    }).parse(await state.json());
    const restricted = await read(target.admin + "/api/v1/infrastructure");
    ensure(
      restricted.status === 401 || restricted.status === 404,
      "Owner endpoint is not isolated.",
    );
    const index = await html(target.admin + "/");
    const pages: string[] = [];
    for (const address of target.sites) pages.push(await html(address));
    return { index, pages };
  }
  return { current, bindings, activate, health };
}
type Client = ReturnType<typeof provider>;
async function unchanged(api: Client, expected: Allocation) {
  ensure(
    isDeepStrictEqual(await api.current(), expected),
    "Deployment changed. No further traffic changes allowed.",
  );
}
async function observe(
  api: Client,
  expected: Allocation,
  release: string,
  sample: Probe,
  pause: () => Promise<void>,
) {
  let healthy = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    await pause();
    try {
      await unchanged(api, expected);
      const result = await api.health(release);
      ensure(
        isDeepStrictEqual(result, sample),
        "Deployed content differs from the verified sample.",
      );
      if (++healthy === 3) {
        await unchanged(api, expected);
        return;
      }
    } catch {
      healthy = 0;
    }
  }
  throw new RolloutError("Could not confirm health and release continuity.");
}
export async function rollout(
  api: Client,
  options: {
    expected: string;
    from: string;
    version: string;
    index: string;
    upload: () => Promise<string>;
    log: RecordEvent;
    pages: string[];
    verify: () => void;
    migration?: { inspect: () => Promise<string>; apply: () => Promise<void> };
    pause?: () => Promise<void>;
  },
) {
  const {
    expected,
    from,
    version: release,
    index,
    upload,
    log,
    pause = () => new Promise<void>((resolve) => setTimeout(resolve, 5000)),
  } = options;
  const before = await api.current();
  ensure(
    before.deployment === uuid.parse(expected),
    "Stale deployment approval.",
  );
  const original = await api.bindings(before.version);
  await options.migration?.inspect();
  const sample = await api.health(from);
  ensure(
    isDeepStrictEqual(sample.pages, options.pages),
    "Live pages differ from the recovery checkpoint.",
  );
  await unchanged(api, before);
  options.verify();
  log("rollout-checkpoint", before);
  const uploaded = uuid.parse(await upload());
  ensure(
    uploaded !== before.version,
    "Worker upload returned the active version.",
  );
  log("rollout-uploaded", { version: uploaded });
  ensure(
    isDeepStrictEqual(original, await api.bindings(uploaded)),
    "Uploaded bindings differ from the active Worker.",
  );
  ensure(
    isDeepStrictEqual(sample, await api.health(from)),
    "Live content changed during upload.",
  );
  await unchanged(api, before);
  options.verify();
  if (options.migration) {
    await options.migration.apply();
    ensure(
      isDeepStrictEqual(sample, await api.health(from)),
      "Previous version unhealthy after expansion.",
    );
    await unchanged(api, before);
    options.verify();
  }
  log("rollout-activating", {
    previous: before.version,
    version: uploaded,
    expected,
  });
  // A lost POST response cannot prove ownership of the new deployment.
  // Never replay the write or roll back an unidentified deployment.
  const next = await api.activate(uploaded);
  try {
    log("rollout-activated", next);
    await observe(api, next, release, { index, pages: sample.pages }, pause);
  } catch {
    await unchanged(api, next);
    log("rollout-restoring", {
      deployment: next.deployment,
      version: before.version,
    });
    const restored = await api.activate(before.version);
    log("rollout-restored", restored);
    await observe(api, restored, from, sample, pause);
    log("rollout-rollback-healthy", restored);
    throw new RolloutError(
      "Health checks failed. Previous Worker restored and verified.",
    );
  }
  log("rollout-healthy", next);
  return next;
}

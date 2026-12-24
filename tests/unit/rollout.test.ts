import { it, expect } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { provider, rollout, uploadResult } from "../../packages/core/rollout";

const admin = "https://admin.example.org",
  site = "https://shop.example.org/";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const target = {
  account: "b".repeat(32),
  script: "flow",
  database: randomUUID(),
  bucket: "example",
  admin,
  sites: [site],
};
const original = randomUUID(),
  candidate = randomUUID(),
  expected = randomUUID();
type Problem =
  | "migration"
  | "bindings"
  | "database"
  | "denied"
  | "conflict"
  | "lost"
  | "split"
  | "unhealthy"
  | "replaced"
  | "changed"
  | "recovery"
  | "page"
  | "forbidden"
  | "old"
  | "stale"
  | "expired"
  | "rollback";
function fixture(problem?: Problem) {
  let version: string = original,
    deployment: string = expected,
    reads = 0,
    uploads = 0,
    checks = 0;
  const calls: string[] = [],
    events: string[] = [],
    probes: string[] = [];
  const send = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input),
      path = new URL(url).pathname;
    expect(init?.redirect).toBe("error");
    if (url.startsWith("https://api.cloudflare.com/")) {
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer sample",
      );
      if (problem === "denied")
        return new Response("private credential", { status: 403 });
      const result = (value: unknown) =>
        Response.json({ success: true, result: value });
      if (path.endsWith("/deployments")) {
        if (init?.method === "POST") {
          const body = JSON.parse(String(init.body));
          version = body.versions[0].version_id;
          expect(body).toEqual({
            strategy: "percentage",
            versions: [{ version_id: version, percentage: 100 }],
          });
          calls.push(version);
          deployment = randomUUID();
          if (problem === "lost") throw Error("connection lost");
          return result({ id: deployment });
        }
        if (problem === "conflict" && uploads > 0) deployment = randomUUID();
        if (problem === "replaced" && calls.length) deployment = randomUUID();
        return result({
          deployments: [
            {
              id: deployment,
              created_on: "2026-01-02T10:00:00Z",
              versions: [
                {
                  version_id: version,
                  percentage: problem === "split" ? 50 : 100,
                },
              ],
            },
          ],
        });
      }
      const id = path.split("/").at(-1);
      return result({
        id,
        resources: {
          bindings: [
            {
              type: "d1",
              name: "DB",
              database_id:
                problem === "database" ? randomUUID() : target.database,
            },
            { type: "r2_bucket", name: "BUCKET", bucket_name: target.bucket },
            { type: "assets", name: "ASSETS" },
            {
              type: "plain_text",
              name: "FLOW_ADMIN_HOST",
              text:
                id === candidate && problem === "bindings"
                  ? "other.example.org"
                  : "admin.example.org",
            },
            { type: "secret_text", name: "FLOW_SETUP_KEY" },
          ],
        },
      });
    }
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    expect(init?.credentials).toBe("omit");
    probes.push(url);
    if (url === admin + "/api/v1/state") {
      reads++;
      return Response.json({
        installed: true,
        user: null,
        sites: [],
        workspaces: [],
        version: version === candidate ? "1.0.1" : "1.0.0",
        database: true,
        storage: !(
          (problem === "unhealthy" && version === candidate) ||
          (problem === "rollback" && calls.length) ||
          problem === "old"
        ),
      });
    }
    if (url === admin + "/api/v1/infrastructure")
      return new Response(null, {
        status: problem === "forbidden" ? 200 : 401,
      });
    const html =
      url === site
        ? (problem === "page" && version === candidate) ||
          (problem === "changed" && uploads)
          ? "changed"
          : "published"
        : version === original
          ? "old"
          : "new";
    return new Response(html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  };
  const client = provider(target, "sample", send as typeof fetch);
  const run = () =>
    rollout(client, {
      migration:
        problem === "migration"
          ? {
              inspect: async () => "pending",
              apply: async () => {
                throw Error("D1 blocked");
              },
            }
          : undefined,
      expected: problem === "stale" ? randomUUID() : expected,
      from: "1.0.0",
      version: "1.0.1",
      index: hash("new"),
      pages: [hash(problem === "recovery" ? "stale" : "published")],
      verify() {
        if (++checks === 2 && problem === "expired") throw Error("expired");
      },
      upload: async () => {
        uploads++;
        return candidate;
      },
      log: (event) => events.push(event),
      pause: async () => {},
    });
  return {
    run,
    events,
    calls,
    probes,
    uploads: () => uploads,
    reads: () => reads,
  };
}
it("validates unchanged resources and three consecutive post-switch samples", async () => {
  const x = fixture();
  expect((await x.run()).version).toBe(candidate);
  expect(x.calls).toEqual([candidate]);
  expect(x.reads()).toBe(5);
  expect(x.events.at(-1)).toBe("rollout-healthy");
  expect(x.probes.filter((p) => p === site)).toHaveLength(5);
});
it.each([
  "denied",
  "database",
  "split",
  "forbidden",
  "old",
  "stale",
  "recovery",
] as const)("stops before upload on %s", async (condition) => {
  const x = fixture(condition);
  await expect(x.run()).rejects.toThrow();
  expect(x.uploads()).toBe(0);
  expect(x.calls).toEqual([]);
});
it.each(["bindings", "conflict", "changed", "expired"] as const)(
  "leaves an unactivated candidate on %s",
  async (condition) => {
    const x = fixture(condition);
    await expect(x.run()).rejects.toThrow();
    expect(x.uploads()).toBe(1);
    expect(x.calls).toEqual([]);
  },
);
it.each(["page", "unhealthy"] as const)(
  "restores and verifies previous code after %s",
  async (condition) => {
    const x = fixture(condition);
    await expect(x.run()).rejects.toThrow("restored and verified");
    expect(x.calls).toEqual([candidate, original]);
    expect(x.events.at(-1)).toBe("rollout-rollback-healthy");
  },
);
it.each(["lost", "replaced"] as const)(
  "does not overwrite an uncertain or competing deployment on %s",
  async (condition) => {
    const x = fixture(condition);
    await expect(x.run()).rejects.toThrow();
    expect(x.calls).toEqual([candidate]);
  },
);
it("reports an unhealthy rollback without retrying the switch", async () => {
  const x = fixture("rollback");
  await expect(x.run()).rejects.toThrow("Could not confirm");
  expect(x.events.at(-1)).toBe("rollout-restored");
  expect(x.calls).toEqual([candidate, original]);
});
it("requires an unambiguous structured upload receipt from the intended script", () => {
  const line = JSON.stringify({
    type: "version-upload",
    version: 1,
    worker_name: "flow",
    version_id: candidate,
  });
  expect(uploadResult(line, "flow")).toBe(candidate);
  expect(() => uploadResult(line + "\n" + line, "flow")).toThrow();
  expect(() => uploadResult(line, "wrong")).toThrow();
  expect(() =>
    provider({ ...target, admin: "http://localhost" }, "sample"),
  ).toThrow();
});

it("does not switch traffic after a failed D1 expansion", async () => {
  const x = fixture("migration");
  await expect(x.run()).rejects.toThrow("D1 blocked");
  expect(x.calls).toEqual([]);
  expect(x.events).not.toContain("rollout-activating");
});

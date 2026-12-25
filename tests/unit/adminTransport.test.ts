import { expect, it, vi } from "vitest";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { digest, hashPassword } from "../../packages/auth";
import type { Bindings } from "../../apps/worker/service";
import worker from "../../apps/worker";
// The analytics object is not used by these routes.
vi.mock("../../apps/worker/insights", () => ({ SiteInsights: class {} }));

const origin = "https://admin.example.org";
function local() {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync("migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    db.exec(readFileSync("migrations/" + file, "utf8"));
  const DB = {
    prepare: (sql: string) => ({
      bind: (...args: SQLInputValue[]) => ({
        first: (column?: string) => {
          const row = db.prepare(sql).get(...args);
          return (column ? row?.[column] : row) ?? null;
        },
        all: () => ({ results: db.prepare(sql).all(...args) }),
        run: () => ({ meta: db.prepare(sql).run(...args) }),
      }),
    }),
    batch: (statements: { run: () => unknown }[]) =>
      statements.map((q) => q.run()),
  };
  const env = {
    FLOW_ADMIN_HOST: "admin.example.org",
    DB,
  } as unknown as Bindings;
  const post = (route: string, data: unknown, source = origin, cookie = "") =>
    worker.fetch(
      new Request(origin + "/api/v1/" + route, {
        method: "POST",
        headers: {
          Origin: source,
          "Content-Type": "application/json",
          Cookie: cookie,
        },
        body: JSON.stringify(data),
      }),
      env,
    );
  return { db, env, post };
}
it("issues a fresh host-only production session, persists its digest and revokes it on logout", async () => {
  const { db, post } = local();
  try {
    const password = crypto.randomUUID();
    const email = "owner@example.org";
    db.prepare(
      "INSERT INTO users(id,name,email,password) VALUES('u','Owner',?,?)",
    ).run(email, hashPassword(password));
    db.prepare("INSERT INTO installations VALUES(1,'u',?,1)").run(origin);
    const result = await post(
      "login",
      { email, password },
      origin,
      "__Host-flow=prior",
    );
    expect(result.status).toBe(200);
    const header = result.headers.get("set-cookie")!;
    expect(header).toMatch(/^__Host-flow=[^;]+;/);
    for (const attribute of [
      "Secure",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=86400",
      "Path=/",
    ])
      expect(header.split("; ")).toContain(attribute);
    expect(header.toLowerCase()).not.toContain("domain=");
    const cookie = header.split(";")[0];
    const token = cookie.split("=")[1];
    expect(token).not.toBe("prior");
    expect(db.prepare("SELECT digest FROM sessions").get()?.digest).toBe(
      digest(token),
    );
    expect(await result.text()).not.toContain(token);
    expect(
      db.prepare("SELECT count(*) n FROM audit_logs WHERE action='login'").get()
        ?.n,
    ).toBe(1);
    const wrong = await post(
      "logout",
      {},
      "https://another.example.org",
      cookie,
    );
    expect(wrong.status).toBe(403);
    expect(db.prepare("SELECT count(*) n FROM sessions").get()?.n).toBe(1);
    const signedOut = await post("logout", {}, origin, cookie);
    expect(signedOut.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(db.prepare("SELECT count(*) n FROM sessions").get()?.n).toBe(0);
  } finally {
    db.close();
  }
});
it("limits administrative requests to the configured HTTPS origin with private responses and safe errors", async () => {
  const { db, env, post } = local();
  try {
    for (const address of [
      "http://admin.example.org",
      "https://other.example.org",
    ]) {
      const response = await worker.fetch(
        new Request(address + "/api/v1/state"),
        env,
      );
      expect(response.status).toBe(404);
    }
    const invalid = await post("login", {
      email: "invalid",
      password: "short",
    });
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("x-content-type-options")).toBe("nosniff");
    expect(invalid.headers.get("referrer-policy")).toBe("no-referrer");
    expect(invalid.headers.get("cache-control")).toContain("no-store");
    const policy = invalid.headers.get("content-security-policy");
    for (const item of [
      "script-src 'self'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "form-action 'self'",
    ])
      expect(policy).toContain(item);
    const failure = await worker.fetch(new Request(origin + "/api/v1/state"), {
      ...env,
      DB: {
        prepare() {
          throw Error("private operational detail");
        },
      },
    } as unknown as Bindings);
    expect(failure.status).toBe(503);
    expect(await failure.text()).not.toContain("private operational detail");
  } finally {
    db.close();
  }
});

it.each(["flow.example.com", "flow.username.workers.dev"])(
  "restricts the central dashboard to the installed origin on %s",
  async (host) => {
    const { env, db } = local();
    try {
      env.FLOW_ADMIN_HOST = host.endsWith(".workers.dev") ? undefined : host;
      const installed = "https://" + host;
      db.prepare(
        "INSERT INTO users(id,name,email,password) VALUES('u','Owner','owner@example.org','fixture')",
      ).run();
      db.prepare("INSERT INTO installations VALUES(1,'u',?,1)").run(installed);
      const assets = vi.fn(async () => new Response("local dashboard"));
      const request = (origin: string) =>
        worker.fetch(new Request(origin + "/"), {
          ...env,
          ASSETS: { fetch: assets } as unknown as Fetcher,
        });
      expect(await (await request(installed)).text()).toBe("local dashboard");
      expect(
        (await request("https://unrelated.username.workers.dev")).status,
      ).toBe(404);
      expect((await request("https://other.example.com")).status).toBe(404);
      expect((await request("http://" + host)).status).toBe(404);
      expect(assets).toHaveBeenCalledTimes(1);
    } finally {
      db.close();
    }
  },
);

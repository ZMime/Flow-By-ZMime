import { it, expect, vi } from "vitest";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { Hono } from "hono";
import { accountEmail } from "../../apps/worker/accountEmail";
import { checkChallenge } from "../../apps/worker/challenge";
import type { App, Bindings } from "../../apps/worker/service";
import { verify } from "../../packages/auth";

it("binds the Turnstile verdict to the admin host and action and fails closed", async () => {
  const host = "admin.example.org",
    ok = { success: true, hostname: host, action: "flow_account" };
  for (const change of [
    {},
    { action: "other" },
    { hostname: "public.example.org" },
    { success: false },
  ]) {
    expect(
      await checkChallenge("private", "token", host, async (url, init) => {
        expect(url).toBe(
          "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        );
        expect(init?.redirect).toBe("error");
        expect(String(init?.body)).toContain("response=token");
        return Response.json({ ...ok, ...change });
      }),
    ).toBe(!Object.keys(change).length);
  }
  expect(await checkChallenge("private", "", host)).toBe(false);
});

it("verifies only the account holder, limits delivery and accepts a single competing reset", async () => {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync("migrations")
    .filter((x) => x.endsWith(".sql"))
    .sort())
    db.exec(readFileSync("migrations/" + file, "utf8"));
  db.exec(
    "INSERT INTO users VALUES ('a','A','a@example.org','old','recovery',0),('b','B','b@example.org','old',NULL,0)",
  );
  const env = {
    FLOW_ACCOUNT_EMAIL: JSON.stringify({
      url: "https://mail.example.org/send",
      token: "x".repeat(32),
    }),
    DB: {
      prepare(sql: string) {
        const stmt = db.prepare(sql);
        return {
          bind(...args: SQLInputValue[]) {
            return {
              run: async () => ({ meta: stmt.run(...args) }),
              first: async (field?: string) => {
                const row = stmt.get(...args);
                return field ? row?.[field] : row;
              },
            };
          },
        };
      },
      batch: (list: { run: () => Promise<unknown> }[]) =>
        Promise.all(list.map((x) => x.run())),
    },
  } as unknown as Bindings;
  const api = new Hono<App>();
  api.use("*", async (c, next) => {
    const id = c.req.header("account");
    c.set("user", id ? { id, email: id + "@example.org", name: id } : null);
    c.set("origin", "https://admin.example.org");
    await next();
  });
  api.route("/", accountEmail);
  const tasks: Promise<unknown>[] = [];
  const post = async (path: string, data: unknown = {}, account = "") => {
    const response = await api.request(
      "https://admin.example.org/email/" + path,
      {
        method: "POST",
        headers: { account, "Content-Type": "application/json" },
        body: JSON.stringify(data),
      },
      env,
      {
        waitUntil: (p: Promise<unknown>) => tasks.push(p),
      } as unknown as ExecutionContext,
    );
    await Promise.all(tasks);
    return response.status;
  };
  const sent: { purpose: string; code: string }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    expect(url).toBe("https://mail.example.org/send");
    expect(init.redirect).toBe("error");
    sent.push(JSON.parse(String(init.body)));
    return new Response("ok");
  });
  try {
    const email = "a@example.org";
    expect(await post("send")).toBe(401);
    expect(await post("request", { email })).toBe(202);
    expect(await post("request", { email: "missing@example.org" })).toBe(202);
    expect(sent).toHaveLength(0);
    expect(await post("send", {}, "a")).toBe(200);
    const proof = { code: sent[0].code };
    expect(await post("confirm", proof, "b")).toBe(403);
    expect(await post("confirm", proof, "a")).toBe(200);
    expect(await post("confirm", proof, "a")).toBe(403);
    await Promise.all([post("request", { email }), post("request", { email })]);
    expect(sent).toHaveLength(2);
    const reset = { email, code: sent[1].code, password: "new-local-password" };
    expect(await post("reset", { ...reset, email: "b@example.org" })).toBe(403);
    const statuses = await Promise.all([
      post("reset", reset),
      post("reset", reset),
    ]);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(await post("reset", reset)).toBe(403);
    const row = db.prepare("SELECT * FROM users WHERE id='a'").get()!;
    expect(row.epoch).toBe(1);
    expect(row.recovery).toBeNull();
    expect(verify(reset.password, String(row.password))).toBe(true);
    db.exec("INSERT INTO authenticators VALUES ('a','sealed',1)");
    await post("request", { email });
    expect(await post("reset", { ...reset, code: sent[2].code })).toBe(401);
    db.exec("UPDATE address_challenges SET expires=0");
    expect(await post("reset", { ...reset, code: sent[2].code })).toBe(403);
  } finally {
    vi.unstubAllGlobals();
    db.close();
  }
});

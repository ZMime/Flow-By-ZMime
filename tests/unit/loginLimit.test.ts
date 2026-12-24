import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { reserveLogin, resetLogin } from "../../apps/worker/loginLimit";
import type { C } from "../../apps/worker/service";

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/0001_foundation.sql", "utf8"));
  const headers = new Headers();
  const context = (address: string) =>
    ({
      req: { header: () => address },
      header: (k: string, v: string) => headers.set(k, v),
      env: {
        DB: {
          prepare: (sql: string) => ({
            bind: (...args: SQLInputValue[]) => ({
              first: async (key?: string) => {
                const result = db.prepare(sql).get(...args);
                return key ? result?.[key] : result;
              },
              run: async () => db.prepare(sql).run(...args),
            }),
          }),
        },
      },
    }) as unknown as C;
  return { db, headers, context };
}
const email = "visitor@example.org";
it("shares a bounded sign-in window across networks and case variants without retaining email", async () => {
  const { db, headers, context } = fixture(),
    now = vi.spyOn(Date, "now").mockReturnValue(5000);
  try {
    const requests = await Promise.allSettled(
      Array.from({ length: 12 }, (_, i) =>
        reserveLogin(
          context("192.0.2." + i),
          i % 2 ? email : email.toUpperCase(),
        ),
      ),
    );
    expect(requests.filter((r) => r.status === "fulfilled")).toHaveLength(8);
    expect(headers.get("retry-after")).toBe("600");
    expect(
      JSON.stringify(db.prepare("SELECT * FROM attempts").all()),
    ).not.toContain(email);
    const c = context("other");
    await reserveLogin(c, "another@example.org");
    now.mockReturnValue(604999);
    await expect(reserveLogin(c, email)).rejects.toMatchObject({ status: 429 });
    expect(headers.get("retry-after")).toBe("1");
    now.mockReturnValue(605000);
    await reserveLogin(c, email);
    const late = requests[0];
    if (late.status === "fulfilled") await late.value.run();
    expect(
      db.prepare("SELECT sum(count) total FROM attempts").get()?.total,
    ).toBe(2);
  } finally {
    db.close();
    now.mockRestore();
  }
});
it("returns only the successful slot and clears the account on verified recovery", async () => {
  const { db, context } = fixture(),
    c = context("local");
  try {
    const success = await reserveLogin(c, email);
    for (let i = 0; i < 7; i++) await reserveLogin(c, email);
    await expect(reserveLogin(c, email)).rejects.toMatchObject({ status: 429 });
    await success.run();
    await reserveLogin(c, email);
    await expect(reserveLogin(c, email)).rejects.toMatchObject({ status: 429 });
    await resetLogin(c, email).run();
    await reserveLogin(c, email);
  } finally {
    db.close();
  }
});

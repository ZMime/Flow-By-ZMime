import { expect, it } from "vitest";
import { output } from "../../apps/worker/mcp";
it("pages MCP records by UTF-8 size without dropping records or changing the content envelope", () => {
  const values = ["花".repeat(12000), "c".repeat(32000), "end"];
  const page = (offset: number) =>
    JSON.parse(
      output(values.slice(offset), { offset, limit: 2 }).content[0].text,
    );
  expect(page(0)).toEqual({
    untrusted_content: [values[0]],
    pagination: { offset: 0, next: 1 },
  });
  expect(page(1)).toEqual({
    untrusted_content: values.slice(1),
    pagination: { offset: 1, next: null },
  });
  expect(page(3)).toEqual({
    untrusted_content: [],
    pagination: { offset: 3, next: null },
  });
  expect(() => output(["花".repeat(22000)], { offset: 0, limit: 1 })).toThrow(
    "too large",
  );
});

import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { throttle, type C } from "../../apps/worker/service";

it("limits simultaneous MCP requests by network and time window with a retry delay", async () => {
  const db = new DatabaseSync(":memory:");
  const now = vi.spyOn(Date, "now").mockReturnValue(600000 + 590001);
  try {
    db.exec(readFileSync("migrations/0001_foundation.sql", "utf8"));
    const headers = new Headers();
    let address = "192.0.2.1";
    const c = {
      req: { header: () => address },
      header: (k: string, v: string) => headers.set(k, v),
      env: {
        DB: {
          prepare: (sql: string) => ({
            bind: (...args: SQLInputValue[]) => ({
              first: async (key: string) => db.prepare(sql).get(...args)?.[key],
              run: () => db.prepare(sql).run(...args),
            }),
          }),
          batch: async (rows: { run: () => unknown }[]) =>
            rows.map((row) => row.run()),
        },
      },
    } as unknown as C;
    const hit = () => throttle(c, "mcp", 120);
    const results = await Promise.allSettled(Array.from({ length: 121 }, hit));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(120);
    await expect(hit()).rejects.toMatchObject({ status: 429 });
    expect(headers.get("Retry-After")).toBe("10");
    await throttle(c, "write", 120);
    address = "192.0.2.2";
    await hit();
    address = "192.0.2.1";
    now.mockReturnValue(1200000);
    await hit();
  } finally {
    now.mockRestore();
    db.close();
  }
});

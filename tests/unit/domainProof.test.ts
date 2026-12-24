import { expect, it } from "vitest";
import {
  challenge,
  provesControl,
  checkControl,
} from "../../packages/core/domainProof";
const identity = {
  admin: "admin.example.org",
  host: "store.example.org",
  site: crypto.randomUUID(),
};
const now = Date.UTC(2026, 11, 1, 12);
const proof = challenge(identity, now);
it("scopes DNS control to the site, admin, exact host and two UTC days", () => {
  expect(proof.name).toBe("_flow-verification.store.example.org");
  expect(proof.value).not.toContain(identity.site);
  for (const other of [
    { site: crypto.randomUUID() },
    { host: "example.org" },
    { admin: "other.example.org" },
  ])
    expect(provesControl({ ...identity, ...other }, [proof.value], now)).toBe(
      false,
    );
  expect(provesControl(identity, [proof.value], proof.expires - 1)).toBe(true);
  expect(provesControl(identity, [proof.value], proof.expires)).toBe(false);
  for (const host of [
    "https://other.org",
    "127.0.0.1",
    identity.admin,
    "flow.workers.dev",
    "abc.xyz/",
    "a".repeat(64) + ".com",
  ])
    expect(() => challenge({ ...identity, host })).toThrow();
});
it("only confirms exact TXT answers at a fixed resolver without credentials", async () => {
  const name = proof.name + ".",
    type = 16;
  const base = { Status: 0, TC: false, Question: [{ name, type }] };
  const record = { name, type, data: '"' + proof.value + '"' };
  const read = (value: object) =>
    checkControl(
      identity,
      async (url, init) => {
        expect(url).toBe(
          "https://cloudflare-dns.com/dns-query?name=" +
            proof.name +
            "&type=TXT",
        );
        expect(init).toMatchObject({ credentials: "omit", redirect: "error" });
        return Response.json(value);
      },
      now,
    );
  expect(await read({ ...base, Answer: [record] })).toBe("verified");
  expect(
    await read({
      ...base,
      Answer: [
        {
          ...record,
          data:
            '"' +
            proof.value.slice(0, 10) +
            '" "' +
            proof.value.slice(10) +
            '"',
        },
      ],
    }),
  ).toBe("verified");
  expect(await read({ ...base, Status: 3 })).toBe("pending");
  expect(await read({ ...base, Answer: [{ ...record, data: "other" }] })).toBe(
    "pending",
  );
  for (const value of [
    { Status: 2 },
    { TC: true },
    { Question: [] },
    { Answer: [{ ...record, name: "other.org" }] },
    { Answer: [{ ...record, type: 5 }, record] },
  ])
    expect(await read({ ...base, Answer: [record], ...value })).toBe(
      "unavailable",
    );
  expect(
    await checkControl(
      identity,
      async () => {
        throw Error("private");
      },
      now,
    ),
  ).toBe("unavailable");
});

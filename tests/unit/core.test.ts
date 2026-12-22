import { it, expect } from "vitest";
import { can, setup } from "../../packages/core";
import { hashPassword, verify } from "../../packages/auth";
it("isolates permissions", () => {
  expect(can("viewer", "publish")).toBe(false);
  expect(can("editor", "manage")).toBe(false);
  expect(can("publisher", "edit")).toBe(false);
  expect(can("owner", "manage")).toBe(true);
});
it("rejects partial bootstrap", () =>
  expect(setup.safeParse({ email: "test@local.example" }).success).toBe(false));
it("salts credentials and verifies them", () => {
  const first = hashPassword("secret");
  expect(first).not.toBe(hashPassword("secret"));
  expect(verify("secret", first)).toBe(true);
  expect(verify("wrong", first)).toBe(false);
});

import { budget } from "../../apps/worker/usage";
it("warns at the configured capacity threshold and distinguishes missing data", () => {
  expect(budget(799, "1000").warning).toBe(false);
  expect(budget(800, "1000").warning).toBe(true);
  expect(budget(1300, "1000").percent).toBe(130);
  expect(budget(undefined, "1000").percent).toBeNull();
  expect(budget(900, "0").invalid).toBe(true);
  expect(budget(900).limit).toBeNull();
});

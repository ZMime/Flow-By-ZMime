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

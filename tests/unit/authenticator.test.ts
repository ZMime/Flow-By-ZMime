import { it, expect } from "vitest";
import { Secret, TOTP } from "otpauth";
import { validStep } from "../../apps/worker/authenticator";
it("only accepts fresh codes within one time step", () => {
  const secret = new Secret({ size: 20 }),
    generator = new TOTP({ secret });
  const code = (step: number) =>
    generator.generate({ timestamp: step * 30000 });
  expect(validStep(secret.base32, code(20), 19, 600000)).toBe(20);
  expect(validStep(secret.base32, code(19), 18, 600000)).toBe(19);
  expect(() => validStep(secret.base32, code(20), 20, 600000)).toThrow();
  expect(() => validStep(secret.base32, code(23), 20, 600000)).toThrow();
});

import { it, expect } from "vitest";
import { inflateSync } from "node:zlib";
import { simplePNG } from "../png";
import { optimizePNG } from "../../apps/worker/optimize";
it("keeps exact scanlines and avoids duplicate or larger output", () => {
  const input = simplePNG(),
    result = optimizePNG(input);
  expect(result.length).toBeLessThan(input.length);
  expect(inflateSync(result.subarray(41, -16))).toEqual(Buffer.alloc(32 * 129));
  expect(optimizePNG(result)).toEqual(result);
});
it("rejects malformed, damaged and oversized PNG data", () => {
  const bytes = simplePNG();
  bytes[44] ^= 1;
  expect(() => optimizePNG(bytes)).toThrow(/integrity/);
  expect(() => optimizePNG(simplePNG(1))).toThrow();
  expect(() => optimizePNG(simplePNG(33))).toThrow();
});

import { it, expect } from "vitest";
import { motion, defaultMotion } from "../../packages/engine/motion";
it("limits timing and excludes executable values", () => {
  for (const patch of [
    { duration: 99999 },
    { start: 80, end: 60 },
    { delay: -20 },
    { effect: "url(x)" },
    { css: "body{}" },
  ])
    expect(motion.safeParse({ ...defaultMotion, ...patch }).success).toBe(
      false,
    );
});

it("rejects excessive or unordered intermediate frames", () => {
  const a = { at: 50, x: 5, y: 8, scale: 110, rotate: 6, opacity: 85 };
  expect(motion.safeParse({ ...defaultMotion, points: [a] }).success).toBe(
    true,
  );
  for (const points of [
    [a, a],
    [a, { ...a, at: 3 }],
    [{ ...a, rotate: 180 }],
    Array.from({ length: 6 }, (_, i) => ({ ...a, at: i + 1 })),
  ])
    expect(motion.safeParse({ ...defaultMotion, points }).success).toBe(false);
});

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

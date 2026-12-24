import { expect, it } from "vitest";
import { hostingPlan } from "../../packages/core/hosting";
it("uses stable names across transfers and scopes independent deployment to a single site", () => {
  const ids = Array.from({ length: 10 }, () => crypto.randomUUID());
  const plan = hostingPlan(crypto.randomUUID(), ids, "1.0.0");
  const resources = plan.targets.flatMap((t) => [
    t.worker,
    t.d1.name,
    t.r2.name,
  ]);
  expect(new Set(resources).size).toBe(30);
  for (const resource of resources)
    expect(resource).toMatch(/^flow-[wdb]-[0-9a-z]{25}$/);
  const target = plan.targets[0];
  expect(
    hostingPlan(crypto.randomUUID(), [target.site], "1.0.0").targets,
  ).toEqual([target]);
  expect(target.deployment.scope).toBe(target.site);
  expect(target.deployment.promotion).toBe("manual");
});
it("fails closed on invalid or ambiguous targets", () => {
  const id = crypto.randomUUID();
  for (const ids of [
    [],
    ["bad"],
    [id, id],
    Array.from({ length: 11 }, () => crypto.randomUUID()),
  ])
    expect(() => hostingPlan(id, ids, "1")).toThrow();
});

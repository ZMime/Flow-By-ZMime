import { it, expect } from "vitest";
import { tasks } from "../../apps/admin/tasks";
it("scopes setup and advanced guidance to the current website and installation owner", () => {
  const targets = (...args: Parameters<typeof tasks>) =>
    tasks(...args).map((t) => t.target);
  expect(targets(false, false)).not.toContain("website");
  expect(targets(false, true)).toContain("website");
  expect(targets(true, true)).toContain("updates");
  expect(targets(false, true, "owner")).not.toContain("infrastructure");
  for (const role of ["editor", "viewer", "publisher"] as const) {
    const list = targets(false, true, role);
    for (const restricted of [
      "usage",
      "keys",
      "mcp",
      "analytics",
      "people",
      "inbox",
      "extensions",
      "backups",
      "domains",
    ])
      expect(list).not.toContain(restricted);
    expect(list.includes("media")).toBe(role === "editor");
    expect(
      tasks(false, true, role).some((t) => t.label.startsWith("Publish")),
    ).toBe(role === "publisher");
  }
  for (const role of ["owner", "admin"] as const) {
    const list = tasks(true, true, role);
    expect(new Set(list.map((t) => t.label)).size).toBe(list.length);
    expect(list.map((t) => t.target)).toEqual(
      expect.arrayContaining([
        "keys",
        "mcp",
        "analytics",
        "people",
        "inbox",
        "extensions",
        "backups",
        "domains",
        "seo",
        "infrastructure",
        "updates",
      ]),
    );
  }
});
import { capacityRows, copyLimits } from "../../packages/core/capacity";
it("distinguishes full and overflowing backups from advance warnings", () => {
  const rows = capacityRows({
    ...copyLimits,
    images: 9,
    pages: 20,
    items: 41,
    posts: 0,
    archived: 0,
    imagesBytes: 0,
    backups: 0,
    releases: 0,
    versions: 0,
    submissions: 0,
  });
  expect(Object.fromEntries(rows.map((r) => [r.key, r.level]))).toEqual({
    images: "ok",
    pages: "near",
    items: "over",
    files: "full",
    collections: "full",
    fileBytes: "full",
  });
});

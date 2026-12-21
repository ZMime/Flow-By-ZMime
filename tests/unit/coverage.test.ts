import { it, expect } from "vitest";
import { translationStatus } from "../../packages/engine/coverage";
it("reports group coverage across active locales without mixing posts and pages", () => {
  const root = {
    kind: "page" as const,
    archived: 0,
    language: null,
    translationKey: "home",
  };
  const ar = { ...root, language: "ar" };
  expect(
    translationStatus(root, [root, { ...ar, kind: "post" }], "en"),
  ).toContain("Missing ar");
  expect(translationStatus(ar, [ar, ar], "en")).toContain(
    "Duplicate ar · Missing en",
  );
  expect(
    translationStatus(
      root,
      [ar, root, { ...ar, archived: 1, language: "fr" }],
      "en",
    ),
  ).toContain("Complete for 2 locales");
});

import { it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { templates } from "../../packages/core";
import { starter } from "../../packages/engine";
import { render } from "../../packages/engine/render";
it.each(templates)("renders %s within the initial HTML budget", (template) => {
  const html = render(
    starter({
      name: "Orchid",
      kind: "Business",
      locale: "en",
      timezone: "UTC",
      template,
    }),
    "en",
    "https://example.org/",
    "_media/",
    [],
  );
  expect(Buffer.byteLength(html)).toBeLessThan(200000);
  expect(html).not.toContain("<script");
  mkdirSync("output/performance", { recursive: true });
  writeFileSync("output/performance/" + template.toLowerCase() + ".html", html);
});

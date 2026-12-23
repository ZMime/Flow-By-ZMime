import { it, expect } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { templates } from "../../packages/core";
import { starter } from "../../packages/engine";
import { render } from "../../packages/engine/render";
it.each(templates)("renders %s within the initial HTML budget", (template) => {
  const page = starter({
    name: "Orchid",
    kind: "Business",
    locale: "en",
    timezone: "UTC",
    template,
  });
  // Stable test-only IDs keep repeated compiler fixtures byte-comparable.
  const ids = new Map(
    page.document.blocks.map((block, index) => [
      block.id,
      "00000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
    ]),
  );
  for (const block of page.document.blocks) {
    block.id = ids.get(block.id)!;
    if (block.parent) block.parent = ids.get(block.parent)!;
  }
  const html = render(page, "en", "https://example.org/", "_media/", []);
  expect(Buffer.byteLength(html)).toBeLessThan(200000);
  expect(html).not.toContain("<script");
  mkdirSync("output/performance", { recursive: true });
  writeFileSync("output/performance/" + template.toLowerCase() + ".html", html);
});

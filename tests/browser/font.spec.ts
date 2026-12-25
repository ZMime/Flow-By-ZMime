import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { inspectResource } from "../../apps/worker/resources";

test("prepared WOFF2 is accepted by Media and loads in a browser", async ({
  page,
}, info) => {
  const original =
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
  const sample = info.outputPath("coverage.txt");
  const destination = info.outputPath("small.woff2");
  writeFileSync(sample, "Orchid Café 0123456789");
  execFileSync(process.execPath, [
    "scripts/static-assets.mjs",
    "subset",
    original,
    sample,
    destination,
  ]);
  const font = readFileSync(destination);
  expect(font.length).toBeLessThan(readFileSync(original).length);
  const data = font.toString("base64");
  expect(
    inspectResource({ name: "small.woff2", format: "woff2", data }).id,
  ).toMatch(/^[a-f0-9]{64}\.woff2$/);
  const status = await page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const face = await new FontFace("Prepared", bytes.buffer).load();
    document.fonts.add(face);
    return [face.status, document.fonts.check("24px Prepared", "Orchid Café")];
  }, data);
  expect(status).toEqual(["loaded", true]);
});

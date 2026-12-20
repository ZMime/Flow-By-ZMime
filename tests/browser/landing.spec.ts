import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "node:fs";
test("standalone landing page fits desktop and phone", async ({ page }) => {
  await page.setContent(readFileSync("landing/index.html", "utf8"));
  await expect(
    page.getByRole("link", { name: "Deploy to Cloudflare" }).first(),
  ).toHaveAttribute(
    "href",
    "https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/Flow-By-ZMime",
  );
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.screenshot({
      path: "output/playwright/landing-" + width + ".png",
    });
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
    ).toEqual([]);
  }
});

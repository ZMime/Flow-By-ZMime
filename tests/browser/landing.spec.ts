import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "node:fs";
test("standalone landing page fits desktop and phone", async ({ page }) => {
  const start = "https://landing.example.test/";
  const destination =
    "https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/Flow-By-ZMime";
  const html = readFileSync("landing/index.html", "utf8");
  // Exercise the real anchors without making a deployment request.
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url === start)
      return route.fulfill({ contentType: "text/html", body: html });
    if (url === destination)
      return route.fulfill({
        contentType: "text/html",
        body: "Deployment handoff",
      });
    return route.abort();
  });
  await page.goto(start);
  const buttons = page.getByRole("link", { name: "Deploy to Cloudflare" });
  await expect(buttons).toHaveCount(2);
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
    const link = width === 1440 ? buttons.first() : buttons.last();
    await expect(link).toHaveAttribute("href", destination);
    await link.click();
    await expect(page).toHaveURL(destination);
    await page.goto(start);
  }
});

import { expect, test } from "@playwright/test";
import { templates } from "../../packages/core";
import { starter } from "../../packages/engine";
import { render } from "../../packages/engine/render";

test.use({ javaScriptEnabled: false });
for (const template of templates) {
  test(
    template +
      " works without scripts or external styles on mobile and desktop",
    async ({ page }) => {
      const draft = starter({
        name: "Orchid & Birch",
        kind: "Business",
        locale: "en",
        timezone: "UTC",
        template,
      });
      const url = "https://example.org/";
      const body = render(draft, "en", url, "_media/", []);
      const requests: string[] = [];
      await page.route("**/*", (route) => {
        requests.push(route.request().url());
        if (
          route.request().url() !== url ||
          !route.request().isNavigationRequest()
        )
          return route.abort();
        return route.fulfill({ contentType: "text/html; charset=utf-8", body });
      });
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(url);
      await expect(page).toHaveTitle(draft.title);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        url,
      );
      const meta = (selector: string) => page.locator("meta[" + selector + "]");
      await expect(meta('name="robots"')).toHaveAttribute(
        "content",
        "index,follow",
      );
      await expect(meta('property="og:url"')).toHaveAttribute("content", url);
      await expect(meta('property="og:title"')).toHaveAttribute(
        "content",
        draft.title,
      );
      const description =
        await meta('name="description"').getAttribute("content");
      expect(description?.trim()).toBeTruthy();
      await expect(meta('property="og:description"')).toHaveAttribute(
        "content",
        description!,
      );
      await expect(
        page.locator('script,link[rel="stylesheet"],link[rel="modulepreload"]'),
      ).toHaveCount(0);
      const main = page.getByRole("main");
      await expect(main).toHaveCount(1);
      const heading = main.getByRole("heading", { level: 1 });
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 720 });
        await expect(heading).toBeVisible();
        expect((await heading.innerText()).trim()).toBeTruthy();
        expect(
          await page.locator("html").evaluate((node) => node.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
      expect(requests).toEqual([url]);
    },
  );
}

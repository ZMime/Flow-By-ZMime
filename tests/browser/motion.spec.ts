import { test, expect } from "@playwright/test";
import { starter, element } from "../../packages/engine";
import { defaultMotion } from "../../packages/engine/motion";
import { render } from "../../packages/engine/render";
test("CSS timelines and keyboard disclosures work without client scripts", async ({
  page,
}) => {
  const input = starter({
    name: "FAQ",
    template: "Blank",
    kind: "Blog",
    locale: "en",
    timezone: "UTC",
  });
  const box = element("details", "Hours < & >");
  const link = element("a", "Home");
  link.motion = {
    ...defaultMotion,
    trigger: "hover",
    effect: "zoom",
    duration: 100,
  };
  const scroll = element("p", "Scroll");
  scroll.motion = { ...defaultMotion, trigger: "scroll" };
  const visible = element("p", "Entry");
  visible.motion = { ...defaultMotion, trigger: "view" };
  input.document.blocks.push(
    box,
    element("p", "Always open", {}, box.id),
    link,
    scroll,
    ...Array.from({ length: 8 }, () => element("p", "Space", { padding: 90 })),
    visible,
  );
  const body = render(input, "en", "https://example.org/", "", []);
  expect(body).not.toContain("<script");
  await page.setContent(body);
  await expect(page.getByText("Always open")).toBeHidden();
  await page.locator("summary").press("Enter");
  await expect(page.getByText("Always open")).toBeVisible();
  await page.locator("a").focus();
  await expect(page.locator("a")).not.toHaveCSS("transform", "none");
  await expect(page.getByText("Scroll", { exact: true })).toHaveCSS(
    "animation-name",
    "flow-scroll-rise",
  );
  await page.getByText("Entry").scrollIntoViewIfNeeded();
  await expect(page.getByText("Entry")).toHaveCSS(
    "animation-name",
    "flow-view-rise",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByText("Entry")).toHaveCSS("animation-name", "none");
  await expect(page.locator("a")).toHaveCSS("transform", "none");
});

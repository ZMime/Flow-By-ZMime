import { AxeBuilder } from "@axe-core/playwright";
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
  const points = [{ at: 45, x: 11, y: 7, scale: 112, rotate: 12, opacity: 80 }];
  link.motion.points = points;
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
  const keys = await page
    .locator("a")
    .evaluate((el) =>
      (el.getAnimations()[0].effect as KeyframeEffect).getKeyframes(),
    );
  expect(keys.map((k) => k.offset)).toEqual([0, 0.45, 1]);
  expect(keys[1].transform).toContain("rotate(12deg)");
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

import { pattern } from "../../packages/engine/patterns";
test("section patterns support keyboard navigation and independent native controls", async ({
  page,
}) => {
  const input = starter({
    name: "Patterns",
    locale: "en",
    kind: "Business",
    timezone: "UTC",
    template: "Blank",
  });
  const pop = element("button", "Show hours");
  input.document.blocks = [
    pop,
    element("p", "Open daily", {}, pop.id),
    ...pattern("Accordion"),
    ...pattern("Tabs"),
    ...pattern("Dialog"),
    ...pattern("Carousel"),
    ...pattern("Comparison slider"),
    ...pattern("Mobile menu"),
  ];
  await page.setContent(render(input, "en", "/", "/", []));
  await page.getByRole("button", { name: "Show hours" }).press("Enter");
  await expect(page.getByText("Open daily")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Open daily")).toBeHidden();
  const summary = page.locator("summary");
  const faq = page.getByRole("region", { name: "Frequently asked questions" });
  await expect(faq.locator("summary")).toHaveCount(3);
  await summary.nth(0).press("Enter");
  await expect(summary.nth(0)).toBeFocused();
  await expect(page.getByText("Describe the first step.")).toBeVisible();
  await summary.nth(1).press("Space");
  await expect(page.getByText("Describe the first step.")).toBeHidden();
  await expect(
    page.getByText("Add your location or service area."),
  ).toBeVisible();
  const compare = page.locator(".flow-pair");
  await expect(compare).toHaveCSS("--cut", "50%");
  await page.getByRole("radio", { name: "50%" }).press("ArrowRight");
  await expect(compare).toHaveCSS("--cut", "25%");
  await page.getByRole("radio", { name: "0%", exact: true }).check();
  await expect(compare).toHaveCSS("--cut", "100%");
  const first = page.getByRole("radio", { name: "Overview" });
  await first.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Details" })).toBeChecked();
  await expect(page.locator(".flow-panel").nth(0)).toBeHidden();
  await expect(page.locator(".flow-panel").nth(1)).toBeVisible();
  const open = page.getByRole("button", { name: "More information" });
  await open.press("Enter");
  const modal = page.getByRole("dialog", { name: "More information" });
  await expect(modal).toBeVisible();
  await expect(modal.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toBeHidden();
  await expect(open).toBeFocused();
  await page.getByRole("link", { name: "Slide 2" }).click();
  await expect(page.locator(".flow-slide").nth(1)).toBeInViewport({
    ratio: 0.7,
  });
  const menu = page.getByRole("navigation", { name: "Main navigation" });
  await expect(menu.getByRole("link")).toHaveCount(0);
  await summary.last().press("Space");
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "Home" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(menu.getByRole("link")).toHaveCount(0);
  await summary.last().press("Space");
  await expect(page.getByRole("link", { name: "Contact" })).toBeVisible();
});

test("keyboard visitors can skip navigation to the main heading", async ({
  page,
}) => {
  const d = starter({
    name: "Hours",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
    kind: "Business",
  });
  const nav = element("nav");
  d.document.blocks.unshift(nav, element("a", "Home", {}, nav.id));
  await page.setContent(render(d, "en", "/", "/", []));
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Hours" })).toBeFocused();
});

test("form hints, autofill, conditional choices and consent work from the keyboard", async ({
  page,
}) => {
  const draft = starter({
    name: "Garden",
    template: "Blank",
    kind: "Business",
    locale: "en",
    timezone: "UTC",
  });
  const form = element("form");
  form.form!.fields = [
    {
      type: "text",
      purpose: "given-name",
      label: "First name",
      hint: "Use your preferred name.",
      required: true,
    },
    { type: "checkbox", label: "Request a call", required: false },
    {
      type: "tel",
      label: "Phone",
      required: true,
      whenChecked: 1,
      hint: "Include the country code.",
    },
    {
      type: "radio",
      label: "Best time",
      required: true,
      options: ["Morning", "Evening"],
      whenChecked: 1,
    },
    { type: "email", label: "Email", required: true },
  ];
  draft.document.blocks = [element("h1", "Talk to us"), form];
  await page.setContent(
    render(draft, "en", "/", "/", [], undefined, undefined, "/send/"),
  );
  const contact = page.getByRole("form", { name: "Contact us" });
  const first = contact.getByRole("textbox", { name: /First name/ });
  await expect(first).toHaveAccessibleDescription("Use your preferred name.");
  await expect(first).toHaveAttribute("autocomplete", "given-name");
  const reveal = contact.getByRole("checkbox", { name: "Request a call" });
  await expect(reveal).toHaveAccessibleDescription(
    "Check to show Phone, Best time.",
  );
  const phone = contact.getByRole("textbox", { name: /Phone/ });
  await expect(phone).toHaveCount(0);
  await reveal.press("Space");
  await page.keyboard.press("Tab");
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAccessibleDescription("Include the country code.");
  await expect(phone).toHaveAttribute("autocomplete", "tel");
  await expect(phone).toHaveAttribute("aria-required", "true");
  await page.keyboard.press("Tab");
  await page.keyboard.press("ArrowRight");
  await expect(contact.getByRole("radio", { name: "Evening" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(contact.getByRole("textbox", { name: /Email/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    contact.getByRole("checkbox", { name: /I agree/ }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    contact.getByRole("button", { name: "Send message" }),
  ).toBeFocused();
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  await reveal.press("Space");
  await page.keyboard.press("Tab");
  await expect(contact.getByRole("textbox", { name: /Email/ })).toBeFocused();
});

import { element, type Block, type Style } from "./index";
export const patterns = [
  "Navigation bar",
  "Mobile menu",
  "Dropdown",
  "Hero",
  "Features",
  "Pricing",
  "Testimonial",
  "FAQ",
  "Accordion",
  "Call to action",
  "Contact",
  "Breadcrumbs",
  "Pagination",
  "Carousel",
  "Tabs",
  "Comparison slider",
  "Dialog",
  "Lightbox",
] as const;
export type Pattern = (typeof patterns)[number];
export function pattern(name: Pattern) {
  const blocks: Block[] = [];
  function add(
    tag: Block["tag"],
    text: string,
    parent?: Block,
    style: Style = {},
  ) {
    const b = element(tag, text, style, parent?.id ?? null);
    blocks.push(b);
    return b;
  }
  const accent = "#234b45",
    pale = "#e6f3ef";
  const panel: Style = {
    padding: 28,
    borderRadius: 16,
    backgroundColor: pale,
    color: "#142e2b",
  };
  const row: Style = {
    display: "flex",
    flexWrap: "wrap",
    gap: 22,
    alignItems: "center",
  };
  function link(parent: Block, text: string, path: string, button = false) {
    const a = add(
      "a",
      text,
      parent,
      button
        ? {
            display: "inline-block",
            backgroundColor: accent,
            color: "#ffffff",
            padding: 14,
            borderRadius: 8,
            textDecoration: "none",
            states: {
              hover: { backgroundColor: "#15342e" },
              "focus-visible": { textDecoration: "underline" },
            },
          }
        : {},
    );
    a.href = path;
    return a;
  }
  if (
    name === "Navigation bar" ||
    name === "Mobile menu" ||
    name === "Dropdown"
  ) {
    const nav = add("nav", "", undefined, { ...row, padding: 16 });
    nav.label = name === "Dropdown" ? "Explore" : "Main navigation";
    const menu =
      name === "Navigation bar"
        ? nav
        : add("details", name === "Dropdown" ? "Explore" : "Menu", nav);
    const links =
      menu === nav
        ? nav
        : add("div", "", menu, { display: "grid", gap: 12, padding: 12 });
    link(links, "Home", "");
    link(links, "About", "about");
    link(links, "Contact", "contact");
  } else if (name === "Breadcrumbs" || name === "Pagination") {
    const nav = add("nav", "", undefined, row);
    nav.label = name;
    if (name === "Breadcrumbs") {
      link(nav, "Home", "");
      add("p", "/ Current page", nav);
    } else {
      link(nav, "Previous", "");
      link(nav, "Next", "page/2");
    }
  } else if (name === "Hero" || name === "Call to action") {
    const parent = add("section", "", undefined, { ...panel, padding: 48 });
    parent.mobile = { padding: 20 };
    add(
      name === "Hero" ? "h1" : "h2",
      name === "Hero" ? "Welcome to our studio" : "Plan a visit",
      parent,
      { fontSize: name === "Hero" ? 64 : 40, fluidMin: 30, maxWidth: "20ch" },
    );
    add(
      "p",
      "Tell visitors what they can do here and how to get started.",
      parent,
      { maxWidth: "55ch" },
    );
    link(parent, "Contact us", "contact", true);
  } else if (name === "Contact") {
    const section = add("section", "", undefined, panel);
    add("h2", "Get in touch", section);
    add("form", "", section);
  } else if (name === "Testimonial") {
    const parent = add("aside", "", undefined, panel);
    add("p", "Add a customer quote with their permission.", parent, {
      fontSize: 26,
    });
    add("p", "Name and role", parent, { fontWeight: "600" });
  } else if (name === "FAQ" || name === "Accordion") {
    const parent = add("section", "", undefined, { display: "grid", gap: 12 });
    if (name === "FAQ") add("h2", "Frequently asked questions", parent);
    else {
      parent.widget = "accordion";
      parent.label = "Frequently asked questions";
    }
    for (const [q, a] of [
      ["How do I start?", "Describe the first step."],
      ["Where can I find you?", "Add your location or service area."],
      ["What should I bring?", "List what visitors need."],
    ]) {
      const item = add("details", q, parent, { ...panel, padding: 18 });
      add("p", a, item);
    }
  } else if (name === "Comparison slider") {
    const box = add("div", "", undefined, {});
    box.widget = "slider";
    box.label = "Before and after";
    add("img", "Before", box);
    add("img", "After", box);
  } else if (name === "Dialog" || name === "Lightbox") {
    const parent = add(
      "div",
      name === "Dialog" ? "More information" : "View image",
      undefined,
      {},
    );
    parent.widget = name === "Dialog" ? "dialog" : "lightbox";
    if (name === "Lightbox") add("img", "", parent);
    else {
      add("h2", "Useful details", parent);
      add("p", "Add information for visitors.", parent);
    }
  } else {
    const section = add("section", "", undefined, {
      containerType: "inline-size",
    });
    add(
      "h2",
      name === "Pricing"
        ? "Compare plans"
        : name === "Features"
          ? "What we offer"
          : name === "Tabs"
            ? "Visitor information"
            : "Highlights",
      section,
    );
    const grid = add("div", "", section, {
      display: "grid",
      gridTemplateColumns: "1fr 1fr 1fr",
      gap: 16,
      compactAt: 640,
    });
    grid.mobile = { gridTemplateColumns: "1fr" };
    if (name === "Carousel" || name === "Tabs") {
      grid.widget = name === "Carousel" ? "carousel" : "tabs";
      grid.label = name === "Carousel" ? "Highlights" : "Visitor information";
      grid.style = {};
      grid.mobile = {};
    }
    const titles =
      name === "Pricing"
        ? ["Starter", "Team", "Business"]
        : name === "Features"
          ? ["Planning", "Design", "Delivery"]
          : ["Overview", "Details", "Next steps"];
    for (const [i, title] of titles.entries()) {
      const card = add("article", "", grid, {
        ...panel,
        backgroundColor: i === 1 ? "#f6ede2" : pale,
      });
      add("h3", title, card);
      add(
        "p",
        name === "Pricing"
          ? "Add the price and billing period."
          : "Describe this section for visitors.",
        card,
      );
      if (name === "Pricing") link(card, "Ask about " + title, "contact", true);
    }
  }
  return blocks;
}

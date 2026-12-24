import { Secret, TOTP } from "otpauth";
import { flowClient } from "../../packages/sdk";
import { createHash, sign } from "node:crypto";
import { element } from "../../packages/engine";
import { unzipSync, strFromU8 } from "fflate";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { SignJWT, importJWK } from "jose";
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
test("installation, recovery and tenant boundaries", async ({
  page,
  browser,
  baseURL,
}) => {
  const mail = "owner@example.org",
    password = "test-long-password",
    key = process.env.QA_KEY!;
  const path = "/api/v1/",
    headers = { Origin: baseURL! },
    p = page.request;
  const post = (url: string, data: unknown) =>
    p.post(path + url, { data, headers });
  const site = {
    name: "Orchid",
    template: "Studio",
    kind: "Portfolio",
    locale: "en",
    timezone: "UTC",
  };
  const claim = {
    name: "Admin",
    email: mail,
    password,
    key: "x".repeat(40),
    workspace: "Team",
    site,
  };
  expect((await post("setup", claim)).status()).toBe(403);
  expect((await p.post(path + "setup", { data: claim })).status()).toBe(403);
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  await expect(page.getByText("Connected")).toHaveCount(3);
  await page.screenshot({ path: "output/playwright/welcome.png" });
  const axe = async () =>
    expect(
      (await new AxeBuilder({ page }).analyze()).violations.map((x) => x.id),
    ).toEqual([]);
  await axe();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Get started");
  await fill("Full name", "Admin");
  await page.reload();
  await expect(page.getByLabel("Full name")).toHaveValue("Admin");
  await fill("Setup key", key);
  await fill("Email address", mail);
  await fill("Password", password);
  await button("Continue");
  await fill("Workspace name", "Team");
  await fill("Website name", site.name);
  await page
    .getByRole("combobox", { name: "Website type", exact: true })
    .selectOption(site.kind);
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("fr");
  await page
    .getByRole("combobox", { name: "Time zone", exact: true })
    .selectOption("UTC");
  await button("Blank");
  await page.getByLabel("Plan a custom domain").check();
  await page.getByLabel("Connect an MCP client").check();
  await button("Review setup");
  await expect(page.getByText("Domain, MCP", { exact: true })).toBeVisible();
  await expect(page.getByText("fr", { exact: true })).toBeVisible();
  await button("Back");
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("en");
  await button("Studio");
  await button("Review setup");
  await expect(page.getByText(site.kind, { exact: true })).toBeVisible();
  await expect(page.getByText(site.template, { exact: true })).toBeVisible();
  await button("Create workspace");
  await button("Plan a custom domain");
  await expect(page.getByLabel("Custom hostname")).toBeVisible();
  await button("Close");
  await button("Connect an MCP client");
  await expect(
    page.getByRole("heading", { name: "MCP connections" }),
  ).toBeVisible();
  await button("Close");
  await button("Dismiss steps");
  await button("Activity");
  const events = page.getByRole("combobox", { name: "Show activity" });
  await events.selectOption("saved");
  await expect(events).toHaveValue("saved");
  await expect(page.getByText("No events on this page.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Older events" }),
  ).toBeDisabled();
  await button("Close");
  await button("Websites");
  await expect(
    page.getByRole("heading", { name: "All websites" }),
  ).toBeVisible();
  await expect(page.getByText("Orchid", { exact: true })).toBeVisible({
    timeout: 7000,
  });
  await button("Navigation");
  await expect(
    page.getByRole("button", { name: "Close navigation" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Navigation", exact: true }),
  ).toBeFocused();
  await button("Task guide");
  await page.getByLabel("Find a task").fill("template");
  await page.getByText("Create a website from a template").click();
  await expect(page.getByRole("button", { name: "Open tool" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Task guide" })).toBeFocused();
  await page.setViewportSize({ width: 1400, height: 880 });
  await page.screenshot({ path: "output/playwright/websites.png" });
  await axe();
  expect((await post("setup", { ...claim, key })).status()).toBe(409);
  const state = async () => (await p.get(path + "state")).json();
  expect((await state()).version).toBe(
    JSON.parse((await import("node:fs")).readFileSync("package.json", "utf8"))
      .version,
  );
  const firstSite = (await state()).sites[0];
  expect(firstSite).toMatchObject({ kind: site.kind, template: site.template });
  const a = firstSite.id;
  const workspace = (await (await post("workspaces", { name: "Other" })).json())
    .id;
  const b = (
    await (
      await post("sites", { ...site, name: "Inbox example", workspace })
    ).json()
  ).id;
  expect((await state()).sites).toHaveLength(2);
  const guest = await browser.newContext({ baseURL });
  const g = (url: string, data: unknown) =>
    guest.request.post(path + url, { data, headers });
  expect(
    (await g("sites/" + a + "/archive", { archived: true })).status(),
  ).toBe(401);
  const { code } = await (
    await post("sites/" + a + "/invite", { role: "viewer" })
  ).json();
  const join = { code, name: "Guest", email: "guest@example.org", password };
  expect((await g("join", join)).ok()).toBeTruthy();
  expect((await g("join", join)).status()).toBe(403);
  const workspaceURL = path + "workspaces/" + workspace + "/export";
  expect((await guest.request.get(workspaceURL)).status()).toBe(404);
  const downloads = await Promise.all([
    p.get(workspaceURL),
    p.get(workspaceURL),
  ]);
  for (const response of downloads) {
    expect(response.status()).toBe(200);
    const archive = unzipSync(await response.body());
    expect(Object.keys(archive).sort()).toEqual(
      [b + ".json", "index.json"].sort(),
    );
    expect(JSON.parse(strFromU8(archive[b + ".json"])).source).toBe(b);
    expect(JSON.parse(strFromU8(archive["index.json"])).name).toBe("Other");
  }
  expect(
    (await (await guest.request.get(path + "state")).json()).sites.map(
      (s: { id: string }) => s.id,
    ),
  ).toEqual([a]);
  expect(
    (await g("sites/" + a + "/archive", { archived: true })).status(),
  ).toBe(404);
  expect((await g("sites", { ...site, workspace })).status()).toBe(404);
  expect(
    (
      await guest.request.get(path + "sites/" + b + "/history?category=saved")
    ).status(),
  ).toBe(404);
  expect(
    (await post("sites/" + a + "/archive", { archived: true })).ok(),
  ).toBeTruthy();
  expect(
    (await post("sites/" + a + "/archive", { archived: false })).ok(),
  ).toBeTruthy();
  const pages = "sites/" + a + "/pages";
  const home = (await (await p.get(path + pages)).json())[0];
  const pageURL = pages + "/" + home.id;
  const { title, document, slug, kind, version } = await (
    await p.get(path + pageURL)
  ).json();
  const payload = { title, document, slug, kind, version, archived: false };
  expect((await g(pageURL, payload)).status()).toBe(404);
  expect((await post(pageURL, payload)).ok()).toBeTruthy();
  expect((await post(pageURL, payload)).status()).toBe(409);
  expect(await (await p.get(path + pageURL + "/versions")).json()).toHaveLength(
    2,
  );
  expect(
    (await p.get(path + "sites/" + b + "/pages/" + home.id)).status(),
  ).toBe(404);
  expect((await post(pages, { title, document, slug, kind })).status()).toBe(
    409,
  );
  const collections = "sites/" + a + "/collections";
  const collection = (
    await (
      await post(collections, {
        name: "Reviews",
        fields: [{ label: "Stars", type: "number", required: true }],
      })
    ).json()
  ).id;
  expect(
    (await post(collections + "/" + collection, { data: ["text"] })).status(),
  ).toBe(400);
  expect(
    (await post(collections + "/" + collection, { data: [4] })).ok(),
  ).toBeTruthy();
  expect(
    (
      await post("sites/" + b + "/collections/" + collection, { data: [5] })
    ).status(),
  ).toBe(404);
  await page.getByRole("button", { name: /Orchid/ }).click();
  await page.locator("button.listing").first().click();
  const canvas = page.locator('iframe[title="Page canvas"]');
  await page.getByLabel("Canvas zoom").selectOption("75");
  await expect(canvas).toHaveCSS("zoom", "0.75");
  await page.getByLabel("Canvas width").press("Home");
  await expect(canvas).toHaveCSS("width", "320px");
  await button("Auto width");
  await page.getByLabel("Canvas zoom").selectOption("100");
  await page.getByRole("button", { name: /h1 Orchid/ }).click();
  await page
    .getByRole("button", { name: /h1 Orchid/ })
    .click({ button: "right" });
  await button("Lock layer");
  await button("Delete element");
  await expect(page.getByText(/Unlock the protected layer/)).toBeVisible();
  await button("Commands");
  await button("Unlock layer");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Find a command or layer").fill("Hide at");
  await page.getByLabel("Find a command or layer").press("Enter");
  await expect(page.frameLocator("iframe").locator("h1")).toBeHidden();
  await button("Undo");
  await expect(page.frameLocator("iframe").locator("h1")).toBeVisible();
  const selectionTools = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Selection tools" }) })
    .first();
  await selectionTools.locator("summary").first().click();
  await selectionTools
    .locator('input[type="checkbox"]:enabled')
    .first()
    .check();
  await button("Group selection");
  await expect(page.frameLocator("iframe").locator("div > h1")).toHaveCount(1);
  await button("Copy selection");
  await button("Cut selection");
  await expect(page.frameLocator("iframe").locator("h1")).toHaveCount(0);
  await selectionTools.getByRole("button", { name: /Paste into/ }).click();
  await expect(page.frameLocator("iframe").locator("h1")).toHaveCount(1);
  for (let i = 0; i < 3; i++) await button("Undo");
  await selectionTools.locator("summary").first().click();
  await page.getByText("Section patterns", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Pattern", exact: true })
    .selectOption("Tabs");
  await button("Insert pattern");
  await button("Preview");
  const panelChoice = page
    .frameLocator("iframe")
    .getByRole("radio", { name: "Details" });
  await panelChoice.click();
  await expect(panelChoice).toBeChecked();
  await button("Preview");
  await button("Undo");
  await expect(
    page.frameLocator("iframe").getByText("Visitor information"),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /h1 Orchid/ }).click();
  await page
    .getByRole("textbox", { name: "Text", exact: true })
    .fill("Hello world");
  await expect(
    page.frameLocator("iframe").getByRole("heading", { name: "Hello world" }),
  ).toBeVisible();
  await button("Undo");
  await expect(
    page.frameLocator("iframe").getByRole("heading", { name: "Orchid" }),
  ).toBeVisible();
  await button("Redo");
  await button("Phone landscape");
  await expect(page.locator('iframe[title="Page canvas"]')).toHaveCSS(
    "width",
    "667px",
  );
  await page.getByText("Responsive breakpoints", { exact: true }).click();
  const width = page.getByLabel("landscape width");
  await width.fill("640");
  await width.blur();
  await expect(page.locator('iframe[title="Page canvas"]')).toHaveCSS(
    "width",
    "640px",
  );
  const size = page.getByLabel("font size", { exact: true });
  await size.fill("29");
  await size.blur();
  await expect(
    page.frameLocator("iframe").getByRole("heading", { name: "Hello world" }),
  ).toHaveCSS("font-size", "29px");
  await page.getByText("Search and sharing", { exact: true }).click();
  await page.getByText("Page head metadata", { exact: true }).click();
  const meta = page.getByRole("textbox", { name: "Head tags", exact: true });
  await meta.fill('<meta name="theme-color" content="blue">');
  await expect(
    page.getByRole("button", { name: "Apply metadata" }),
  ).toBeDisabled();
  await meta.fill('<meta name="theme-color" content="#245872">');
  await page.getByRole("button", { name: "Apply metadata" }).click();
  await expect(
    page.frameLocator("iframe").locator('meta[name="theme-color"]'),
  ).toHaveAttribute("content", "#245872");
  await page.getByText("Search and sharing", { exact: true }).click();
  await page.getByText("Paste CSS declarations", { exact: true }).click();
  const css = page.getByRole("textbox", {
    name: "CSS declarations",
    exact: true,
  });
  await css.fill("letter-spacing: 2px; opacity: 4;");
  await expect(
    page.getByRole("button", { name: "Apply CSS", exact: true }),
  ).toBeDisabled();
  await css.fill("letter-spacing: 2px; line-height: 1.25;");
  await page.getByRole("button", { name: "Apply CSS", exact: true }).click();
  await expect(page.frameLocator("iframe").locator("h1")).toHaveCSS(
    "letter-spacing",
    "2px",
  );
  await page.getByText("Size and positioning", { exact: true }).click();
  const dim = page.getByLabel("width", { exact: true });
  const properties = page.getByLabel("CSS custom properties");
  await properties.fill("--flow-title: 240px");
  await properties.blur();
  await dim.fill("var(--flow-title, 100%)");
  await dim.blur();
  await expect(page.frameLocator("iframe").locator("h1")).toHaveCSS(
    "width",
    "240px",
  );
  await dim.fill("calc(100% - 2rem)");
  await dim.blur();
  await page.getByText("Interaction states", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Style state", exact: true })
    .selectOption("hover");
  await page
    .getByRole("combobox", { name: "State decoration", exact: true })
    .selectOption("underline");
  const styledHeading = page
    .frameLocator("iframe")
    .getByRole("heading", { name: "Hello world" });
  await styledHeading.hover();
  await expect(styledHeading).toHaveCSS("text-decoration-line", "underline");
  await button("Desktop");
  await button("Review release");
  await expect(
    page.getByRole("button", { name: "Open release review" }),
  ).toBeDisabled();
  await button("Close");
  await button("Save draft");
  await expect(page.getByText("v3", { exact: true })).toBeVisible();
  await page.screenshot({ path: "output/playwright/designer.png" });
  const reportURL = "**/api/v1/sites/" + a + "/report";
  await page.route(
    reportURL,
    (route) => route.fulfill({ json: { versions: [home.id + ":4"] } }),
    { times: 1 },
  );
  await button("Review release");
  await button("Open release review");
  await expect(
    page.getByText(/This draft changed during review/),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Review website" }),
  ).toHaveCount(0);
  await button("Review release");
  await button("Open release review");
  await expect(
    page.getByRole("dialog", { name: "Review website" }),
  ).toBeVisible();
  await button("Close");
  await button("Toggle fullscreen");
  await expect(
    page.getByRole("button", { name: "Toggle fullscreen" }),
  ).toHaveAttribute("aria-pressed", "true");
  await button("Toggle fullscreen");
  await expect(
    page.getByRole("button", { name: "Toggle fullscreen" }),
  ).toHaveAttribute("aria-pressed", "false");
  await button("Versions");
  await button("Compare v1");
  await expect(
    page.getByRole("region", { name: "Revision changes" }),
  ).toContainText("Changes since v1");
  await page.getByRole("button", { name: /Load v1/ }).click();
  await button("Save draft");
  await expect(page.getByText("v4", { exact: true })).toBeVisible();
  await button("Close designer");
  await page.getByRole("tab", { name: "Blog", exact: true }).click();
  await button("New post");
  const upload = page.getByLabel("HTML or WordPress XML");
  await upload.setInputFiles({
    name: "test.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      '<title>Travel</title><p>Safe content</p><script>bad()</script><img src="/untrusted.png">',
    ),
  });
  await expect(page.locator("input[name=title]")).toHaveValue("Travel");
  await expect(page.locator("fieldset")).not.toContainText("bad()");
  await upload.setInputFiles({
    name: "bad.xml",
    mimeType: "application/xml",
    buffer: Buffer.from("<!DOCTYPE rss><rss/>"),
  });
  await expect(page.getByText(/Remove XML document types/)).toBeVisible();
  await upload.setInputFiles({
    name: "blog.xml",
    mimeType: "application/xml",
    buffer: Buffer.from(
      `<rss xmlns:wp="urn:wp" xmlns:dc="urn:dc" xmlns:content="urn:content"><channel><item><wp:post_type>attachment</wp:post_type><wp:post_id>55</wp:post_id><wp:attachment_url>https://example.org/wp-content/uploads/iris.png</wp:attachment_url></item><item><title>News</title><link>https://example.org/old-news/</link><wp:postmeta><wp:meta_key>_thumbnail_id</wp:meta_key><wp:meta_value>55</wp:meta_value></wp:postmeta><wp:postmeta><wp:meta_key>_yoast_wpseo_metadesc</wp:meta_key><wp:meta_value>Garden preview</wp:meta_value></wp:postmeta><wp:post_type>post</wp:post_type><dc:creator>Writer</dc:creator><category domain="category">Nature</category><category domain="post_tag">Plant</category><content:encoded><![CDATA[<p>Imported story</p><img src='/iris-320x200.png' alt='Purple iris'>]]></content:encoded></item></channel></rss>`,
    ),
  });
  let requested = 0;
  await page
    .context()
    .route("https://example.org/wp-content/uploads/iris.png", async (route) => {
      requested++;
      await route.fulfill({
        status: 200,
        headers: {
          "access-control-allow-origin": "*",
          "content-type": "image/png",
        },
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        ),
      });
    });
  await page.getByLabel("WordPress entry").selectOption("0");
  await expect(page.locator("input[name=title]")).toHaveValue("News");
  await page.getByText(/Fetch WordPress images/).click();
  expect(requested).toBe(0);
  page.once("dialog", (d) => d.accept());
  await button("Fetch image");
  await expect(
    page.getByRole("button", { name: "Downloaded", exact: true }),
  ).toBeVisible();
  expect(requested).toBe(1);
  await expect(
    page.getByText("Featured image · iris.png → iris.png"),
  ).toBeVisible();
  await page.getByLabel("Match local images").setInputFiles({
    name: "iris.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByText("iris-320x200.png → iris.png")).toBeVisible();
  await page.getByLabel("Redirect /old-news").check();
  await page.locator("input[name=slug]").fill("news");
  await button("Create draft");
  await page.getByRole("button", { name: "rich", exact: true }).click();
  await page.locator(".tiptap").fill("New article");
  await expect(page.getByLabel("author", { exact: true })).toHaveValue(
    "Writer",
  );
  await expect(page.getByLabel("category", { exact: true })).toHaveValue(
    "Nature",
  );
  await page.getByLabel("author", { exact: true }).fill("Robin");
  await page.getByLabel("category", { exact: true }).fill("Field & garden");
  await page.getByLabel("Old path").fill("newsroom");
  await button("Add redirect");
  await button("Save draft");
  await expect(page.getByText("v2", { exact: true })).toBeVisible();
  await button("Close designer");
  const pub = "sites/" + a + "/";
  const live = "/s/" + a + "/";
  const get = async (url: string) => (await p.get(path + url)).json();
  const layoutPath = pub + "layouts";
  const layoutInput = {
    title: "Shared cover",
    format: "flow-layout",
    schema: 1,
    revision: 1,
    blocks: [element("h1", "Shared heading")],
  };
  expect((await g(layoutPath, layoutInput)).status()).toBe(404);
  expect((await guest.request.get(path + layoutPath)).status()).toBe(404);
  expect((await post(layoutPath, layoutInput)).status()).toBe(201);
  const [savedLayout] = await get(layoutPath);
  expect(
    (await p.get(path + "sites/" + b + "/layouts/" + savedLayout.id)).status(),
  ).toBe(404);
  expect((await guest.request.get(path + pub + "approvals")).status()).toBe(
    404,
  );
  const draftKey = { label: "Private draft test", scope: "drafts", days: 1 };
  const keyList = await Promise.all([
    post(pub + "keys", draftKey),
    post(pub + "keys", { ...draftKey, scope: "usage" }),
  ]);
  const draftsKey = await keyList[0].json(),
    usageKey = await keyList[1].json();
  const sdk = flowClient(baseURL!, a, draftsKey.secret);
  const other = flowClient(baseURL!, b, draftsKey.secret);
  const totalsClient = flowClient(baseURL!, a, usageKey.secret);
  const spec = await get("integrations/openapi.json");
  expect(Object.keys(spec.paths)).toHaveLength(5);
  await expect(totalsClient.analytics()).rejects.toMatchObject({ status: 403 });
  expect((await p.get(path + "integrations/" + a + "/pages")).status()).toBe(
    401,
  );
  const firstPage = await sdk.pages({ limit: 1 });
  expect(firstPage.next).toBe(1);
  expect((await sdk.pages({ offset: firstPage.next! })).items[0].slug).toBe(
    "blog/news",
  );
  expect(
    (await sdk.pages({ kind: "post", sort: "recent" })).items,
  ).toHaveLength(1);
  expect((await sdk.page(firstPage.items[0].id)).document.schema).toBe(1);
  await expect(other.pages()).rejects.toMatchObject({ status: 403 });
  await expect(sdk.usage()).rejects.toMatchObject({ status: 403 });
  await expect(sdk.pages({ limit: 100 })).rejects.toMatchObject({
    status: 400,
  });
  await expect(totalsClient.pages()).rejects.toMatchObject({ status: 403 });
  expect((await totalsClient.usage()).pages).toBe(2);
  expect((await get(pub + "keys"))[0]).not.toHaveProperty("secret");
  const revokeKey = () => post(pub + "keys/" + draftsKey.id + "/revoke", {});
  expect(
    (await Promise.all([revokeKey(), revokeKey()]))
      .map((x) => x.status())
      .sort(),
  ).toEqual([200, 404]);
  await expect(sdk.pages()).rejects.toMatchObject({ status: 403 });
  await button("API keys");
  await fill("Integration name", "Temporary test");
  await button("Create API key");
  await expect(page.getByLabel("New API key")).toBeVisible();
  await button("Hide key");
  await expect(page.getByLabel("New API key")).toHaveCount(0);
  await button("Close");
  const plugin = {
    api: 1,
    version: 1,
    id: "studio",
    name: "Studio card",
    permissions: [
      "designer.preset",
      "seo.review",
      "dashboard.card",
      "designer.component",
      "cms.choice",
    ],
    dashboard: { title: "Checklist", text: "Check the opening hours." },
    choice: { label: "Status", options: ["Open", "Closed"] },
    component: {
      container: "article",
      style: { padding: 16 },
      children: [{ tag: "h2", text: "Opening hours" }],
    },
    preset: {
      heading: "Studio news",
      text: "Open Fridays",
      style: { padding: 32 },
    },
    seo: { maxTitle: 40, minDescription: 320 },
  };
  const registryPath = pub + "extensions";
  const install = {
    version: 0,
    change: { action: "install", manifest: plugin },
  };
  expect((await g(registryPath, install)).status()).toBe(404);
  expect(
    (
      await post(registryPath, {
        ...install,
        change: {
          ...install.change,
          manifest: { ...plugin, script: "disallowed" },
        },
      })
    ).status(),
  ).toBe(400);
  await button("Extensions");
  await page.getByLabel("Extension manifest").setInputFiles({
    name: "card.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(plugin)),
  });
  await button("Install disabled");
  await button("Enable Studio card");
  await expect(
    page.getByRole("button", { name: "Disable Studio card" }),
  ).toBeVisible();
  await button("Close");
  await expect(page.getByText("Check the opening hours.")).toBeVisible();
  expect((await get(pub + "report")).warnings.join(" ")).toContain(
    "Studio card",
  );
  const upgradePlugin = () =>
    post(registryPath, {
      version: 2,
      change: { action: "install", manifest: { ...plugin, version: 2 } },
    });
  expect(
    (await Promise.all([upgradePlugin(), upgradePlugin()]))
      .map((x) => x.status())
      .sort(),
  ).toEqual([200, 409]);
  expect((await get(pub + "report")).warnings.join(" ")).not.toContain(
    "Studio card",
  );
  expect(
    (
      await post(registryPath, {
        version: 3,
        change: { action: "remove", id: plugin.id },
      })
    ).status(),
  ).toBe(200);
  expect((await get(registryPath)).items).toHaveLength(0);
  expect((await guest.request.get(path + pub + "search-audit")).status()).toBe(
    200,
  );
  expect(
    (await guest.request.get(path + "sites/" + b + "/search-audit")).status(),
  ).toBe(404);
  await page.keyboard.press("Control+k");
  const lookup = page.getByRole("combobox", { name: "Search all websites" });
  await lookup.fill("Check website usage");
  await lookup.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Portable backup limits" }),
  ).toBeVisible();
  await button("Close");
  await page.getByRole("tab", { name: "Pages" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Blog", selected: true }),
  ).toBeFocused();
  await page.keyboard.press("Home");
  await expect(
    page.getByRole("tab", { name: "Pages", selected: true }),
  ).toBeFocused();
  await button("Task guide");
  await page.getByLabel("Find a task").fill("check seo");
  await page.getByText("Check SEO", { exact: true }).click();
  await button("Open tool");
  await expect(page.getByText(/pages eligible for the sitemap/)).toBeVisible();
  await button("Close");
  const review = await get(pub + "report");
  expect(review.guard).toEqual({ budget: 200000, strict: false, version: 0 });
  expect(review.weights[0].diagnostics.css).toBeGreaterThan(0);
  expect(review.weights[0].diagnostics.javascript).toBe(0);
  expect(review.weights[0].html).toBeGreaterThan(0);
  expect(review.weights[0].total).toBe(
    review.weights[0].html + review.weights[0].images,
  );
  expect((await p.get(live)).status()).toBe(404);
  expect(
    (
      await g(pub + "publish", { versions: review.versions, etag: null })
    ).status(),
  ).toBe(404);
  await button("Publish");
  await expect(page.getByText(/Performance Guard · Advisory/)).toBeVisible();
  await page.getByText("Page sizes", { exact: true }).click();
  await expect(page.getByText(/Within the static byte budget/)).toHaveCount(2);
  await button("Publish website");
  await expect(page.getByText("View live website")).toBeVisible();
  const archive = await (await p.get(live + "_archive")).text();
  expect(archive).toContain("Field &amp; garden");
  expect(archive).toContain("Robin");
  expect(archive).toContain(live + "blog/news");
  expect(await (await p.get(live + "blog/news")).text()).toContain(
    "_archive#author-",
  );
  const first = await get(pub + "releases");
  expect(first.active).toBeTruthy();
  expect((await guest.request.get(path + pub + "domains")).status()).toBe(404);
  const providerPath = path + pub + "domains/provider?host=www.example.org";
  expect((await guest.request.get(providerPath)).status()).toBe(404);
  expect((await p.get(providerPath)).status()).toBe(404);
  const reportsForHost = await Promise.all([
    get(pub + "domains"),
    get(pub + "domains"),
  ]);
  expect(reportsForHost[0]).toEqual(reportsForHost[1]);
  expect(reportsForHost[0].published).toBe(baseURL + live);
  const planPath = pub + "domains/plan?host=WWW.example.org";
  expect((await guest.request.get(path + planPath)).status()).toBe(404);
  expect(
    (await p.get(path + pub + "domains/plan?host=bad/path")).status(),
  ).toBe(400);
  const proofPath = pub + "domains/ownership?host=www.example.org";
  expect((await guest.request.get(path + proofPath)).status()).toBe(404);
  expect(
    (await p.get(path + pub + "domains/ownership?host=bad/path")).status(),
  ).toBe(400);
  const plans = await Promise.all([get(planPath), get(planPath)]);
  expect(plans[0]).toEqual(plans[1]);
  expect(plans[0]).toMatchObject({
    configured: false,
    role: "primary",
    host: "www.example.org",
  });
  await button("Domains");
  await fill("Custom hostname", "www.example.org");
  await button("Check mapping");
  await page.getByText("Verify DNS ownership").click();
  await expect(page.getByLabel("TXT record name")).toHaveValue(
    "_flow-verification.www.example.org",
  );
  await expect(page.getByLabel("TXT record value")).toHaveValue(
    plans[0].proof.value,
  );
  await expect(page.getByLabel("Mapping entry")).toHaveValue(
    JSON.stringify({ "www.example.org": a }),
  );
  expect((await get(pub + "domains")).names).toEqual([]);
  await expect(page.getByText(/DNS ownership and TLS/)).toBeVisible();
  await button("Close");
  const mockedHost = "probe.example.org";
  const domainApi = "**/api/v1/" + pub + "domains";
  await page.route(domainApi, (route) =>
    route.fulfill({
      json: {
        ...reportsForHost[0],
        provider: true,
        names: [{ host: mockedHost, role: "primary" }],
      },
    }),
  );
  await page.route(domainApi + "/provider?host=" + mockedHost, (route) =>
    route.fulfill({
      json: {
        state: "ready",
        data: {
          zone: "example.org",
          status: "active",
          binding: "matched",
          records: [{ type: "MX", name: mockedHost }],
          conflicts: ["A Worker route may intercept requests."],
          certificates: [
            { status: "active", expires: ["2020-01-01T00:00:00Z"] },
          ],
        },
      },
    }),
  );
  let probes = 0;
  await page
    .context()
    .route("https://probe.example.org/.well-known/flow-route?*", (route) => {
      const url = new URL(route.request().url());
      expect(route.request().method()).toBe("HEAD");
      expect(route.request().headers().cookie).toBeUndefined();
      const payload = JSON.stringify([
        url.origin,
        a,
        first.active,
        url.searchParams.get("nonce"),
      ]);
      const hash = createHash("sha256").update(payload).digest("hex");
      probes++;
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-expose-headers": "X-Flow-Route",
          "x-flow-route": probes === 1 ? hash : "wrong",
        },
      });
    });
  await button("Domains");
  await button("Check DNS and certificates");
  await expect(
    page.getByText(/Certificate pack · active · Expired/),
  ).toBeVisible();
  await expect(page.getByText(/A Worker route may intercept/)).toBeVisible();
  await button("Check HTTPS route");
  await expect(
    page.getByText(/HTTPS responded with the expected site/),
  ).toBeVisible();
  await button("Check HTTPS route");
  await expect(
    page.getByText(/HTTPS responded with a different route/),
  ).toBeVisible();
  await button("Close");
  await page.unroute(domainApi);
  await page.unroute(domainApi + "/provider?host=" + mockedHost);
  const html = await (await p.get(live)).text();
  const redirect = await p.get(live + "newsroom?src=test", { maxRedirects: 0 });
  expect(redirect.status()).toBe(301);
  expect(redirect.headers().location).toBe(
    baseURL + live + "blog/news?src=test",
  );
  expect(await (await p.get(live + "feed.xml")).text()).toContain(
    "Field &amp; garden",
  );
  expect(await (await p.get(live + "blog/news")).text()).toContain("Robin");
  expect(html).toContain("<title>Orchid</title>");
  expect(html).not.toContain("<script");
  expect(await (await p.get(live + "blog/news")).text()).toContain(
    "New article",
  );
  expect(await (await p.get(live + "sitemap.xml")).text()).toContain(
    live + "blog/news",
  );
  expect((await p.get(live + "unknown")).status()).toBe(404);
  expect(
    (await post(pageURL, { ...payload, title: "Changed", version: 4 })).ok(),
  ).toBeTruthy();
  expect(
    (
      await post(pub + "publish", {
        versions: review.versions,
        etag: first.etag,
      })
    ).status(),
  ).toBe(409);
  expect(await (await p.get(live)).text()).toBe(html);
  const updated = await get(pub + "report");
  expect(
    (
      await post(pub + "publish", {
        versions: updated.versions,
        etag: first.etag,
      })
    ).status(),
  ).toBe(201);
  expect(await (await p.get(live)).text()).toContain("<title>Changed</title>");
  const second = await get(pub + "releases");
  expect(
    (
      await post(pub + "activate", { id: first.active, etag: first.etag })
    ).status(),
  ).toBe(409);
  expect(
    (
      await post(pub + "activate", { id: first.active, etag: second.etag })
    ).ok(),
  ).toBeTruthy();
  expect(await (await p.get(live)).text()).toBe(html);
  expect(
    (
      await post("sites/" + b + "/activate", { id: first.active, etag: null })
    ).status(),
  ).toBe(404);
  expect((await p.get("/s/" + b + "/")).status()).toBe(404);
  const published = await p.get(live);
  expect(published.headers()["content-security-policy"]).toContain("sandbox");
  const auditPage = await page.context().newPage();
  await auditPage.setContent(html);
  expect(
    (await new AxeBuilder({ page: auditPage }).analyze()).violations.map(
      (v) => v.id,
    ),
  ).toEqual([]);
  await auditPage.close();
  const endpoint = baseURL + "/mcp";
  const keypair = await importJWK(JSON.parse(process.env.QA_PRIVATE!), "ES256");
  const jwt = (scope: string, audience = endpoint) =>
    new SignJWT({ scope, client_id: "test" })
      .setProtectedHeader({ alg: "ES256", typ: "at+jwt" })
      .setSubject("agent")
      .setAudience(audience)
      .setIssuer("https://issuer.example.org")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(keypair);
  const rpc = async (bearer: string, name: string, args: object) =>
    p.post("/mcp", {
      headers: {
        Authorization: "Bearer " + bearer,
        Accept: "application/json, text/event-stream",
      },
      data: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      },
    });
  const grant = await (
    await post(pub + "connections", {
      subject: "agent",
      client: "test",
      permission: "edit",
    })
  ).json();
  expect(
    (await p.get("/.well-known/oauth-protected-resource/mcp")).status(),
  ).toBe(200);
  expect(
    (
      await rpc(
        await jwt("flow:read", "https://wrong.example.org"),
        "list_sites",
        {},
      )
    ).status(),
  ).toBe(401);
  const reader = await jwt("flow:read");
  const writer = await jwt("flow:read flow:edit");
  const client = new Client({
    name: "flow-integration-test",
    version: "1.0.0",
  });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(endpoint), {
      requestInit: { headers: { Authorization: "Bearer " + reader } },
    }),
  );
  const discovered = (await client.listTools()).tools;
  for (const tool of discovered)
    expect(tool.inputSchema.additionalProperties, tool.name).toBe(false);
  const tools = discovered.map((t) => t.name);
  expect(tools).toEqual(
    expect.arrayContaining(
      "list_workspaces list_sites get_site create_site clone_site get_site_usage export_site list_pages get_page create_page update_page duplicate_page archive_page get_page_history restore_page_version get_document create_element update_element move_element duplicate_element remove_element update_styles update_responsive_styles create_component update_component insert_component update_design_tokens apply_document_patch list_collections create_collection update_collection list_collection_items create_collection_item update_collection_item import_collection_items list_posts create_post update_post schedule_post manage_categories manage_tags audit_site_seo audit_page_seo get_seo_metadata update_seo_metadata inspect_internal_links suggest_redirects create_redirect validate_structured_data list_assets upload_asset update_asset_metadata optimize_asset find_unused_assets get_performance_report inspect_page_weight audit_performance suggest_optimizations create_preview validate_release publish_site publish_page list_releases compare_releases bulk_update_collection_items rollback_release get_site_analytics get_page_analytics get_form_statistics list_domains get_domain_status diagnose_domain".split(
        " ",
      ),
    ),
  );
  expect(new Set(tools).size).toBe(76);
  expect(tools).toEqual(
    expect.arrayContaining(["list_extension_tools", "run_extension_review"]),
  );
  const documentResult = await client.callTool({
    name: "get_document",
    arguments: { site: a, page: home.id },
  });
  expect(JSON.stringify(documentResult.content)).toContain("Changed");
  const draftRequest = { site: a, page: home.id };
  for (const name of [
    "get_page",
    "get_seo_metadata",
    "inspect_page_weight",
    "get_page_history",
    "audit_page_seo",
  ]) {
    const result = await client.callTool({ name, arguments: draftRequest });
    expect(result.isError, name).toBeFalsy();
    expect(
      (await client.callTool({ name, arguments: { ...draftRequest, site: b } }))
        .isError,
      name,
    ).toBe(true);
  }
  for (const name of [
    "list_posts",
    "inspect_internal_links",
    "get_site",
    "list_domains",
    "diagnose_domain",
    "get_domain_status",
    "list_releases",
    "get_performance_report",
    "audit_performance",
    "suggest_optimizations",
    "audit_site_seo",
  ]) {
    const result = await client.callTool({ name, arguments: { site: a } });
    expect(result.isError, name).toBeFalsy();
    if (name === "get_performance_report")
      expect(JSON.stringify(result.content)).toContain("diagnostics");
    if (name === "list_posts")
      expect(JSON.stringify(result.content)).toContain("blog/news");
    expect(
      (await client.callTool({ name, arguments: { site: b } })).isError,
      name,
    ).toBe(true);
  }
  await client.close();

  const list = await (await rpc(reader, "list_pages", { site: a })).json();
  expect(list.result.content[0].text).toContain(home.id);
  expect(
    (await (await rpc(reader, "list_pages", { site: b })).json()).result
      .isError,
  ).toBe(true);
  const edit = {
    site: a,
    page: home.id,
    element: document.blocks[2].id,
    text: "Assisted edit",
    version: 5,
  };
  expect(
    (await (await rpc(reader, "update_element", edit)).json()).result.isError,
  ).toBe(true);
  expect(
    (await (await rpc(writer, "update_element", edit)).json()).result.content[0]
      .text,
  ).toContain("previous");
  expect((await get(pageURL)).version).toBe(5);
  const committed = { ...edit, dryRun: false, request: crypto.randomUUID() };
  const again = async () =>
    (await (await rpc(writer, "update_element", committed)).json()).result;
  const retryResults = await Promise.all([again(), again()]);
  for (const result of retryResults)
    expect(result.content[0].text).toContain('"version":6');
  expect(
    (
      await (
        await rpc(writer, "update_element", {
          ...committed,
          version: 6,
          text: "Different",
        })
      ).json()
    ).result.isError,
  ).toBe(true);
  expect((await get(pageURL)).version).toBe(6);
  expect((await get(pageURL)).document.blocks[2].text).toBe("Assisted edit");
  const designToken = await jwt("flow:read flow:design");
  const styling = {
    site: a,
    page: home.id,
    element: document.blocks[2].id,
    version: 6,
    patch: { fontSize: 22 },
  };
  const call = async (token: string, name: string, args: object) =>
    (await (await rpc(token, name, args)).json()).result;
  expect((await call(designToken, "update_styles", styling)).isError).toBe(
    true,
  );
  expect(
    (await post(pub + "connections/revoke", { id: grant.id })).ok(),
  ).toBeTruthy();
  expect((await rpc(writer, "update_element", committed)).status()).toBe(403);
  const designGrant = await (
    await post(pub + "connections", {
      subject: "agent",
      client: "test",
      permission: "design",
    })
  ).json();
  expect((await get(pub + "connections")).list[0].permission).toBe("design");
  expect((await call(writer, "update_styles", styling)).isError).toBe(true);
  expect(
    (
      await call(writer, "update_element", {
        ...edit,
        version: 6,
        dryRun: false,
      })
    ).isError,
  ).toBe(true);
  expect(
    (
      await call(designToken, "update_styles", {
        ...styling,
        patch: { backgroundImage: "url(x)" },
      })
    ).isError,
  ).toBe(true);
  expect(
    (await call(designToken, "update_styles", { ...styling, site: b })).isError,
  ).toBe(true);
  expect(
    (await call(designToken, "update_styles", styling)).content[0].text,
  ).toContain("previous");
  expect((await get(pageURL)).version).toBe(6);
  const applyStyle = {
    ...styling,
    dryRun: false,
    request: crypto.randomUUID(),
  };
  expect(
    (await call(designToken, "update_styles", applyStyle)).isError,
  ).toBeFalsy();
  expect(
    (await call(designToken, "update_styles", applyStyle)).content[0].text,
  ).toContain('"version":7');
  expect(
    (
      await call(designToken, "update_responsive_styles", {
        ...applyStyle,
        request: crypto.randomUUID(),
        version: 7,
        breakpoint: "mobile",
        patch: { fontSize: 16 },
      })
    ).isError,
  ).toBeFalsy();
  const styled = (await get(pageURL)).document.blocks[2];
  expect(styled.style.fontSize).toBe(22);
  expect(styled.mobile.fontSize).toBe(16);
  expect(await (await p.get(live)).text()).toBe(html);
  expect(
    (await post(pub + "connections/revoke", { id: designGrant.id })).ok(),
  ).toBe(true);
  expect((await rpc(designToken, "list_sites", {})).status()).toBe(403);
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  expect(
    (
      await post(pub + "media", { name: "bad.svg", base64: "PHN2Zz4=" })
    ).status(),
  ).toBe(400);
  const image = await (
    await post(pub + "media", { name: "image.png", base64: png })
  ).json();
  expect((await p.get(path + pub + "media/" + image.id)).status()).toBe(200);
  expect(
    (await p.get(path + "sites/" + b + "/media/" + image.id)).status(),
  ).toBe(404);
  expect((await g(pub + "backups", {})).status()).toBe(404);
  const detailsPath = "media/" + image.id + "/details";
  const details = { version: 0, folder: "Garden", alt: "Seedling" };
  expect((await g(pub + detailsPath, details)).status()).toBe(404);
  expect((await post("sites/" + b + "/" + detailsPath, details)).status()).toBe(
    409,
  );
  const saveDetails = () => post(pub + detailsPath, details);
  expect(
    (await Promise.all([saveDetails(), saveDetails()]))
      .map((r) => r.status())
      .sort(),
  ).toEqual([200, 409]);
  expect(
    (await get(pub + "media")).find(
      (item: { id: string }) => item.id === image.id,
    ),
  ).toMatchObject({
    ...details,
    version: 1,
    drafts: 0,
    components: 0,
  });
  const move = { folder: "Garden", items: [{ id: image.id, version: 1 }] };
  expect((await g(pub + "media/move", move)).status()).toBe(404);
  const backup = await (await post(pub + "backups", {})).json();
  const saved = await get(pub + "backups/" + backup.id);
  expect(
    saved.images.find((item: { id: string }) => item.id === image.id).data,
  ).toBe(png);
  const mediaExport = path + pub + "backups/" + backup.id + "?format=media";
  expect((await guest.request.get(mediaExport)).status()).toBe(404);
  const mediaZip = unzipSync(await (await p.get(mediaExport)).body());
  expect(
    Buffer.from(mediaZip["images/" + image.id + ".png"]).toString("base64"),
  ).toBe(png);
  expect(saved.items).toHaveLength(1);
  expect(
    (
      await post("sites/" + b + "/backups/" + backup.id + "/restore", {
        name: "Denied",
      })
    ).status(),
  ).toBe(404);
  const restored = await (
    await post(pub + "backups/" + backup.id + "/restore", {
      name: "Recovered copy",
    })
  ).json();
  const copy = "sites/" + restored.id + "/";
  expect(
    (await get(copy + "media")).find(
      (item: { id: string }) => item.id === image.id,
    ),
  ).toMatchObject({
    folder: "Garden",
    alt: "Seedling",
  });
  expect(await get(copy + "pages")).toHaveLength(2);
  expect((await get(copy + "collections"))[0].name).toBe("Reviews");
  expect((await get(copy + "releases")).active).toBeNull();
  expect((await p.get(path + copy + "media/" + image.id)).status()).toBe(200);
  expect(await (await p.get(live)).text()).toBe(html);
  const preview = await (
    await post("imports", { workspace, data: saved })
  ).json();
  expect(preview.items).toBe(1);
  expect((await g("imports", { workspace, data: saved })).status()).toBe(404);
  expect((await g(pub + "clone", { workspace, name: "Hidden" })).status()).toBe(
    404,
  );
  expect(
    (
      await post("imports", {
        workspace,
        data: {
          ...saved,
          images: [{ ...saved.images[0], width: 80 }, ...saved.images.slice(1)],
        },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await post("imports", {
        workspace,
        data: { ...saved, pages: [...saved.pages, saved.pages[0]] },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await post("imports", {
        workspace,
        data: { ...saved, items: [{ ...saved.items[0], data: '["invalid"]' }] },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await post("imports", {
        workspace,
        name: "Different",
        data: { ...saved, site: { ...saved.site, name: "Edited" } },
        checksum: preview.checksum,
      })
    ).status(),
  ).toBe(409);
  const clone = await (
    await post(pub + "clone", { workspace, name: "Cloned" })
  ).json();
  expect(await get("sites/" + clone.id + "/pages")).toHaveLength(2);
  expect(await get("sites/" + clone.id + "/members")).toEqual([]);
  await page.goto("/");
  const secondCopy = await (
    await post(pub + "clone", { workspace, name: "Review copy" })
  ).json();
  expect((await guest.request.get(path + pub + "usage")).status()).toBe(404);
  const usage = await Promise.all([get(pub + "usage"), get(pub + "usage")]);
  expect(usage[0]).toEqual(usage[1]);
  expect(usage[0].media).toBeGreaterThan(0);
  expect((await guest.request.get(path + pub + "capacity")).status()).toBe(404);
  const capacity = await Promise.all([
    get(pub + "capacity"),
    get(pub + "capacity"),
  ]);
  expect(capacity[0]).toEqual(capacity[1]);
  expect(capacity[0].imagesBytes + capacity[0].fileBytes).toBe(usage[0].media);
  expect(capacity[0].pages - capacity[0].archived).toBe(usage[0].pages);
  await page.reload();
  await button("Other");
  await button("Review websites");
  const selectPair = async () => {
    await page.getByRole("checkbox", { name: "Cloned", exact: true }).check();
    await page
      .getByRole("checkbox", { name: "Review copy", exact: true })
      .check();
  };
  await selectPair();
  await button("Run checks");
  await expect(page.getByText(/review notes/)).toHaveCount(2);
  await selectPair();
  await button("Review staging");
  await button("Confirm private staging");
  await expect(page.getByText("Staged privately")).toHaveCount(2);
  const bulkSites = [clone.id, secondCopy.id];
  for (const id of bulkSites)
    expect((await get("sites/" + id + "/releases")).active).toBeNull();
  await button("New review");
  await selectPair();
  await button("Run checks");
  await expect(page.getByText(/review notes/)).toHaveCount(2);
  await selectPair();
  await button("Review publishing");
  await button("Confirm live publication");
  await expect(page.getByText("Published", { exact: true })).toHaveCount(2);
  for (const id of bulkSites)
    expect((await get("sites/" + id + "/releases")).active).toBeTruthy();
  await button("Close");
  await page.goto("/");
  await button("Import website");
  await page.getByLabel("Flow backup").setInputFiles({
    name: "flow.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(saved)),
  });
  await expect(page.getByRole("status")).toContainText("2 pages and posts");
  await fill("New website name", "Reimported");
  await button("Import as new website");
  await expect(page.getByRole("heading", { name: "Reimported" })).toBeVisible();
  await expect(page.getByText("Unpublished", { exact: true })).toBeVisible();
  const imported = (await state()).sites.find(
    (s: { name: string }) => s.name === "Reimported",
  );
  expect(
    (
      await p.get(path + "sites/" + imported.id + "/media/" + image.id)
    ).status(),
  ).toBe(200);
  expect(await (await p.get(live)).text()).toBe(html);
  const base = "sites/" + imported.id + "/";
  expect((await post(base + "extensions", install)).status()).toBe(200);
  expect(
    (
      await post(base + "extensions", {
        version: 1,
        change: { action: "enable", id: plugin.id },
      })
    ).status(),
  ).toBe(200);
  const importCollection = (
    await (
      await post(base + "collections", {
        name: "Inventory",
        fields: [{ label: "Quantity", type: "number", required: true }],
      })
    ).json()
  ).id;
  const importPath = base + "collections/" + importCollection;
  const importRequest = {
    request: crypto.randomUUID(),
    rows: [[1], ["bad"]],
    dryRun: false,
  };
  expect(
    (
      await g(collections + "/" + collection + "/import", importRequest)
    ).status(),
  ).toBe(404);
  expect((await post(importPath + "/import", importRequest)).status()).toBe(
    400,
  );
  expect(await get(importPath)).toHaveLength(0);
  await page.getByRole("tab", { name: "Collections", exact: true }).click();
  await page.getByRole("button", { name: /Inventory/ }).click();
  await page.getByText("Import records").click();
  await page.getByLabel("Records file").setInputFiles({
    name: "items.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Quantity\n25\n30"),
  });
  await expect(page.getByText("Review 2 records")).toBeVisible();
  expect(await get(importPath)).toHaveLength(0);
  await button("Append records");
  await expect(page.getByText("Imported 2 records")).toBeVisible();
  const exportedRecords = await p.get(path + importPath + "?format=json");
  expect(exportedRecords.headers()["content-disposition"]).toContain(
    "flow-records.json",
  );
  expect(await exportedRecords.json()).toEqual([[25], [30]]);
  expect(
    (
      await guest.request.get(
        path + collections + "/" + collection + "?format=json",
      )
    ).ok(),
  ).toBe(false);
  expect(await get(importPath)).toHaveLength(2);
  expect(
    await (await p.get(path + importPath + "?format=csv")).text(),
  ).toContain('"Quantity"\r\n25\r\n30');
  expect(
    (
      await guest.request.get(
        path + collections + "/" + collection + "?format=csv",
      )
    ).status(),
  ).toBe(404);
  expect(
    (await p.get(path + pages + "/" + home.id + "?format=json")).headers()[
      "content-disposition"
    ],
  ).toContain("attachment");
  await page.getByRole("tab", { name: "Media", exact: true }).click();
  await page.getByLabel("Image shape").selectOption("Square");
  await fill("Filter images", "Seedling");
  await page.getByLabel("Media folder").selectOption({ label: "Garden" });
  await expect(page.getByAltText("Seedling")).toBeVisible();
  await page.getByLabel("Media folder").selectOption("");
  const uploader = page.getByLabel("Drop images here or choose files");
  await uploader.setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><script/></svg>',
    ),
  });
  await expect(page.getByText(/Use a simple SVG/)).toBeVisible();
  await uploader.setInputFiles({
    name: "leaf.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32"><rect width="64" height="32" fill="#0d835b"/></svg>',
    ),
  });
  const leaf = page.locator("figure").filter({ hasText: "leaf.png" });
  await leaf.getByText("Image details").click();
  await leaf.getByLabel("Output format").selectOption("webp");
  const converted = page.waitForEvent("download");
  await leaf.getByRole("button", { name: "Convert image" }).click();
  expect((await converted).suggestedFilename()).toBe("32w-leaf.webp");
  await button("Crop image");
  await button("Save crop");
  await expect(page.getByText("Crop leaf.png · 32 × 32")).toBeVisible();
  await page.getByRole("tab", { name: "Pages", exact: true }).click();
  await page.locator("button.listing").first().click();
  await page.getByText("Page templates", { exact: true }).click();
  await page.getByText("Workspace templates", { exact: true }).click();
  await button("Load revisions");
  await button("Review Shared cover · v1");
  await button("Replace draft blocks");
  await expect(page.frameLocator("iframe").locator("h1")).toHaveText(
    "Shared heading",
  );
  await button("Undo");
  await page.getByText("Workspace templates", { exact: true }).click();
  const downloadLayout = page.waitForEvent("download");
  await button("Export template");
  const layoutFile = await downloadLayout;
  expect(layoutFile.suggestedFilename()).toBe("flow-layout-v1.json");
  await page
    .getByLabel("Import template", { exact: true })
    .setInputFiles(await layoutFile.path());
  await button("Replace draft blocks");
  await button("Undo");
  await page.getByText("Page templates", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Insert Studio card component" }),
  ).toBeVisible();
  await button("Insert Studio card preset");
  await expect(
    page.frameLocator("iframe").getByText("Open Fridays"),
  ).toBeVisible();
  await button("Undo");
  const heading = page.frameLocator("iframe").locator("h1");
  await heading.click();
  await heading.dblclick();
  await heading.fill("Inline edit");
  await heading.press("Enter");
  await expect(
    page.getByRole("textbox", { name: "Text", exact: true }),
  ).toHaveValue("Inline edit");
  await button("section");
  await button("+ New color");
  await fill("Library name", "Iris");
  await button("Save to library");
  await expect(page.getByRole("button", { name: "Iris" })).toBeVisible();
  await button("+ Save style");
  await fill("Library name", "Cover");
  await page.getByLabel("Background token").selectOption({ label: "Iris" });
  await button("Save to library");
  await expect(
    page.getByRole("button", { name: "Cover", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await button("Check style usage");
  await expect(page.getByText("0 saved uses")).toBeVisible();
  expect(
    (await guest.request.get(path + base + "design/style-usage")).status(),
  ).toBe(404);
  await button("Duplicate Cover");
  await expect(page.getByLabel("Copy name")).toHaveValue("Cover copy");
  await button("Close");
  await button("+ Save selection");
  await fill("Library name", "Hero");
  await button("Save to library");
  await button("Insert Hero");
  await expect(page.frameLocator("iframe").locator("h1")).toHaveCount(2);
  await button("Undo");
  await button("Link Hero");
  const linkedTitle = page.frameLocator("iframe").locator("h1").last();
  await button("Edit component Hero");
  await page.getByLabel(/^Default h1/).fill("Shared heading");
  await page
    .getByText("Properties, slots and variants", { exact: true })
    .click();
  await fill("Variant name", "Dark");
  await button("Save component");
  await page.getByLabel("Component variant").selectOption({ label: "Dark" });
  await expect(linkedTitle.locator("..")).toHaveCSS(
    "background-color",
    "rgb(36, 24, 87)",
  );
  await expect(linkedTitle).toHaveText("Shared heading");
  await page.getByLabel(/^Override h1/).fill("Unique heading");
  await expect(linkedTitle).toHaveText("Unique heading");
  await button("Detach instance");
  await expect(
    page.getByRole("button", { name: "Detach instance" }),
  ).toHaveCount(0);
  await button("Undo");
  await button("Reset text overrides");
  await expect(linkedTitle).toHaveText("Shared heading");
  await button("Edit component Hero");
  await button("Library history");
  await page.getByRole("button", { name: /Load library v3/ }).click();
  await expect(page.getByLabel(/^Default h1/)).toHaveValue("Inline edit");
  await button("Save component");
  await expect(linkedTitle).toHaveText("Inline edit");
  await button("Delete element");
  await expect(page.frameLocator("iframe").locator("h1")).toHaveCount(1);
  await page.getByLabel("Element type").selectOption("form");
  await button("Add element");
  await page.getByText("Replace with a preset").click();
  await button("Newsletter signup");
  await expect(page.getByLabel("Label", { exact: true })).toHaveCount(1);
  await button("Lead enquiry");
  await page
    .getByLabel("Help text", { exact: true })
    .first()
    .fill("Use your preferred name.");
  await page.getByLabel("Autofill purpose").first().selectOption("given-name");
  const nameField = page
    .frameLocator("iframe")
    .getByRole("textbox", { name: "Name *", exact: true });
  await expect(nameField).toHaveAttribute("autocomplete", "given-name");
  await expect(nameField).toHaveAccessibleDescription(
    "Use your preferred name.",
  );
  await button("Undo");
  await button("Undo");
  await page
    .getByRole("combobox", { name: "Type", exact: true })
    .nth(2)
    .selectOption("checkbox");
  await page
    .getByRole("combobox", { name: "Show field", exact: true })
    .selectOption("2");
  await expect(
    page.frameLocator("iframe").getByLabel("Project brief *"),
  ).toBeHidden();
  await button("Undo");
  await button("Undo");
  await expect(page.getByLabel("Label", { exact: true })).toHaveCount(4);
  await button("Undo");
  await button("Undo");
  await button("Add field");
  await expect(page.getByLabel("Label", { exact: true })).toHaveCount(4);
  await expect(
    page.frameLocator("iframe").getByRole("button", { name: "Send message" }),
  ).toBeDisabled();
  await button("Undo");
  await button("Undo");
  await page.getByLabel("Element type").selectOption("details");
  await button("Add element");
  await page.getByText("Interactions", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Trigger", exact: true })
    .selectOption("load");
  await button("Add keyframe");
  await page.getByRole("slider", { name: "Rotation 1" }).press("ArrowRight");
  await button("Preview");
  const disclosure = page.frameLocator("iframe").locator("details");
  await expect(disclosure).toHaveCSS("animation-name", /^flow-load-rise-/);
  await disclosure.locator("summary").click();
  await expect(disclosure).toHaveAttribute("open", "");
  await button("Preview");
  await button("Undo");
  await button("Undo");
  await button("Undo");
  await button("Undo");
  await page.getByLabel("Element type").selectOption("collection");
  await button("Add element");
  await page
    .getByRole("combobox", { name: "Collection", exact: true })
    .selectOption({ label: "Reviews" });
  await expect(page.frameLocator("iframe").locator("li")).toHaveText("4");
  await button("Save draft");
  await expect(page.getByText("v2", { exact: true })).toBeVisible();
  await page.screenshot({ path: "output/playwright/library.png" });
  await button("Close designer");
  const lib = await get(base + "design");
  expect(lib.version).toBe(5);
  expect(
    (await guest.request.get(path + base + "design/versions/3")).status(),
  ).toBe(404);
  expect(
    (
      await post(base + "design", {
        version: 5,
        data: { ...lib.data, components: [] },
      })
    ).status(),
  ).toBe(400);
  expect((await g(pub + "design", lib)).status()).toBe(404);
  expect((await post(base + "design", { ...lib, version: 1 })).status()).toBe(
    409,
  );
  const earlier = await get(base + "report");
  expect(
    (await post(base + "collections/" + collection, { data: [5] })).ok(),
  ).toBeTruthy();
  expect(
    (
      await post(base + "publish", { versions: earlier.versions, etag: null })
    ).status(),
  ).toBe(409);
  const latest = await get(base + "report");
  expect(
    (
      await post(base + "publish", { versions: latest.versions, etag: null })
    ).ok(),
  ).toBeTruthy();
  const bound = await (await p.get("/s/" + imported.id + "/")).text();
  expect(bound).toContain("<li>5</li><li>4</li>");
  expect(bound).toContain("#6038db");
  const originalHome = (await get(base + "pages"))[0];
  const loaded = await get(base + "pages/" + originalHome.id);
  expect(
    (
      await post("sites/" + b + "/pages", {
        kind: "page",
        slug: "foreign",
        title: "Foreign",
        document: loaded.document,
      })
    ).status(),
  ).toBe(400);
  const linkedCopy = await (
    await post(base + "clone", { workspace, name: "Design copy" })
  ).json();
  expect((await get("sites/" + linkedCopy.id + "/design")).data).toEqual(
    lib.data,
  );
  expect((await get("sites/" + linkedCopy.id + "/report")).count).toBe(2);
  const ref = "sites/" + linkedCopy.id + "/";
  const refPath = ref + "pages/" + (await get(ref + "pages"))[0].id;
  const linkedDoc = await get(refPath);
  const inst = {
    ...element("instance"),
    instance: { component: lib.data.components[0].id },
  };
  const value = {
    kind: "page",
    slug: "",
    title: "Linked page",
    version: linkedDoc.version,
    archived: false,
    document: { ...linkedDoc.document, blocks: [inst] },
  };
  expect((await post(refPath, value)).status()).toBe(200);
  const publishLinked = async () => {
    const r = await get(ref + "report");
    return post(ref + "publish", {
      versions: r.versions,
      etag: (await get(ref + "releases")).etag,
    });
  };
  expect((await publishLinked()).status()).toBe(201);
  const readLinked = async () =>
    (await p.get("/s/" + linkedCopy.id + "/")).text();
  expect(await readLinked()).toContain("Inline edit");
  const revised = await get(ref + "design");
  const reviewBefore = await get(ref + "report");
  revised.data.components[0].blocks.find(
    (b: { tag: string }) => b.tag === "h1",
  ).text = "New <shared> heading";
  for (const tag of ["header", "footer"] as const) {
    const root = element(tag);
    const component = {
      id: crypto.randomUUID(),
      name: "Global " + tag,
      blocks: [root, element("p", "Every page " + tag, {}, root.id)],
    };
    revised.data.components.push(component);
    revised.data[tag] = component.id;
  }
  expect((await g(ref + "design", revised)).status()).toBe(404);
  const replace = () => post(ref + "design", revised);
  expect(
    (await Promise.all([replace(), replace()])).map((r) => r.status()).sort(),
  ).toEqual([200, 409]);
  expect(await readLinked()).toContain("Inline edit");
  expect(
    (
      await post(ref + "publish", {
        versions: reviewBefore.versions,
        etag: (await get(ref + "releases")).etag,
      })
    ).status(),
  ).toBe(409);
  expect((await publishLinked()).status()).toBe(201);
  expect(await readLinked()).toContain("New &lt;shared&gt; heading");
  const globalHTML = await readLinked();
  expect(globalHTML).toContain("Every page header</p></header><main>");
  expect(globalHTML).toContain("</main><footer");
  expect(globalHTML).toContain("Every page footer");
  expect((await get(refPath)).document.blocks).toEqual([inst]);
  const redirectForm = element("form");
  redirectForm.form!.redirect = "";
  const translated = {
    kind: "page",
    slug: "ar",
    title: "الرئيسية",
    document: {
      ...value.document,
      language: "ar",
      translationKey: "home",
      description: "مرحبا",
      blocks: [{ ...element("h1"), text: "أهلاً" }, redirectForm],
    },
  };
  expect((await g(ref + "pages", translated)).status()).toBe(404);
  expect((await post(ref + "pages", translated)).status()).toBe(201);
  expect((await p.get(path + ref + "report")).status()).toBe(409);
  const pairHome = {
    ...value,
    version: (await get(refPath)).version,
    document: { ...value.document, translationKey: "home" },
  };
  const pairSave = () => post(refPath, pairHome);
  expect(
    (await Promise.all([pairSave(), pairSave()])).map((x) => x.status()).sort(),
  ).toEqual([200, 409]);
  expect((await publishLinked()).status()).toBe(201);
  expect(await get(ref + "pages")).toContainEqual(
    expect.objectContaining({ language: "ar", translationKey: "home" }),
  );
  const localRoot = "/s/" + linkedCopy.id + "/";
  const arabic = await (await p.get(localRoot + "ar")).text();
  expect(arabic).toContain("Every page header");
  expect(arabic).toContain("Every page footer");
  const redirectAction = arabic.match(/action="([^"]+)"/)![1];
  const redirected = await p.post(redirectAction, {
    form: { f0: "Alex", f1: "alex@example.org", f2: "Hello", consent: "on" },
    maxRedirects: 0,
  });
  expect(redirected.status()).toBe(303);
  expect(redirected.headers().location).toBe(baseURL + localRoot);
  expect(arabic).toContain('lang="ar" dir="rtl"');
  expect(arabic).toContain('hreflang="x-default"');
  expect(arabic).toContain('name="description" content="مرحبا"');
  expect(await readLinked()).toContain('hreflang="ar"');
  expect(await (await p.get(localRoot + "sitemap-ar.xml")).text()).toContain(
    localRoot + "ar</loc>",
  );
  const localeZip = unzipSync(
    await (
      await p.get(
        path +
          ref +
          "releases/" +
          (await get(ref + "releases")).active +
          "/export",
      )
    ).body(),
  );
  expect(strFromU8(localeZip["ar/index.html"])).toContain(
    'href="../index.html"',
  );
  expect(strFromU8(localeZip["ar/index.html"])).toContain("Every page footer");
  expect(localeZip["sitemap-en.xml"]).toBeDefined();
  expect(
    (await post(ref + "pages", { ...translated, slug: "arabic" })).status(),
  ).toBe(201);
  expect((await p.get(path + ref + "report")).status()).toBe(409);
  expect(await (await p.get(localRoot + "ar")).text()).toBe(arabic);
  expect((await get(base + "design")).data).toEqual(lib.data);
  const dupe = await (
    await post(base + "pages/" + originalHome.id + "/duplicate", {
      version: loaded.version,
      title: "New page",
      slug: "new-page",
    })
  ).json();
  expect((await get(base + "pages/" + dupe.id)).document.blocks).toEqual(
    loaded.document.blocks,
  );
  expect(
    (
      await post(base + "pages/" + originalHome.id + "/duplicate", {
        version: 1,
        title: "New page",
        slug: "stale-copy",
      })
    ).status(),
  ).toBe(409);
  await page.goto("/");
  const releaseApi = base + "releases";
  const publishedState = await get(releaseApi);
  const activeID = publishedState.active;
  const rawRelease =
    path + releaseApi + "/" + activeID + "/export?format=recovery";
  expect((await guest.request.get(rawRelease)).status()).toBe(404);
  for (const file of await Promise.all([
    p.get(rawRelease),
    p.get(rawRelease),
  ])) {
    expect(file.status()).toBe(200);
    const original = unzipSync(await file.body());
    const metadata = JSON.parse(strFromU8(original["manifest.json"]));
    expect(metadata.release).toBe(activeID);
    expect(metadata.site).toBe(imported.id);
    for (const entry of metadata.manifest.files)
      expect(
        createHash("sha256")
          .update(original["objects/" + entry.key])
          .digest("hex"),
      ).toBe(entry.hash);
  }
  const exported = await p.get(path + releaseApi + "/" + activeID + "/export");
  expect(exported.status()).toBe(200);
  const zip = unzipSync(await exported.body());
  expect(strFromU8(zip["index.html"])).toContain("Inline edit");
  expect(strFromU8(zip["blog/news/index.html"])).toContain(
    "../../_archive/index.html#author-",
  );
  expect(strFromU8(zip["_archive/index.html"])).toContain(
    "../blog/news/index.html",
  );
  expect(strFromU8(zip["blog/news/index.html"])).toContain("Robin");
  expect(strFromU8(zip["blog/news/index.html"])).toContain("Purple iris");
  expect(strFromU8(zip["blog/news/index.html"])).toContain("Garden preview");
  expect(strFromU8(zip["_redirects"])).toContain("/old-news /blog/news 301");
  expect(strFromU8(zip["_redirects"])).toContain("/newsroom /blog/news 301");
  expect((await get(releaseApi + "/" + activeID + "/compare"))[0].change).toBe(
    "Added",
  );
  expect(
    (
      await guest.request.get(
        path + pub + "releases/" + first.active + "/export",
      )
    ).status(),
  ).toBe(404);
  expect(
    (await p.get(path + pub + "releases/" + activeID + "/export")).status(),
  ).toBe(404);
  const payloadForRelease = {
    versions: (await get(base + "report")).versions,
    etag: publishedState.etag,
  };
  const staged = await post(base + "publish", {
    ...payloadForRelease,
    mode: "stage",
  });
  expect(staged.status()).toBe(201);
  const stageId = (await staged.json()).id;
  const releaseCheck = releaseApi + "/" + stageId + "/verify";
  expect((await get(releaseCheck)).files).toBeGreaterThan(0);
  expect(
    (
      await guest.request.get(
        path + pub + "releases/" + first.active + "/verify",
      )
    ).status(),
  ).toBe(404);
  const comparison = releaseApi + "/" + activeID + "/compare?to=";
  expect((await p.get(path + comparison + first.active)).status()).toBe(404);
  expect(await get(comparison + stageId)).toEqual(
    expect.arrayContaining([expect.objectContaining({ change: "Added" })]),
  );
  expect((await get(releaseApi)).active).toBe(activeID);
  const queued = await (
    await post(base + "publish", {
      ...payloadForRelease,
      mode: "schedule",
      due: Date.now() + 86400000,
    })
  ).json();
  expect(
    (
      await post(base + "publish", {
        ...payloadForRelease,
        mode: "schedule",
        due: Date.now() + 86400000,
      })
    ).status(),
  ).toBe(409);
  expect((await post(releaseApi + "/" + queued.id + "/cancel", {})).ok()).toBe(
    true,
  );
  const job = await (
    await post(base + "publish", {
      ...payloadForRelease,
      mode: "schedule",
      due: Date.now() + 1000,
    })
  ).json();
  expect(job.id).toBeTruthy();
  await expect
    .poll(
      async () => {
        await p.get("/__scheduled");
        return (await get(releaseApi)).active;
      },
      { timeout: 10000 },
    )
    .toBe(job.id);
  const currentRelease = await get(releaseApi);
  const pending = await (
    await post(base + "publish", {
      ...payloadForRelease,
      etag: currentRelease.etag,
      mode: "schedule",
      due: Date.now() + 1000,
    })
  ).json();
  expect(
    (
      await post(base + "activate", { id: activeID, etag: currentRelease.etag })
    ).ok(),
  ).toBe(true);
  await expect
    .poll(
      async () => {
        await p.get("/__scheduled");
        return (await get(releaseApi)).releases.find(
          (r: { id: string }) => r.id === pending.id,
        )?.state;
      },
      { timeout: 10000 },
    )
    .toBe("conflict");
  expect((await get(releaseApi)).active).toBe(activeID);
  const formSite = "sites/" + b + "/",
    formPage = formSite + "pages/" + (await get(formSite + "pages"))[0].id;
  const original = await get(formPage);
  const contact = element("form");
  contact.form!.fields.push(
    { type: "checkbox", label: "Call me", required: false },
    { type: "tel", label: "Callback number", required: true, whenChecked: 3 },
    {
      type: "select",
      label: "Topic",
      options: ["Sales & support", "Other"],
      required: true,
    },
    {
      type: "radio",
      label: "Timing",
      options: ["Today", "Tomorrow"],
      required: true,
    },
  );
  const writeContact = () =>
    post(formPage, {
      kind: original.kind,
      slug: "",
      title: original.title,
      document: {
        ...original.document,
        blocks: [...original.document.blocks, contact],
      },
      version: original.version,
      archived: false,
    });
  const writes = await Promise.all([writeContact(), writeContact()]);
  expect(writes.map((r) => r.status()).sort()).toEqual([200, 409]);
  const versions = (await get(formSite + "report")).versions;
  const liveForm = await post(formSite + "publish", { versions, etag: null });
  expect(liveForm.status()).toBe(201);
  const releaseID = (await liveForm.json()).id;
  expect((await guest.request.get(path + pub + "providers")).status()).toBe(
    404,
  );
  expect(await get(formSite + "providers")).toEqual({
    providers: [],
    verification: false,
  });
  expect(
    (await p.get(path + formSite + "providers?provider=ga4")).status(),
  ).toBe(404);
  const stats = formSite + "analytics";
  expect((await get(stats)).enabled).toBe(false);
  expect((await guest.request.get(path + pub + "analytics")).status()).toBe(
    404,
  );
  expect(
    (await g(pub + "analytics", { version: 0, enabled: true })).status(),
  ).toBe(404);
  const switches = await Promise.all([
    post(stats, { version: 0, enabled: true }),
    post(stats, { version: 0, enabled: true }),
  ]);
  expect(switches.map((r) => r.status()).sort()).toEqual([200, 409]);
  const visitor = await browser.newPage({
    javaScriptEnabled: false,
    userAgent: "Mozilla Desktop",
  });
  await visitor.goto(baseURL + "/s/" + b + "/");
  const action = (await visitor.locator("form").getAttribute("action"))!;
  const form = {
    f0: "Lin",
    f1: "lin@example.com",
    f2: "=1+2",
    f5: "Sales & support",
    f6: "Tomorrow",
    consent: "on",
  };
  const invalidCases: Record<string, string>[] = [
    { f1: "bad" },
    { f5: "unlisted" },
    { consent: "" },
    { f0: " " },
    { website: "spam" },
    { extra: "bad" },
  ];
  for (const invalid of invalidCases) {
    const response = await visitor.request.post(action, {
      form: { ...form, ...invalid },
    });
    expect(response.status()).toBe(400);
    const message = await response.text();
    expect(message).toContain('role="alert"');
    expect(message).not.toContain(form.f1);
    if (invalid.f5) expect(message).toContain("Topic");
    if (invalid.f1) expect(message).toContain("valid email address");
  }
  await visitor.getByLabel("Name *").fill(form.f0);
  await visitor.getByLabel("Email *").fill(form.f1);
  await visitor.getByLabel("Message *").fill(form.f2);
  await visitor.getByLabel("Topic *").selectOption(form.f5);
  await visitor.getByRole("radio", { name: form.f6 }).check();
  await expect(visitor.getByLabel("Callback number *")).toBeHidden();
  await visitor.getByLabel("Call me").check();
  await visitor.getByLabel("Callback number *").fill("5551234");
  await visitor.getByLabel("Call me").uncheck();
  await expect(visitor.getByLabel("Callback number *")).toBeHidden();
  await visitor.getByRole("checkbox", { name: /I agree/ }).check();
  await visitor.getByRole("button", { name: "Send message" }).click();
  await expect(visitor.getByText("Thank you.", { exact: false })).toBeVisible();
  await visitor.getByText("Return to page").click();
  await expect(visitor.locator("form")).toBeVisible();
  const addr = baseURL + "/s/" + b + "/";
  const h = {
    "User-Agent": "iPhone Mobile",
    Referer: "https://www.google.com/search?q=secret",
  };
  await Promise.all([
    p.get(addr, { headers: h }),
    p.get(addr, { headers: h }),
    p.get(addr, { headers: { ...h, DNT: "1" } }),
    p.get(addr + "missing", { headers: h }),
    p.head(addr, { headers: h }),
  ]);
  await expect.poll(async () => (await get(stats)).views).toBe(4);
  expect((await guest.request.get(path + stats + "?format=csv")).status()).toBe(
    404,
  );
  expect((await get(stats + "?days=30")).previous).toBeNull();
  expect((await get(stats + "?slug=inactive")).views).toBe(0);
  expect((await p.get(path + stats + "?slug=../bad")).status()).toBe(400);
  const reportsKey = await (
    await post(formSite + "keys", { ...draftKey, scope: "analytics" })
  ).json();
  expect(reportsKey.secret).toMatch(/^flow_reports_/);
  const reportsClient = flowClient(baseURL!, b, reportsKey.secret);
  expect((await reportsClient.analytics(7)).trend).toHaveLength(7);
  expect((await reportsClient.analytics()).views).toBe(4);
  await expect(reportsClient.pages()).rejects.toMatchObject({ status: 403 });
  await expect(reportsClient.usage()).rejects.toMatchObject({ status: 403 });
  await expect(
    flowClient(baseURL!, a, reportsKey.secret).analytics(),
  ).rejects.toMatchObject({ status: 403 });
  const totals = await get(stats);
  expect(totals.previous.views).toBe(0);
  const csv = await (await p.get(path + stats + "?format=csv&slug=")).text();
  expect(csv).toContain('"Period","Current","4","1"');
  expect(csv).not.toContain(form.f1);
  expect(csv).not.toContain("secret");
  expect(totals.forms).toBe(1);
  expect(totals.referrers).toContainEqual({
    label: "google.com",
    views: 2,
    forms: 0,
  });
  expect(JSON.stringify(totals)).not.toContain("secret");
  expect((await get(pub + "analytics")).views).toBe(0);
  const scope = "workspaces/" + workspace + "/analytics";
  expect((await guest.request.get(path + scope)).status()).toBe(404);
  expect(
    (await get(scope)).sites.find((s: { id: string }) => s.id === b).views,
  ).toBe(4);
  const overview = await get(scope);
  expect(overview.summary.views).toBe(4);
  expect(overview.summary.trend).toHaveLength(7);
  expect(overview.summary.forms).toBe(1);
  const reportUrl = path + scope + "?format=csv&days=7";
  expect((await guest.request.get(reportUrl)).status()).toBe(404);
  const downloadReport = await (await p.get(reportUrl)).text();
  expect(downloadReport).toContain('"Current","4","1"');
  expect(downloadReport).not.toContain(form.f1);
  const notices = await get("notifications");
  expect(notices.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ site: b, kind: "forms", total: 1 }),
      expect.objectContaining({ site: imported.id, kind: "schedule" }),
    ]),
  );
  expect(JSON.stringify(notices)).not.toContain(form.f1);
  const inbox = formSite + "submissions";
  expect((await guest.request.get(path + pub + "submissions")).status()).toBe(
    404,
  );
  expect((await guest.request.get(path + inbox + "?format=csv")).status()).toBe(
    404,
  );
  expect((await get(pub + "submissions")).items).toHaveLength(0);
  const policyPath = inbox + "/policy",
    policy = { version: 0, days: 30, confirm: true };
  expect(await get(inbox)).toMatchObject({
    channels: [],
    delivery: [],
    policy: { days: 0 },
  });
  expect((await g(pub + "submissions/policy", policy)).status()).toBe(404);
  expect((await post(policyPath, { ...policy, confirm: false })).status()).toBe(
    400,
  );
  const setPolicy = () => post(policyPath, policy);
  expect(
    (await Promise.all([setPolicy(), setPolicy()]))
      .map((r) => r.status())
      .sort(),
  ).toEqual([200, 409]);
  const messages = (await get(inbox)).items;
  expect(messages).toHaveLength(1);
  expect(messages[0].fields.slice(5)).toEqual([
    ["Topic", form.f5],
    ["Timing", form.f6],
  ]);
  expect(messages[0].fields[4][1]).toBe("");
  expect(messages[0].fields[1]).toEqual(["Email", form.f1]);
  expect(await (await p.get(path + inbox + "?format=csv")).text()).toContain(
    "'=1+2",
  );
  const formZip = unzipSync(
    await (
      await p.get(path + formSite + "releases/" + releaseID + "/export")
    ).body(),
  );
  expect(strFromU8(formZip["index.html"])).toContain(
    "Open this form on the live website",
  );
  expect(strFromU8(formZip["index.html"])).not.toContain("<form ");
  expect(
    (
      await post(formSite + "publish", {
        versions,
        etag: (await get(formSite + "releases")).etag,
      })
    ).status(),
  ).toBe(201);
  expect((await visitor.request.post(action, { form })).status()).toBe(409);
  const entry = "submissions/" + messages[0].id + "/delete";
  expect((await post(pub + entry, {})).status()).toBe(404);
  await page.goto("/");
  await button("Notifications");
  await expect(
    page.getByText("Forms received in the last 24 hours").first(),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Inbox example.*Forms received/ })
    .click();
  await button("Analytics");
  await expect(page.getByText("Popular pages")).toBeVisible();
  await page.screenshot({ path: "output/playwright/analytics.png" });
  await button("Inspect /");
  await expect(page.getByText("Page · /", { exact: true })).toBeVisible();
  await expect(page.getByText("Download analytics CSV")).toHaveAttribute(
    "href",
    /slug=$/,
  );
  await button("Today");
  await expect(page.getByText("Download analytics CSV")).toHaveAttribute(
    "href",
    /days=1&slug=$/,
  );
  await button("All pages");
  await expect(page.getByText("Popular pages")).toBeVisible();
  await button("Disable analytics");
  await expect(
    page.getByRole("button", { name: "Enable analytics" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(reportsClient.analytics()).rejects.toMatchObject({
    status: 409,
  });
  await p.get(addr, { headers: h });
  expect((await get(stats)).views).toBe(4);
  await button("Submissions");
  await page.getByText("Delete after 30 days").click();
  await page.getByLabel("Message retention").selectOption("0");
  await page.getByLabel("Apply to existing messages too").check();
  await button("Save retention policy");
  await expect(page.getByText("Keep until manually deleted")).toBeVisible();
  await page.locator("summary").filter({ hasText: "Contact us" }).click();
  await expect(page.getByText(form.f1, { exact: true })).toBeVisible();
  await page.screenshot({ path: "output/playwright/inbox.png" });
  await button("Delete message");
  await button("Permanently delete");
  await expect(page.getByText("No messages on this page.")).toBeVisible();
  expect((await post(formSite + entry, {})).status()).toBe(404);
  expect((await get(inbox)).items).toHaveLength(0);
  expect(
    (
      await post(formSite + "activate", {
        id: releaseID,
        etag: (await get(formSite + "releases")).etag,
      })
    ).ok(),
  ).toBe(true);
  expect((await visitor.request.post(action, { form })).status()).toBe(200);
  let status = 400;
  for (let attempt = 0; attempt < 14 && status === 400; attempt++)
    status = (
      await visitor.request.post(action, { form: { ...form, website: "bot" } })
    ).status();
  expect(status).toBe(429);
  expect((await get(inbox)).items).toHaveLength(1);
  await visitor.close();
  const newGrant = async (permission: string) =>
    (
      await (
        await post(formSite + "connections", {
          subject: "agent",
          client: "test",
          permission,
        })
      ).json()
    ).id;
  const removeGrant = async (id: string) =>
    expect((await post(formSite + "connections/revoke", { id })).ok()).toBe(
      true,
    );
  const reportGrant = await newGrant("analytics");
  const reporter = await jwt("flow:read flow:analytics");
  const author = await jwt("flow:read flow:author");
  const untrusted = (result: {
    content: { text: string }[];
    isError?: boolean;
  }) => {
    expect(result.isError, result.content[0].text).toBeFalsy();
    return JSON.parse(result.content[0].text).untrusted_content;
  };
  for (const name of [
    "get_site_analytics",
    "get_page_analytics",
    "get_form_statistics",
  ]) {
    const args = {
      site: b,
      ...(name === "get_page_analytics" ? { page: original.id } : {}),
    };
    expect((await call(reader, name, args)).isError).toBe(true);
    expect((await call(reporter, name, { ...args, site: a })).isError).toBe(
      true,
    );
    const report = untrusted(await call(reporter, name, args));
    expect(report.views).toBe(4);
    expect(report.forms).toBe(1);
    expect(JSON.stringify(report)).not.toContain(form.f1);
  }
  expect((await call(reader, "get_site_usage", { site: b })).isError).toBe(
    true,
  );
  expect(
    untrusted(await call(reporter, "get_site_usage", { site: b })),
  ).toEqual(await get(formSite + "usage"));
  const proposed = {
    site: b,
    slug: "orchard",
    request: crypto.randomUUID(),
    title: "Visit the orchard",
    body: "Open in April",
    description: "Seasonal hours",
  };
  expect((await call(author, "create_page", proposed)).isError).toBe(true);
  await removeGrant(reportGrant);
  const collectionGrant = await newGrant("collections");
  const cms = await jwt("flow:read flow:collections");
  const schemaArgs = {
    site: b,
    collection: crypto.randomUUID(),
    name: "Stock",
    fields: [{ label: "Count", type: "number", required: true }],
  };
  expect((await call(reader, "list_collections", { site: b })).isError).toBe(
    true,
  );
  expect((await call(cms, "list_collections", { site: a })).isError).toBe(true);
  untrusted(await call(cms, "create_collection", schemaArgs));
  expect(
    untrusted(await call(cms, "list_collections", { site: b })),
  ).toHaveLength(0);
  untrusted(
    await call(cms, "create_collection", { ...schemaArgs, dryRun: false }),
  );
  const targetCollection = { site: b, collection: schemaArgs.collection };
  const rename = {
    ...targetCollection,
    name: "Products",
    previous: "Stock",
    dryRun: false,
  };
  untrusted(await call(cms, "update_collection", rename));
  expect((await call(cms, "update_collection", rename)).isError).toBe(true);
  const one = untrusted(
    await call(cms, "create_collection_item", {
      ...targetCollection,
      data: [1],
      request: crypto.randomUUID(),
      dryRun: false,
    }),
  );
  const rows = {
    ...targetCollection,
    request: crypto.randomUUID(),
    rows: [[2], [3]],
    dryRun: false,
  };
  const append = () => call(cms, "import_collection_items", rows);
  const results = await Promise.all([append(), append()]);
  expect(untrusted(results[0])).toEqual(untrusted(results[1]));
  expect(
    (await call(cms, "import_collection_items", { ...rows, rows: [[4]] }))
      .isError,
  ).toBe(true);
  const updateRow = () =>
    call(cms, "update_collection_item", {
      ...targetCollection,
      item: one.ids[0],
      version: 1,
      data: [5],
      dryRun: false,
    });
  expect(
    (await Promise.all([updateRow(), updateRow()])).filter((r) => r.isError),
  ).toHaveLength(1);
  const records = untrusted(
    await call(cms, "list_collection_items", targetCollection),
  );
  expect(records).toHaveLength(3);
  const filtered = untrusted(
    await call(cms, "list_collection_items", {
      ...targetCollection,
      column: 0,
      order: "ascending",
      search: "5",
      exact: true,
    }),
  );
  expect(filtered).toEqual([records[2]]);
  expect(records[2].data).toEqual([5]);
  const patchRecords = {
    ...targetCollection,
    column: 0,
    value: 9,
    items: records.map(({ id, version }: { id: string; version: number }) => ({
      id,
      version,
    })),
  };
  const batchTool = "bulk_update_collection_items";
  expect((await call(reader, batchTool, patchRecords)).isError).toBe(true);
  expect(
    untrusted(await call(cms, batchTool, patchRecords)).changes,
  ).toHaveLength(3);
  const saveBatch = () =>
    call(cms, batchTool, { ...patchRecords, dryRun: false });
  const bulkWrites = await Promise.all([saveBatch(), saveBatch()]);
  expect(bulkWrites.filter((r) => r.isError)).toHaveLength(1);
  expect(untrusted(bulkWrites.find((r) => !r.isError)!)).toEqual({ saved: 3 });
  await removeGrant(collectionGrant);
  expect((await rpc(cms, "list_collections", { site: b })).status()).toBe(403);
  const authorGrant = await newGrant("author");
  expect(
    (await call(reporter, "get_site_analytics", { site: b })).isError,
  ).toBe(true);
  expect((await call(reader, "create_post", proposed)).isError).toBe(true);
  expect(untrusted(await call(author, "create_page", proposed)).created).toBe(
    false,
  );
  expect(await get(formSite + "pages")).toHaveLength(1);
  const save = () =>
    call(author, "create_page", { ...proposed, dryRun: false });
  const [firstWrite, secondWrite] = await Promise.all([save(), save()]);
  const created = untrusted(firstWrite);
  expect(untrusted(secondWrite)).toEqual(created);
  expect(
    (
      await call(author, "create_page", {
        ...proposed,
        title: "different",
        dryRun: false,
      })
    ).isError,
  ).toBe(true);
  const postDraft = untrusted(
    await call(author, "create_post", {
      ...proposed,
      request: crypto.randomUUID(),
      dryRun: false,
    }),
  );
  expect((await get(formSite + "pages/" + postDraft.id)).slug).toBe(
    "blog/orchard",
  );
  expect(await get(formSite + "pages")).toHaveLength(3);
  const seoDraft = {
    site: b,
    page: created.id,
    version: 1,
    noindex: true,
    language: "fr-CA",
    description: "New search description",
    search: { title: "Orchard catalog", schema: "Service", breadcrumbs: true },
  };
  expect(
    untrusted(await call(author, "update_seo_metadata", seoDraft)).previous
      .noindex,
  ).toBe(false);
  expect(
    untrusted(
      await call(author, "update_seo_metadata", { ...seoDraft, dryRun: false }),
    ).version,
  ).toBe(2);
  expect(
    (await call(author, "update_seo_metadata", { ...seoDraft, dryRun: false }))
      .isError,
  ).toBe(true);
  expect(
    untrusted(
      await call(author, "get_seo_metadata", { site: b, page: created.id }),
    ).language,
  ).toBe("fr-CA");
  expect(
    untrusted(await call(author, "validate_release", { site: b })).count,
  ).toBe(3);
  expect((await call(author, "validate_release", { site: a })).isError).toBe(
    true,
  );
  expect((await p.get(addr + "orchard")).status()).toBe(404);
  await removeGrant(authorGrant);
  expect((await rpc(author, "create_page", proposed)).status()).toBe(403);
  const libraryKey = await jwt("flow:read flow:library");
  const libraryGrant = await newGrant("library");
  const info = () => call(libraryKey, "get_design_library", { site: b });
  expect((await call(reader, "get_design_library", { site: b })).isError).toBe(
    true,
  );
  expect(
    (await call(libraryKey, "get_design_library", { site: a })).isError,
  ).toBe(true);
  expect(untrusted(await info()).version).toBe(0);
  const treeId = crypto.randomUUID(),
    sourcePage = await get(formSite + "pages/" + created.id);
  const capture = {
    site: b,
    page: created.id,
    element: sourcePage.document.blocks[0].id,
    component: treeId,
    name: "Banner",
    version: 2,
    libraryVersion: 0,
  };
  expect(
    untrusted(await call(libraryKey, "create_component", capture)).next.name,
  ).toBe("Banner");
  expect(
    (await call(libraryKey, "create_component", { ...capture, dryRun: false }))
      .isError,
  ).toBe(true);
  expect(untrusted(await info()).version).toBe(0);
  const persist = { dryRun: false, confirmSharedChange: true };
  expect(
    untrusted(
      await call(libraryKey, "create_component", { ...capture, ...persist }),
    ).libraryVersion,
  ).toBe(1);
  expect(
    untrusted(
      await call(libraryKey, "get_component", { site: b, component: treeId }),
    ).component.blocks[0].text,
  ).toBe(proposed.title);
  const updateLib = {
    ...capture,
    libraryVersion: 1,
    name: "Heading",
    ...persist,
  };
  const updates = await Promise.all([
    call(libraryKey, "update_component", updateLib),
    call(libraryKey, "update_component", updateLib),
  ]);
  expect(updates.filter((r) => r.isError)).toHaveLength(1);
  const tokenChange = {
    site: b,
    libraryVersion: 2,
    token: crypto.randomUUID(),
    name: "Dusk",
    color: "#332266",
    ...persist,
  };
  expect(
    (
      await call(libraryKey, "update_design_tokens", {
        ...tokenChange,
        color: "red",
      })
    ).isError,
  ).toBe(true);
  expect(
    untrusted(await call(libraryKey, "update_design_tokens", tokenChange))
      .libraryVersion,
  ).toBe(3);
  const place = {
    site: b,
    component: treeId,
    page: postDraft.id,
    libraryVersion: 3,
    version: 1,
  };
  expect(
    untrusted(await call(libraryKey, "insert_component", place)).mode,
  ).toBe("link");
  expect(
    (
      await call(libraryKey, "insert_component", {
        ...place,
        libraryVersion: 2,
        dryRun: false,
      })
    ).isError,
  ).toBe(true);
  const insertRequest = {
    ...place,
    dryRun: false,
    request: crypto.randomUUID(),
  };
  const insertOnce = async () =>
    untrusted(await call(libraryKey, "insert_component", insertRequest));
  const inserts = await Promise.all([insertOnce(), insertOnce()]);
  expect(inserts[0]).toEqual(inserts[1]);
  expect(inserts[0].version).toBe(2);
  expect(
    untrusted(
      await call(libraryKey, "insert_component", {
        ...place,
        version: 2,
        mode: "copy",
        dryRun: false,
      }),
    ).version,
  ).toBe(3);
  const added = (await get(formSite + "pages/" + postDraft.id)).document.blocks;
  expect(added.at(-2).id).toBe(inserts[0].element);
  expect(added.at(-2).instance.component).toBe(treeId);
  expect(added.at(-1).text).toBe(proposed.title);
  expect((await p.get(addr + "blog/orchard")).status()).toBe(404);
  await removeGrant(libraryGrant);
  expect(
    (await rpc(libraryKey, "get_design_library", { site: b })).status(),
  ).toBe(403);
  const notifications = await get("updates/status");
  expect(notifications.configured).toBe(true);
  expect(notifications.mode).toBe("offline");
  expect((await post("updates/check", {})).status()).toBe(409);
  expect((await guest.request.get(path + "updates/status")).status()).toBe(404);
  const metadata = {
    format: 1,
    project: "ZMime/Flow-By-ZMime",
    from: notifications.version,
    version: "123.0.1",
    security: true,
    channel: "stable",
    target: "a".repeat(64),
    sha256: "b".repeat(64),
    base: "c".repeat(64),
    bytes: 321,
    issued: Date.now(),
    expires: Date.now() + 86400000,
  };
  const data = Buffer.from(JSON.stringify(metadata));
  const signature = sign(null, data, process.env.QA_RELEASE_KEY!);
  const pair = {
    data: data.toString("base64"),
    signature: signature.toString("base64"),
  };
  expect((await g("updates/inspect", pair)).status()).toBe(404);
  expect(
    (
      await post("updates/inspect", {
        ...pair,
        data: Buffer.from("tampered").toString("base64"),
      })
    ).status(),
  ).toBe(400);
  const wrong = Buffer.from(JSON.stringify({ ...metadata, from: "0.0.0" }));
  expect(
    (
      await post("updates/inspect", {
        data: wrong.toString("base64"),
        signature: sign(null, wrong, process.env.QA_RELEASE_KEY!).toString(
          "base64",
        ),
      })
    ).status(),
  ).toBe(400);
  await button("Close");
  expect((await guest.request.get(path + "infrastructure")).status()).toBe(404);
  const reports = await Promise.all([
    get("infrastructure"),
    get("infrastructure"),
  ]);
  for (const report of reports) {
    expect(report.databaseBudget.bytes).toBeGreaterThan(0);
    expect(report.storageBudget.bytes).toBeGreaterThan(0);
    expect(report.stats.versionTables).toBe(3);
    expect(report.stats.recentTables).toBe(5);
    expect(report.integrationKeys).toMatchObject({
      expired: 0,
      expiring: expect.any(Number),
    });
    expect(report.schedules).toMatchObject({ failed: 0, overdue: 0 });
    expect(report.deployments).toEqual({ state: "disabled" });
    expect(report.worker).toEqual({ state: "disabled" });
    expect(report.formProtection).toBe("disabled");
    expect(report.routing).toEqual({ hosts: 0, inactive: 0 });
    expect(report.delivery.pendingReleases).toBe(0);
    expect(report.stats.media).toBeGreaterThan(0);
    expect(report.stats.snapshots).toBeGreaterThan(0);
    expect(
      report.errors.some((e: { state: string }) => e.state === "conflict"),
    ).toBe(true);
    expect(JSON.stringify(report)).not.toContain(mail);
  }
  await button("Infrastructure");
  await expect(page.getByText("Deployment monitoring is off.")).toBeVisible();
  await expect(page.getByText("R2 metadata read succeeded")).toBeVisible();
  await button("Refresh checks");
  await expect(page.getByText("Worker and database responding")).toBeVisible();
  await button("Close");
  await button("Updates");
  await page.getByLabel("Manifest · flow.json").setInputFiles({
    name: "flow.json",
    mimeType: "application/json",
    buffer: data,
  });
  await page.getByLabel("Signature · flow.sig").setInputFiles({
    name: "flow.sig",
    mimeType: "application/octet-stream",
    buffer: signature,
  });
  await button("Verify release notice");
  await expect(page.getByText("Security update · 123.0.1")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Update 123.0.1" }),
  ).toBeVisible();
  expect((await get("updates/status")).release.sha256).toBe(metadata.sha256);
  const secondary = await browser.newContext({ baseURL });
  const signin = () =>
    secondary.request.post(path + "login", {
      headers,
      data: { email: mail, password },
    });
  expect((await signin()).ok()).toBe(true);
  const sessions = await get("sessions");
  expect(sessions).toHaveLength(2);
  const otherSession = sessions.find((s: { current: boolean }) => !s.current);
  expect(otherSession).not.toHaveProperty("digest");
  const terminate = "sessions/" + otherSession.id + "/revoke";
  expect((await g(terminate, {})).status()).toBe(404);
  const end = () => post(terminate, {});
  expect(
    (await Promise.all([end(), end()])).map((x) => x.status()).sort(),
  ).toEqual([200, 404]);
  expect(
    (await (await secondary.request.get(path + "state")).json()).user,
  ).toBeNull();
  expect((await signin()).ok()).toBe(true);
  await page.locator("button.account").click();
  await page.getByText("Active sessions (2)").click();
  await button("End session");
  await expect(page.getByText("Active sessions (1)")).toBeVisible();
  await button("Close");
  await secondary.close();
  await guest.close();
  const recovery = await (
    await post("security", { action: "recovery", password })
  ).json();
  const reset = { email: mail, password: password + "1", code: recovery.code };
  expect((await post("recover", reset)).ok()).toBeTruthy();
  expect((await post("recover", reset)).status()).toBe(403);
  await expect(totalsClient.usage()).rejects.toMatchObject({ status: 403 });
  expect((await state()).user).toBeNull();
  expect((await post("login", { email: mail, password })).status()).toBe(401);
  expect(
    (await post("login", { email: mail, password: reset.password })).ok(),
  ).toBeTruthy();
  const changePassword = (current: string) =>
    post("security", {
      action: "password",
      password: current,
      next: password + "2",
    });
  expect((await changePassword(password)).status()).toBe(403);
  expect((await changePassword(reset.password)).ok()).toBeTruthy();
  expect((await state()).user).toBeNull();
  expect(
    (await post("login", { email: mail, password: reset.password })).status(),
  ).toBe(401);
  expect(
    (await post("login", { email: mail, password: password + "2" })).ok(),
  ).toBeTruthy();
  await page.reload();
  await page.locator("button.account").click();
  await page.getByLabel("Security action").selectOption("begin");
  await fill("Current password", password + "2");
  await button("Confirm");
  const seed = await page.getByLabel("Setup secret").inputValue();
  const rescue = await page
    .getByRole("textbox", { name: "Single-use recovery code", exact: true })
    .inputValue();
  const generator = new TOTP({ secret: Secret.fromBase32(seed) });
  await page.getByLabel("I saved this replacement code offline").check();
  const used = generator.generate();
  await fill("Authenticator code", used);
  await button("Confirm");
  await expect(
    page.getByLabel("Authenticator code (if enabled)"),
  ).toBeVisible();
  const loginDetails = { email: mail, password: password + "2" };
  expect((await post("login", loginDetails)).status()).toBe(401);
  expect((await post("login", { ...loginDetails, otp: used })).status()).toBe(
    401,
  );
  const fresh = generator.generate({ timestamp: Date.now() + 30000 });
  const enter = () => post("login", { ...loginDetails, otp: fresh });
  expect(
    (await Promise.all([enter(), enter()])).map((x) => x.status()).sort(),
  ).toEqual([200, 401]);
  expect((await get("authenticator")).enabled).toBe(true);
  expect(
    (
      await post("security", {
        action: "recovery",
        password: loginDetails.password,
      })
    ).status(),
  ).toBe(401);
  const rescueInput = { email: mail, password: password + "3", code: rescue };
  expect((await post("recover", rescueInput)).status()).toBe(200);
  expect((await post("recover", rescueInput)).status()).toBe(403);
  expect(
    (
      await post("login", { email: mail, password: rescueInput.password })
    ).status(),
  ).toBe(200);
  expect((await get("authenticator")).enabled).toBe(false);
  expect((await post("logout", {})).ok()).toBeTruthy();
  expect((await state()).user).toBeNull();
});

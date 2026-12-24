import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { element } from "../../packages/engine";
import { readWebsiteArchive, sha256 } from "../../packages/core/websiteArchive";

test("managers can export private website history and import only the current content", async ({
  page,
  baseURL,
  browser,
}) => {
  const p = page.request,
    headers = { Origin: baseURL! };
  const post = (name: string, data: unknown) =>
    p.post("/api/v1/" + name, { headers, data });
  const get = async (name: string) => (await p.get("/api/v1/" + name)).json();
  const site = {
    name: "Orchid",
    kind: "Blog",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
  };
  const password = "local-website-test";
  const claim = {
    email: "owner@example.org",
    name: "Owner",
    workspace: "Garden",
    password,
    key: process.env.QA_KEY,
    site,
  };
  const interrupt = (name: string, fault: string, data: unknown) =>
    p.post("/api/v1/" + name, {
      headers: { ...headers, "X-Flow-QA-Fault": fault },
      data,
    });
  expect((await interrupt("setup", "db-full", claim)).status()).toBe(503);
  expect((await get("state")).installed).toBe(false);
  expect((await post("setup", claim)).status()).toBe(201);
  const { id, workspace } = (await get("state")).sites[0];
  const root = "sites/" + id + "/",
    url = "/api/v1/" + root + "export";
  const options = { confirm: true, includeSubmissions: false };
  const visitor = await browser.newContext({ baseURL });
  const send = async () =>
    visitor.request.post(url, { headers, data: options });
  expect((await send()).status()).toBe(401);
  const { code } = await (
    await post(root + "invite", { role: "viewer" })
  ).json();
  expect(
    (
      await visitor.request.post("/api/v1/join", {
        headers,
        data: { code, password, name: "Viewer", email: "viewer@example.org" },
      })
    ).ok(),
  ).toBe(true);
  expect((await send()).status()).toBe(404);
  expect(
    (await post(root + "export", { ...options, confirm: false })).status(),
  ).toBe(400);
  expect(
    (
      await post(root + "export", { ...options, site: crypto.randomUUID() })
    ).status(),
  ).toBe(400);
  const path = root + "pages/" + (await get(root + "pages"))[0].id;
  const original = await get(path);
  const document = {
    ...original.document,
    blocks: [...original.document.blocks, element("form")],
  };
  const change = (version: number, title: string) =>
    post(path, {
      kind: original.kind,
      slug: "",
      archived: false,
      title,
      version,
      document,
    });
  expect((await change(original.version, "Orchid garden")).status()).toBe(200);
  const versions = (await get(root + "report")).versions;
  const publication = await post(root + "publish", { versions, etag: null });
  expect(publication.status()).toBe(201);
  const live = (await publication.json()).id;
  const publicURL = "/s/" + id + "/";
  const liveBody = await (await p.get(publicURL)).text();
  expect(await (await p.get(publicURL + "robots.txt")).text()).toContain(
    "Sitemap: " + baseURL + publicURL + "sitemap.xml",
  );
  expect(await (await p.get(publicURL + "sitemap.xml")).text()).toContain(
    "<loc>" + baseURL + publicURL + "</loc>",
  );
  const action = liveBody.match(/<form [^>]*action="([^"]+)"/)?.[1];
  expect(action).toBeTruthy();
  const form = {
    f0: "Jane",
    f1: "inbox@example.org",
    f2: "Private response",
    consent: "on",
  };
  expect((await visitor.request.post(action!, { form })).status()).toBe(200);

  const copy = await (await post(root + "backups", {})).json();
  const content = await get(path);
  const [plain, privateFile, save] = await Promise.all([
    post(root + "export", options),
    post(root + "export", { ...options, includeSubmissions: true }),
    change(content.version, "Rose garden"),
  ]);
  expect(save.status()).toBe(200);
  for (const [response, inbox] of [
    [plain, false],
    [privateFile, true],
  ] as const) {
    if (!response.ok()) throw Error(await response.text());
    expect(response.headers()["cache-control"]).toContain("no-store");
    const body = await response.body();
    expect(await sha256(body)).toBe(response.headers()["x-flow-sha256"]);
    const parsed = await readWebsiteArchive(body);
    expect(parsed).toMatchObject({ releases: 1, backups: 1 });
    const files = unzipSync(body);
    const json = (key: string) => JSON.parse(strFromU8(files[key]));
    expect(json("index.json")).toMatchObject({
      site: id,
      activeRelease: live,
      includesSubmissions: inbox,
    });
    expect(json("backups/" + copy.id + ".json").source).toBe(id);
    const snapshot = json("site.json"),
      history = json("history.json");
    expect(history.pageVersions.at(-1).title).toBe(snapshot.pages[0].title);
    expect(history.pages[0].version).toBe(history.pageVersions.at(-1).version);
    expect(history.forms.length).toBe(1);
    expect(JSON.stringify(history).includes(form.f1)).toBe(inbox);
    expect(body.includes("owner@example.org")).toBe(false);
    expect(body.includes("viewer@example.org")).toBe(false);
    expect(body.includes(password)).toBe(false);
    expect(body.includes(process.env.QA_KEY!)).toBe(false);
    expect(json("analytics.json").enabled).toBe(false);
    const release = JSON.parse(history.releases[0].manifest);
    const home = release.files.find(
      (f: { key: string }) => f.key === "pages/_home.html",
    );
    expect(strFromU8(files["objects/" + home.hash])).toBe(liveBody);
    files["history.json"] = strToU8("{}");
    await expect(
      readWebsiteArchive(zipSync(files, { level: 0 })),
    ).rejects.toThrow("verification failed");
  }
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const planUrl = "/api/v1/workspaces/" + workspace + "/hosting?site=" + id;
  expect((await visitor.request.get(planUrl)).status()).toBe(404);
  expect((await p.get(planUrl + "&site=" + crypto.randomUUID())).status()).toBe(
    404,
  );
  expect((await p.get(planUrl + "&site=" + id)).status()).toBe(400);
  const plans = await Promise.all([p.get(planUrl), p.get(planUrl)]);
  expect(await plans[0].json()).toEqual(await plans[1].json());
  await button("Garden");
  await button("Review websites");
  await page.getByRole("checkbox", { name: "Orchid" }).check();
  await page.getByText("Plan dedicated hosting").click();
  await button("Preview hosting plan");
  const download = page.waitForEvent("download");
  await page.getByText("Download hosting plan").click();
  const plan = JSON.parse(readFileSync(await (await download).path(), "utf8"));
  expect(plan).toMatchObject({
    provisioned: false,
    current: "shared",
    targets: [{ site: id, d1: { binding: "DB" }, r2: { binding: "BUCKET" } }],
  });
  await page.getByRole("checkbox", { name: "Orchid" }).uncheck();
  await expect(page.getByText("Download hosting plan")).toHaveCount(0);
  await button("Close");
  await button("Orchid Garden · Blog");
  await button("Backups");
  await page.getByText("Export website ZIP").click();
  const include = page.getByLabel("Include private form responses");
  await expect(include).not.toBeChecked();
  await include.check();
  const pending = page.waitForEvent("download");
  await button("Download website ZIP");
  const downloaded = readFileSync(await (await pending).path());
  expect(downloaded.includes(form.f1)).toBe(true);
  await button("Close");
  expect(
    (await post("sites", { ...site, name: "Other tenant", workspace })).ok(),
  ).toBeTruthy();
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/api/v1/imports"))
      requests.push(req.postData() ?? "");
  });
  await page.goto("/");
  await button("Import website");
  await page.getByLabel("Flow backup").setInputFiles({
    name: "site.zip",
    mimeType: "application/zip",
    buffer: downloaded,
  });
  await expect(page.getByRole("status")).toContainText("ZIP verified");
  await page.getByLabel("New website name").fill("Private copy");
  await button("Import as new website");
  await expect(
    page.getByRole("heading", { name: "Private copy" }),
  ).toBeVisible();
  expect(requests.length).toBe(2);
  expect(requests.some((r) => r.includes(form.f1))).toBe(false);
  const imported = (await get("state")).sites.find(
    (s: { name: string }) => s.name === "Private copy",
  );
  expect(imported.id).not.toBe(id);
  const other = "sites/" + imported.id + "/";
  for (const resource of [
    "pages",
    "design",
    "collections",
    "media",
    "submissions",
    "search-audit",
    "analytics",
    "connections",
    "releases",
    "backups",
    "domains/plan?host=example.org",
  ]) {
    const endpoint = "/api/v1/" + other + resource;
    expect((await p.get(endpoint)).status(), resource).toBe(200);
    expect((await visitor.request.get(endpoint)).status(), resource).toBe(404);
  }
  expect((await get(other + "pages"))[0].title).toBe("Rose garden");
  expect((await get(other + "releases")).releases).toHaveLength(0);
  expect(await get(other + "backups")).toEqual([]);
  expect((await p.get("/s/" + imported.id + "/")).status()).toBe(404);
  expect(await (await p.get(publicURL)).text()).toBe(liveBody);

  // Inject faults only through the dedicated local test entry point.
  const attempt = {
    versions: (await get(root + "report")).versions,
    etag: (await get(root + "releases")).etag,
  };
  for (const [fault, reason] of [
    ["files", "storage capacity"],
    ["db-full", "database did not confirm"],
    ["db-lost", "database did not confirm"],
    ["pointer", "Live status is uncertain"],
  ]) {
    const response = await interrupt(root + "publish", fault, attempt);
    const text = await response.text();
    expect(response.status(), text).toBe(503);
    expect(text).toContain(reason);
    expect(text).not.toContain("private diagnostic");
    expect((await get(root + "releases")).active).toBe(live);
    expect(await (await p.get(publicURL)).text()).toBe(liveBody);
  }
  const releases = await get(root + "releases");
  expect(releases.releases.length).toBe(3);
  const saved = releases.releases.find((r: { id: string }) => r.id !== live);
  expect(
    (
      await p.get("/api/v1/" + root + "releases/" + saved.id + "/verify")
    ).status(),
  ).toBe(200);
  const recovery = { id: saved.id, etag: attempt.etag };
  const [left, right] = await Promise.all([
    interrupt(root + "activate", "receipt", recovery),
    post(root + "activate", recovery),
  ]);
  expect([left.status(), right.status()].sort()).toEqual([200, 409]);
  expect((await get(root + "releases")).active).toBe(saved.id);
  expect(await (await p.get(publicURL)).text()).toContain("Rose garden");
  const restored = await interrupt(root + "activate", "receipt", {
    id: live,
    etag: (await get(root + "releases")).etag,
  });
  expect(restored.status()).toBe(200);
  expect(await (await p.get(publicURL)).text()).toBe(liveBody);
  const report = await get("infrastructure");
  expect(
    report.publicationIssues.map((i: { action: string }) => i.action),
  ).toEqual([
    "publication.issue.activation",
    "publication.issue.database",
    "publication.issue.database",
    "publication.issue.files",
  ]);
  await page.goto("/");
  await button("Infrastructure");
  await expect(page.getByText(/Storage write failed/)).toBeVisible();
  await button("Close");
  const lib = await get(root + "design");
  const component = {
    id: crypto.randomUUID(),
    name: "Garden card",
    blocks: [element("p", "Welcome")],
  };
  const update = {
    version: lib.version,
    data: { ...lib.data, components: [component] },
  };
  for (const [part, data] of [
    ["design", update],
    [path.slice(root.length), {}],
    ["pages", {}],
  ] as const)
    expect(
      (
        await visitor.request.post("/api/v1/" + root + part, { data, headers })
      ).status(),
    ).toBe(404);
  const writes = await Promise.all([
    post(root + "design", update),
    post(root + "design", update),
  ]);
  expect(writes.map((r) => r.status()).sort()).toEqual([200, 409]);
  const viewer = await visitor.newPage();
  await viewer.goto("/");
  for (const screen of [viewer, page]) {
    await screen
      .getByRole("button", {
        name:
          screen === viewer
            ? "Orchid Shared with me · Blog"
            : "Orchid Garden · Blog",
        exact: true,
      })
      .click();
    await screen.getByRole("tab", { name: "Components", exact: true }).click();
    await screen.getByText("Garden card", { exact: true }).click();
    if (screen === viewer) {
      await expect(screen.getByLabel("Component name")).toHaveCount(0);
      await screen.getByRole("tab", { name: "Localization" }).click();
      await screen
        .locator("summary")
        .filter({ hasText: "Rose garden" })
        .click();
      await expect(screen.getByLabel("Draft language")).toHaveCount(0);
      await screen.getByRole("tab", { name: "Templates" }).click();
      await expect(screen.getByText("Studio", { exact: true })).toBeVisible();
      await expect(
        screen.getByRole("button", { name: "Use Studio" }),
      ).toHaveCount(0);
      await visitor.close();
    }
  }
  await page.getByLabel("Component name").fill("Plant card");
  await button("Rename component");
  await expect(page.getByText("Plant card", { exact: true })).toBeVisible();
  const renamed = (await get(root + "design")).data.components[0];
  expect(renamed.id).toBe(component.id);
  expect(renamed.name).toBe("Plant card");
  await page.getByRole("tab", { name: "Localization" }).click();
  const summary = page.locator("summary").filter({ hasText: "Rose garden" });
  await summary.click();
  await page.getByLabel("Draft language").fill("fr-CA");
  await page.getByLabel("Translation group").fill("flower-group");
  await button("Save language settings");
  await expect(summary).toContainText("Missing en");
  await page.getByLabel("Filter by language").selectOption("en");
  await expect(summary).toHaveCount(0);
  expect((await get(path)).document).toMatchObject({
    language: "fr-CA",
    translationKey: "flower-group",
    blocks: document.blocks,
  });
  await page.getByRole("tab", { name: "Templates" }).click();
  await button("Use Studio");
  await expect(page.getByLabel("Page template")).toHaveValue("Studio");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title", { exact: true }).fill("Test studio");
  await dialog.getByLabel("Address after").fill("studio-copy");
  await button("Create draft");
  await expect.poll(async () => (await get(root + "pages")).length).toBe(2);
  expect(await (await p.get(publicURL)).text()).toBe(liveBody);
  expect((await get(other + "design")).data.components).toEqual([]);
  const privatePages = await get(other + "pages");
  expect(privatePages).toHaveLength(1);
  expect(privatePages[0].language).toBeNull();
});

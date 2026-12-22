import { unzipSync, strFromU8 } from "fflate";
import { test, expect } from "@playwright/test";
test("CMS relationships, display fields and isolated recovery", async ({
  browser,
  page,
  baseURL,
}) => {
  const path = "/api/v1/",
    headers = { Origin: baseURL! },
    p = page.request;
  const site = {
    name: "Catalog",
    kind: "Business",
    locale: "en",
    template: "Blank",
    timezone: "UTC",
  };
  const post = (url: string, data: unknown) =>
    p.post(path + url, { data, headers });
  const get = async (url: string) => (await p.get(path + url)).json();
  expect(
    (
      await post("setup", {
        name: "Editor",
        email: "editor@example.org",
        password: "unique-example-pass",
        key: process.env.QA_KEY,
        workspace: "Store",
        site,
      })
    ).status(),
  ).toBe(201);
  const [source] = (await get("state")).sites;
  const workspace = source.workspace,
    base = "sites/" + source.id + "/";
  const other = await (
    await post("sites", { ...site, name: "Other", workspace })
  ).json();
  const collections = "sites/" + other.id + "/collections";
  const guest = await browser.newContext({ baseURL });
  const g = (url: string, data: unknown) =>
    guest.request.post(path + url, { data, headers });
  const importCollection = (
    await (
      await post(base + "collections", {
        name: "Inventory",
        fields: [{ label: "Quantity", type: "number", required: true }],
      })
    ).json()
  ).id;
  const importPath = base + "collections/" + importCollection;
  expect(
    (
      await post(importPath + "/import", {
        request: crypto.randomUUID(),
        rows: [[25], [30]],
        dryRun: false,
      })
    ).ok(),
  ).toBeTruthy();
  const [small, large] = await get(importPath + "?column=0&order=ascending");
  expect(small.data).toEqual([25]);
  expect(await get(importPath + "?column=0&search=30&exact=true")).toEqual([
    large,
  ]);
  const linkedFields = ["reference", "references"].map((type) => ({
    label: type,
    type,
    required: true,
    target: { collection: importCollection, field: 0 },
  }));
  const linkedSchema = { name: "Linked stock", fields: linkedFields };
  expect((await post(collections, linkedSchema)).status()).toBe(400);
  const linkedId = (
    await (await post(base + "collections", linkedSchema)).json()
  ).id;
  const linkedPath = base + "collections/" + linkedId;
  const linkedCells = [small.id, JSON.stringify([large.id, small.id])];
  expect(
    (
      await post(linkedPath, { data: [crypto.randomUUID(), linkedCells[1]] })
    ).status(),
  ).toBe(400);
  expect((await g(linkedPath, { data: linkedCells })).status()).toBe(401);
  const { code } = await (
    await post(base + "invite", { role: "viewer" })
  ).json();
  expect(
    (
      await g("join", {
        code,
        name: "Reader",
        email: "reader@example.org",
        password: "test-example-reader",
      })
    ).ok(),
  ).toBeTruthy();
  expect((await g(linkedPath, { data: linkedCells })).status()).toBe(404);
  const linkedItem = (
    await (await post(linkedPath, { data: linkedCells })).json()
  ).id;
  const changeLink = () =>
    post(linkedPath, { item: linkedItem, version: 1, data: linkedCells });
  expect(
    (await Promise.all([changeLink(), changeLink()]))
      .map((r) => r.status())
      .sort(),
  ).toEqual([200, 409]);
  const display = [{ data: ["25", "30, 25"] }];
  expect(await get(linkedPath + "?format=display")).toEqual(display);
  const linkedBackup = (await (await post(base + "backups", {})).json()).id;
  const linkedSnapshot = await get(base + "backups/" + linkedBackup);
  const damaged = {
    ...linkedSnapshot,
    items: linkedSnapshot.items.filter(
      (r: { id: string }) => r.id !== small.id,
    ),
  };
  expect((await post("imports", { workspace, data: damaged })).status()).toBe(
    400,
  );
  const linkedRestore = (
    await (
      await post(base + "backups/" + linkedBackup + "/restore", {
        name: "Linked copy",
      })
    ).json()
  ).id;
  expect(
    await get(
      "sites/" + linkedRestore + "/collections/" + linkedId + "?format=display",
    ),
  ).toEqual(display);

  const prices = (
    await (
      await post(base + "collections", {
        name: "Prices",
        fields: [
          { type: "boolean", label: "Offer", initial: true, required: true },
          {
            type: "number",
            label: "Discount",
            initial: 5,
            whenChecked: 0,
            required: true,
          },
        ],
      })
    ).json()
  ).id;
  expect(
    (
      await post(base + "collections/" + prices, { data: [false, 10] })
    ).status(),
  ).toBe(400);
  const selected = [small, large].map(
    ({ id, version }: { id: string; version: number }) => ({ id, version }),
  );
  const bulk = importPath + "/bulk";
  const change = { items: selected, column: 0, value: 42 };
  expect((await g(bulk, change)).status()).toBe(404);
  expect((await (await post(bulk, change)).json()).changes).toHaveLength(2);
  expect((await get(importPath))[0].data).toEqual([30]);
  expect(
    (
      await post(bulk, {
        ...change,
        preview: false,
        items: [selected[0], { ...selected[1], version: 9 }],
      })
    ).status(),
  ).toBe(409);
  expect((await get(importPath))[1].data).toEqual([25]);
  await guest.close();
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByRole("button", { name: /Catalog/ }).click();
  await button("Collections");
  await page.getByRole("button", { name: /Linked stock/ }).click();
  await button("New item");
  await page
    .getByRole("group", { name: "reference (required)", exact: true })
    .getByRole("button", { name: /25 ·/ })
    .click();
  await page
    .getByRole("group", { name: "references (required)", exact: true })
    .getByRole("button", { name: /30 ·/ })
    .click();
  await button("Save");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await get(linkedPath + "?format=display"))[0].data).toEqual([
    "25",
    "30",
  ]);
  await button("All collections");
  await page.getByRole("button", { name: /Prices/ }).click();
  await button("New item");
  await expect(page.getByRole("spinbutton", { name: "Discount" })).toHaveValue(
    "5",
  );
  await page.getByRole("checkbox", { name: "Offer" }).uncheck();
  await expect(page.getByRole("spinbutton", { name: "Discount" })).toHaveCount(
    0,
  );
  await button("Save");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await get(base + "collections/" + prices))[0].data).toEqual([
    false,
    null,
  ]);
  await button("All collections");
  await page.getByRole("button", { name: /Inventory/ }).click();
  await page.getByLabel("Search records").fill("25");
  await button("Apply filters");
  await expect(page.getByText("Quantity · 30")).toHaveCount(0);
  await expect(page.getByText("Quantity · 25")).toBeVisible();
  await page.getByLabel("Search records").fill("");
  await button("Apply filters");
  await expect(page.getByText("Quantity · 30")).toBeVisible();
  await button("Select this page");
  await button("Edit selected (2)");
  await page.getByLabel("Replacement value").fill("42");
  await button("Review changes");
  await button("Apply to 2 records");
  await expect(page.getByText("Quantity · 42")).toHaveCount(2);
  expect(await get(linkedPath + "?format=display")).toEqual([
    { data: ["42", "42"] },
    { data: ["42", "42, 42"] },
  ]);
  const saveMany = (value: number) =>
    post(bulk, {
      ...change,
      value,
      preview: false,
      items: selected.map((x) => ({ ...x, version: 2 })),
    });
  expect(
    (await Promise.all([saveMany(7), saveMany(8)]))
      .map((r) => r.status())
      .sort(),
  ).toEqual([200, 409]);
  const final = await get(importPath);
  expect(final[0].data).toEqual(final[1].data);
  await test.step("Publish a paginated blog in the disposable installation", async () => {
    const [home] = await get(base + "pages");
    const { document } = await get(base + "pages/" + home.id);
    for (let i = 0; i < 9; i++) {
      const created = await post(base + "pages", {
        document,
        kind: "post",
        slug: "blog/entry-" + i,
        title: "Entry " + i,
      });
      expect(created.ok()).toBeTruthy();
    }
    const { versions } = await get(base + "report");
    const release = await post(base + "publish", {
      versions,
      etag: null,
      mode: "publish",
    });
    expect(release.status()).toBe(201);
    const { id } = await release.json();
    const archive = "/s/" + source.id + "/_archive";
    expect(await (await p.get(archive)).text()).toContain(archive + "/2");
    expect(await (await p.get(archive + "/2")).text()).toContain("Entry 0");
    expect((await p.get(archive + "/3")).status()).toBe(404);
    const zip = unzipSync(
      await (await p.get(path + base + "releases/" + id + "/export")).body(),
    );
    expect(strFromU8(zip["_archive/2/index.html"])).toContain(
      "../../blog/entry-0/index.html",
    );
  });
});

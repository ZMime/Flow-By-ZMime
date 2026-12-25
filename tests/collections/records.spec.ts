import { wave } from "../wave";
import { SignJWT, importJWK } from "jose";
import { simplePNG } from "../png";
import { element } from "../../packages/engine";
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
  const makePages = importPath + "/pages";
  const batchPages = {
    items: [small, large].map(({ id, version }) => ({ id, version })),
    title: 0,
    slug: 0,
    body: [0],
    pattern: "数量/{slug}",
  };
  expect((await g(makePages, batchPages)).status()).toBe(404);
  expect(
    (
      await post(makePages, {
        ...batchPages,
        items: [{ id: small.id, version: 42 }],
      })
    ).status(),
  ).toBe(409);
  expect(
    (await post(makePages, { ...batchPages, pattern: "../{slug}" })).status(),
  ).toBe(400);
  const previewPages = await (await post(makePages, batchPages)).json();
  expect(
    previewPages.pages.map((p: { slug: string }) => p.slug).sort(),
  ).toEqual(["数量/25", "数量/30"]);
  const generate = () => post(makePages, { ...batchPages, preview: false });
  const race = await Promise.all([generate(), generate()]);
  expect(race.map((r) => r.status()).sort()).toEqual([201, 409]);
  const createdPath =
    base + "pages/" + (await race.find((r) => r.ok())!.json()).ids[0];
  const {
    title,
    document: copy,
    slug: prior,
    kind,
    version,
  } = await get(createdPath);
  expect(
    (
      await post(createdPath, {
        title,
        document: copy,
        slug: "new-address",
        kind,
        version,
        archived: false,
      })
    ).ok(),
  ).toBeTruthy();
  expect(await get(createdPath + "/paths")).toEqual([{ slug: prior }]);
  expect((await get(createdPath + "/versions"))[1].slug).toBe(prior);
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
  const asset = (
    await (
      await post(base + "media", {
        name: "Garden",
        base64: simplePNG().toString("base64"),
      })
    ).json()
  ).id;
  expect(
    (
      await post(base + "media/" + asset + "/details", {
        alt: "Blue iris",
        folder: "",
        version: 0,
      })
    ).ok(),
  ).toBeTruthy();
  const upload = async (name: string) =>
    (
      await (
        await post(base + "files", {
          name,
          format: "txt",
          data: Buffer.from(name).toString("base64"),
        })
      ).json()
    ).id;
  const visible = await upload("Opening hours"),
    hidden = await upload("Private notes");
  const sample = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, {
      mimeType: "video/mp4;codecs=vp9",
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise<void>(
      (done) => (recorder.onstop = () => done()),
    );
    recorder.start();
    for (const color of ["red", "green", "blue"]) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 64, 64);
      await new Promise((done) => setTimeout(done, 180));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((t) => t.stop());
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  });
  const padding = Buffer.alloc(220000);
  padding.writeUInt32BE(padding.length);
  padding.write("free", 4);
  const movie = Buffer.concat([Buffer.from(sample), padding]);
  const clipUpload = {
    format: "mp4",
    name: "Garden tour",
    data: Buffer.from(movie).toString("base64"),
  };
  expect((await g(base + "files", clipUpload)).status()).toBe(404);
  const clips = await Promise.all([
    post(base + "files", clipUpload),
    post(base + "files", clipUpload),
  ]);
  expect(clips.map((x) => x.status()).sort()).toEqual([200, 201]);
  const clip = (await clips[0].json()).id;
  const sound = {
    name: "Field recording",
    format: "wav",
    data: wave().toString("base64"),
  };
  expect((await g(base + "files", sound)).status()).toBe(404);
  const audioUploads = await Promise.all([
    post(base + "files", sound),
    post(base + "files", sound),
  ]);
  expect(audioUploads.map((r) => r.status()).sort()).toEqual([200, 201]);
  const recording = (await audioUploads[0].json()).id;
  const catalog = {
    name: "Guides",
    fields: ["image", "images", "rich", "file", "file", "clip"].map(
      (type, i) => ({
        type,
        label: ["Cover", "Photos", "Description", "Guide", "Notes", "Film"][i],
        required: true,
      }),
    ),
  };
  const guideId = (await (await post(base + "collections", catalog)).json()).id;
  const guides = base + "collections/" + guideId;
  const foreign =
    collections + "/" + (await (await post(collections, catalog)).json()).id;
  const formatted = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", marks: [{ type: "bold" }], text: "<Garden>" },
        ],
      },
    ],
  });
  const data = [
    asset,
    JSON.stringify([asset]),
    formatted,
    visible,
    hidden,
    clip,
  ];
  expect((await post(foreign, { data })).status()).toBe(400);
  expect((await g(guides, { data })).status()).toBe(404);
  const item = (await (await post(guides, { data })).json()).id;
  const replace = () => post(guides, { data, item, version: 1 });
  expect(
    (await Promise.all([replace(), replace()])).map((r) => r.status()).sort(),
  ).toEqual([200, 409]);
  expect((await get(base + "media"))[0].records).toBe(1);
  const snapshot = await get(
    base + "backups/" + (await (await post(base + "backups", {})).json()).id,
  );
  expect((await post("imports", { workspace, data: snapshot })).ok()).toBe(
    true,
  );
  for (const missing of ["images", "resources"])
    expect(
      (
        await post("imports", {
          workspace,
          data: { ...snapshot, [missing]: [] },
        })
      ).status(),
    ).toBe(400);
  const [homepage] = await get(base + "pages");
  const original = await get(base + "pages/" + homepage.id);
  await test.step("Independent HTTP MCP client", async () => {
    const grant = await (
      await post(base + "connections", {
        subject: "reader",
        client: "test",
        permission: "read",
      })
    ).json();
    const reader = await new SignJWT({ scope: "flow:read", client_id: "test" })
      .setProtectedHeader({ alg: "ES256", typ: "at+jwt" })
      .setSubject("reader")
      .setAudience(baseURL + "/mcp")
      .setIssuer("https://issuer.example.org")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(await importJWK(JSON.parse(process.env.QA_PRIVATE!), "ES256"));
    // Exercise a second client using only JSON-RPC and the HTTP interface.
    const exchange = async (
      method: string,
      params: object,
      id?: number,
      protocol?: string,
    ) => {
      const response = await p.post("/mcp", {
        headers: {
          Authorization: "Bearer " + reader,
          Accept: "application/json, text/event-stream",
          ...(protocol ? { "MCP-Protocol-Version": protocol } : {}),
        },
        data: { jsonrpc: "2.0", method, params, id },
      });
      if (id === undefined) {
        expect(response.status()).toBe(202);
        return;
      }
      expect(response.status()).toBe(200);
      const message = await response.json();
      expect(message.id).toBe(id);
      expect(message.jsonrpc).toBe("2.0");
      return message.result;
    };
    const negotiated = await exchange(
      "initialize",
      {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "flow-http-test", version: "1.0" },
      },
      1,
    );
    expect(negotiated.capabilities.tools).toBeDefined();
    const protocol = negotiated.protocolVersion;
    await exchange("notifications/initialized", {}, undefined, protocol);
    expect(await exchange("ping", {}, 2, protocol)).toEqual({});
    const catalog = await exchange("tools/list", {}, 3, protocol);
    expect(
      catalog.tools.find((t: { name: string }) => t.name === "list_pages")
        .inputSchema.type,
    ).toBe("object");
    const readPages = await exchange(
      "tools/call",
      { name: "list_pages", arguments: { site: source.id } },
      4,
      protocol,
    );
    expect(readPages.isError).toBeFalsy();
    expect(JSON.stringify(readPages.content)).toContain(homepage.id);
    expect(
      (
        await exchange(
          "tools/call",
          { name: "list_pages", arguments: { site: other.id } },
          5,
          protocol,
        )
      ).isError,
    ).toBe(true);

    expect(
      (await post(base + "connections/revoke", { id: grant.id })).ok(),
    ).toBeTruthy();
  });
  const article = {
    kind: "post",
    slug: "blog/members",
    title: "For members",
    document: {
      ...original.document,
      blocks: [element("h1", "Private orchid guide")],
      article: { excerpt: "Secret excerpt", tags: ["Confidential"] },
    },
  };
  const pageId = (await (await post(base + "pages", article)).json()).id;
  const accessPath = base + "pages/" + pageId + "/access";
  const protection = {
    enabled: true,
    password: "private-page-example",
    version: 0,
  };
  expect((await g(accessPath, protection)).status()).toBe(404);
  expect(
    (
      await post(
        "sites/" + other.id + "/pages/" + pageId + "/access",
        protection,
      )
    ).status(),
  ).toBe(409);
  const oldReport = await get(base + "report");
  const staged = (
    await (
      await post(base + "publish", {
        mode: "stage",
        versions: oldReport.versions,
        etag: null,
      })
    ).json()
  ).id;
  const protect = () => post(accessPath, protection);
  expect(
    (await Promise.all([protect(), protect()])).map((r) => r.status()).sort(),
  ).toEqual([200, 409]);
  expect(
    (
      await post(base + "publish", { versions: oldReport.versions, etag: null })
    ).status(),
  ).toBe(409);
  expect(
    (await post(base + "activate", { id: staged, etag: null })).status(),
  ).toBe(409);
  const draftPreview = path + base + "preview/" + article.slug;
  expect(await (await guest.request.get(draftPreview)).text()).toContain(
    "Private orchid guide",
  );
  expect(
    (
      await guest.request.get(path + "sites/" + other.id + "/preview/")
    ).status(),
  ).toBe(404);
  const lockedBackup = (await (await post(base + "backups", {})).json()).id;
  const exported = await get(base + "backups/" + lockedBackup);
  expect(JSON.stringify(exported)).not.toContain("s1$");
  expect(JSON.stringify(exported)).not.toContain(protection.password);
  const restored = (
    await (
      await post(base + "backups/" + lockedBackup + "/restore", {
        name: "Protected copy",
      })
    ).json()
  ).id;
  expect((await p.get(path + "sites/" + restored + "/report")).status()).toBe(
    409,
  );
  const sourceCopy = (await get("sites/" + restored + "/pages")).find(
    (p: { slug: string }) => p.slug === article.slug,
  );
  const duplicate = await post(
    "sites/" + restored + "/pages/" + sourceCopy.id + "/duplicate",
    { title: "Second copy", slug: "blog/second", version: sourceCopy.version },
  );
  expect(duplicate.status()).toBe(201);
  const duplicateId = (await duplicate.json()).id;
  expect(
    (await get("sites/" + restored + "/pages")).find(
      (p: { id: string }) => p.id === duplicateId,
    ).locked,
  ).toBe(1);
  expect((await post("search", { term: "", offset: -1 })).status()).toBe(400);
  const viewerMatches = await (
    await g("search", { term: "For members" })
  ).json();
  expect(viewerMatches.items.length).toBe(1);
  expect(viewerMatches.items[0].site).toBe(source.id);
  expect(
    (await (await g("search", { term: "Second copy" })).json()).items,
  ).toEqual([]);
  expect(
    (await (await post("search", { term: "Private orchid guide" })).json())
      .items,
  ).toEqual([]);
  expect(
    (await (await guest.request.get(path + "notifications")).json()).items,
  ).toEqual([]);
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await button("Find and open");
  const jump = page.getByRole("combobox", { name: "Search all websites" });
  await expect(jump).toBeFocused();
  await jump.fill("For members");
  await page.getByRole("option", { name: /For members.*Catalog/ }).click();
  await button("Close designer");
  await page.keyboard.press("Control+k");
  await jump.fill("Account");
  await jump.press("Enter");
  await expect(page.getByRole("dialog", { name: "Account" })).toBeVisible();
  await button("Close");
  await button("MCP");
  await page.getByText("Client setup and diagnostics").click();
  await page.getByLabel("Client type").selectOption("Codex");
  await expect(page.getByLabel("Connection settings")).toHaveValue(
    /FLOW_MCP_TOKEN/,
  );
  await button("Check MCP discovery");
  await expect(
    page.getByText(/OAuth challenge and discovery verified/),
  ).toBeVisible();
  await button("Close");
  for (const [tool, heading] of [
    ["Activity", "Activity"],
    ["People", "Collaborators"],
    ["Backups", "Content backups"],
  ]) {
    await button(tool);
    await expect(page.getByRole("dialog", { name: heading })).toBeVisible();
    await button("Close");
  }
  await page.keyboard.press("Control+k");
  await jump.fill("Guides");
  await page.getByRole("option", { name: /Guides.*Catalog/ }).click();
  await expect(page.getByRole("heading", { name: "Guides" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await jump.fill("Blog");
  await jump.press("Enter");
  await page.getByRole("tab", { name: "Blog", exact: true }).click();
  await button("Page access For members");
  await expect(page.getByLabel("New page password")).toHaveValue("");
  await button("Close");
  await page.getByRole("tab", { name: "Media", exact: true }).click();
  const photo = page.locator("figure").filter({ hasText: "Garden" }).first();
  await photo.getByText("Image details").click();
  await photo.getByLabel("Output format").selectOption("save-webp");
  await photo.getByRole("button", { name: "Convert image" }).click();
  await expect(
    page.getByRole("link", { name: /Garden.*\.webp/i }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Collections", exact: true }).click();
  await page.getByRole("button", { name: /Guides/ }).click();
  await button("New item");
  await page.getByRole("dialog").getByLabel("Cover").selectOption(asset);
  await page.getByRole("dialog").getByLabel("Photos").selectOption([asset]);
  await page.getByRole("combobox", { name: /Guide/ }).selectOption(visible);
  await page.getByRole("combobox", { name: /^Notes/ }).selectOption(hidden);
  await page.getByRole("combobox", { name: /^Film/ }).selectOption(clip);
  await page.locator(".ProseMirror").click();
  await page.keyboard.type("New entry");
  await button("Save");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Description · New entry")).toBeVisible();
  await button("All collections");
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
  await button("Create draft pages");
  await page.getByLabel("Address pattern").fill("inventory/{slug}");
  await button("Review drafts");
  await expect(page.getByText("25 · /inventory/25")).toBeVisible();
  await button("Create 2 drafts");
  await expect(
    page.getByText("Drafts created. Review them in Pages."),
  ).toBeVisible();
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
    const card = {
      ...element("collection"),
      binding: { collection: guideId, fields: [0, 1, 2, 3, 5], limit: 2 },
    };
    expect(
      (
        await post(base + "pages", {
          kind: "page",
          slug: "गाइड",
          title: "Guides",
          document: {
            ...document,
            redirects: [{ from: "ancien/été", status: 301 }],
            search: {
              icon: asset,
              schema: "Event",
              date: "2029-01-31",
              venue: "Orchid Hall",
            },
            blocks: [...document.blocks, card],
          },
        })
      ).ok(),
    ).toBeTruthy();
    const missing = await post(base + "pages", {
      kind: "page",
      slug: "missing",
      title: "Page unavailable",
      document: {
        ...document,
        notFound: true,
        blocks: [element("h1", "Try another address")],
      },
    });
    expect(missing.status()).toBe(201);
    const tour = {
      ...element("video", "Garden walk"),
      clip,
      transcript: "Look at <blue> flowers.",
    };
    const crop = (
      await (
        await post(base + "media", {
          name: "Mobile garden",
          base64: simplePNG(16, 16).toString("base64"),
        })
      ).json()
    ).id;
    // 16x16 green still images encoded with Pillow.
    const alternatives: string[] = [];
    for (const [format, data] of [
      [
        "webp",
        "UklGRjoAAABXRUJQVlA4IC4AAADQAQCdASoQABAAAUAmJaACdLoB+AADsAD+82mX/mwIGaH0wf+mkeNI8aR8poAA",
      ],
      [
        "avif",
        "AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAHgAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAEAAAABAAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAJm1kYXQSAAoGGAz/2BCAMhIUAAMMMMQAAHidbSDV198cbHQ=",
      ],
    ]) {
      const input = { format, data, name: "Garden " + format };
      expect((await g(base + "files", input)).status()).toBe(404);
      expect(
        (
          await post(base + "files", { ...input, data: data.slice(0, 24) })
        ).status(),
      ).toBe(400);
      const uploads = await Promise.all([
        post(base + "files", input),
        post(base + "files", input),
      ]);
      expect(uploads.map((r) => r.status()).sort()).toEqual([200, 201]);
      alternatives.push((await uploads[0].json()).id);
    }
    const figure = element("figure", "Garden in spring");
    const comparison = {
      ...element("div", "", {}, figure.id),
      widget: "slider",
    };
    const duplicatePage = {
      kind: "page",
      slug: "duplicate-guide",
      title: "Duplicate guide",
      document: {
        ...document,
        blocks: [
          ...document.blocks,
          tour,
          element("consent"),
          element("form"),
          ...alternatives.map((modernImage, i) => ({
            ...element("img", "Garden " + i),
            image: crop,
            modernImage,
            priority: i === 0,
          })),
          figure,
          comparison,
          {
            ...element("img", "Morning", {}, comparison.id),
            image: asset,
            smallImage: crop,
            mobileCrop: true,
          },
          { ...element("img", "Afternoon", {}, comparison.id), image: crop },
          { ...element("svg", "Verified"), icon: "check" },
          {
            ...element("audio", "Orchard"),
            clip: recording,
            transcript: "Quiet garden.",
          },
          element("ul", "Orchid\nIris"),
          {
            ...element("table", "Garden hours"),
            cells: [
              ["Day", "Time"],
              ["Friday", "9 am"],
            ],
          },
        ],
        search: { canonical: "गाइड", nofollow: true, nosnippet: true },
      },
    };
    expect(
      (await post("sites/" + other.id + "/pages", duplicatePage)).status(),
    ).toBe(400);
    expect((await g(base + "pages", duplicatePage)).status()).toBe(404);
    expect((await post(base + "pages", duplicatePage)).status()).toBe(201);
    const initialReview = await get(base + "report");
    const guardURL = base + "performance-policy";
    const strict = { workspace, version: 0, strict: true, budget: 1000 };
    expect((await g(guardURL, strict)).status()).toBe(404);
    expect((await post(guardURL, { ...strict, budget: 999 })).status()).toBe(
      400,
    );
    const race = await Promise.all([
      post(guardURL, strict),
      post(guardURL, strict),
    ]);
    expect(race.map((r) => r.status()).sort()).toEqual([200, 409]);
    const denied = await get(base + "report");
    expect(denied.blocked).toBe(true);
    expect(denied.versions).not.toEqual(initialReview.versions);
    for (const versions of [initialReview.versions, denied.versions]) {
      expect(
        (await post(base + "publish", { versions, etag: null })).status(),
      ).toBe(409);
    }
    expect(
      (
        await post(guardURL, {
          ...strict,
          version: 1,
          strict: false,
          budget: 200000,
        })
      ).status(),
    ).toBe(200);
    const { versions, weights } = await get(base + "report");
    expect(weights.find((w: { slug: string }) => w.slug === "गाइड").clips).toBe(
      movie.length,
    );
    const release = await post(base + "publish", {
      versions,
      etag: null,
      mode: "publish",
    });
    expect(release.status()).toBe(201);
    const { id } = await release.json();
    const publicRoot = "/s/" + source.id + "/";
    expect((await post(guardURL, { ...strict, version: 2 })).status()).toBe(
      200,
    );
    const releases = await get(base + "releases");
    expect(
      (await post(base + "activate", { id, etag: releases.etag })).status(),
    ).toBe(409);
    expect((await get(base + "releases")).etag).toBe(releases.etag);
    expect(
      (
        await post(guardURL, {
          ...strict,
          version: 3,
          strict: false,
          budget: 200000,
        })
      ).status(),
    ).toBe(200);
    const visitor = await browser.newContext({ baseURL });
    expect((await visitor.request.get(draftPreview)).status()).toBe(401);
    const location = publicRoot + "गाइड";
    const copyHTML = await (
      await visitor.request.get(publicRoot + "duplicate-guide")
    ).text();
    expect(copyHTML).toContain('aria-label="Garden walk"');
    expect(copyHTML).toContain("Look at &lt;blue&gt; flowers.");
    expect(copyHTML).toContain(
      'rel="canonical" href="' +
        new URL(location, baseURL).origin +
        location +
        '"',
    );
    expect(copyHTML).toContain('content="index,nofollow,nosnippet"');
    expect(
      await (await visitor.request.get(publicRoot + "sitemap.xml")).text(),
    ).not.toContain("duplicate-guide");
    expect((await p.get(path + base + "preview/गाइड")).status()).toBe(200);
    const redirect = await visitor.request.get(publicRoot + "ancien/été", {
      maxRedirects: 0,
    });
    expect(redirect.status()).toBe(301);
    expect(decodeURI(new URL(redirect.headers().location).pathname)).toBe(
      location,
    );
    const moviePath = publicRoot + "_files/" + clip;
    const slice = await visitor.request.get(moviePath, {
      headers: { Range: "bytes=4-7" },
    });
    expect(slice.status()).toBe(206);
    expect(slice.headers()["cache-control"]).toContain("immutable");
    expect(await slice.text()).toBe("ftyp");
    expect(await (await visitor.request.get(moviePath)).body()).toEqual(
      Buffer.from(movie),
    );
    const cinema = await visitor.newPage();
    await cinema.goto(location);
    const video = cinema.locator("video").first();
    await expect(video).toBeVisible();
    await expect
      .poll(() => video.evaluate((v) => (v as HTMLVideoElement).videoWidth))
      .toBe(64);
    await cinema.goto(publicRoot + "duplicate-guide");
    await expect(
      cinema.getByRole("table", { name: "Garden hours" }),
    ).toBeVisible();
    await expect(
      cinema.getByRole("columnheader", { name: "Time" }),
    ).toBeVisible();
    await expect(
      cinema.getByRole("listitem").filter({ hasText: "Iris" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        cinema
          .locator("audio")
          .evaluate((a) => (a as HTMLAudioElement).duration),
      )
      .toBe(1);
    await expect(
      cinema
        .getByRole("figure", { name: "Garden in spring" })
        .locator("figcaption"),
    ).toHaveText("Garden in spring");
    await expect(cinema.getByRole("img", { name: "Verified" })).toBeVisible();
    for (const [i, key] of alternatives.entries()) {
      const img = cinema.getByRole("img", { name: "Garden " + i, exact: true });
      await img.scrollIntoViewIfNeeded();
      expect(
        await img.evaluate(async (el: HTMLImageElement) => {
          await el.decode();
          return el.currentSrc;
        }),
      ).toContain("_files/" + key);
      expect(
        (await visitor.request.get(publicRoot + "_files/" + key)).headers()[
          "content-type"
        ],
      ).toBe("image/" + key.split(".")[1]);
    }
    await cinema.setViewportSize({ width: 390, height: 810 });
    await expect
      .poll(() =>
        cinema
          .getByRole("img", { name: "Morning" })
          .evaluate((el: HTMLImageElement) => el.currentSrc),
      )
      .toContain("_media/" + crop);
    const after = cinema.getByRole("img", { name: "Afternoon" });
    await expect(after).toHaveCSS("clip-path", "inset(0px 50% 0px 0px)");
    await cinema.getByRole("radio", { name: "75%" }).check();
    await expect(after).toHaveCSS("clip-path", "inset(0px 25% 0px 0px)");
    const stats = base + "analytics";
    expect((await post(stats, { version: 0, enabled: true })).status()).toBe(
      200,
    );
    const headersForVisitor = { "User-Agent": "Mozilla Desktop" };
    const countVisit = () =>
      visitor.request.get(publicRoot, { headers: headersForVisitor });
    expect(await (await countVisit()).text()).toContain("Privacy choices");
    const submitURL = (await cinema.locator("form").getAttribute("action"))!;
    const submitVisit = () =>
      visitor.request.post(submitURL, {
        headers: headersForVisitor,
        form: {
          f0: "Guest",
          f1: "guest@example.org",
          f2: "Hello",
          consent: "on",
        },
      });
    expect((await submitVisit()).status()).toBe(200);
    const privacy = cinema.getByRole("link", { name: "Privacy choices" });
    const preferenceURL = (await privacy.getAttribute("href"))!;
    expect(
      (
        await visitor.request.post(preferenceURL, {
          headers: { Origin: "https://example.org" },
          form: { analytics: "yes" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await visitor.request.post(preferenceURL, {
          headers,
          form: { analytics: "maybe" },
        })
      ).status(),
    ).toBe(400);
    await privacy.click();
    await expect(
      cinema.getByText("Analytics permission is off."),
    ).toBeVisible();
    await cinema.getByRole("button", { name: "Allow analytics" }).click();
    await expect(cinema).toHaveURL(
      new URL(publicRoot + "duplicate-guide", baseURL).href,
    );
    const preference = (await visitor.cookies()).find(
      (x) => x.name === "flow_analytics_" + source.id,
    );
    expect(preference).toMatchObject({
      value: "yes",
      path: publicRoot,
      httpOnly: true,
    });
    await countVisit();
    expect((await submitVisit()).status()).toBe(200);
    await expect.poll(async () => (await get(stats)).views).toBe(1);
    await expect.poll(async () => (await get(stats)).forms).toBe(1);
    await privacy.click();
    await expect(cinema.getByText("Analytics permission is on.")).toBeVisible();
    await cinema.getByRole("button", { name: "Decline analytics" }).click();
    await expect(privacy).toBeVisible();
    expect(
      (await visitor.cookies()).some(
        (x) => x.name === "flow_analytics_" + source.id,
      ),
    ).toBe(false);
    await countVisit();
    expect((await submitVisit()).status()).toBe(200);
    expect(await get(stats)).toMatchObject({ views: 1, forms: 1 });
    await cinema.close();
    const absent = await visitor.request.get(publicRoot + "no/such/page");
    expect(absent.status()).toBe(404);
    expect(await absent.text()).toContain("Try another address");
    expect(
      await (
        await visitor.request.get(publicRoot + "sitemap-index.xml")
      ).text(),
    ).toContain("sitemap.xml");
    expect(
      await (await visitor.request.get(publicRoot + "sitemap.xml")).text(),
    ).not.toContain("/missing");
    const lockedUrl = publicRoot + article.slug;
    const gate = await visitor.request.get(lockedUrl);
    expect(await gate.text()).not.toContain("Private orchid guide");
    expect(await gate.text()).toContain("Page password");
    expect(
      await (await visitor.request.get(publicRoot + "feed.xml")).text(),
    ).not.toContain("Secret excerpt");
    expect(
      await (await visitor.request.get(publicRoot + "sitemap.xml")).text(),
    ).not.toContain(article.slug);
    const unlock = (password: string) =>
      visitor.request.post(publicRoot + "_unlock/" + id + "/" + pageId, {
        form: { password },
      });
    expect((await unlock("bad")).status()).toBe(403);
    const unlocked = await unlock(protection.password);
    expect(unlocked.headers()["cache-control"]).toContain("no-store");
    expect(await unlocked.text()).toContain("Private orchid guide");
    const livePage = await visitor.newPage();
    await livePage.goto(lockedUrl);
    await livePage.getByLabel("Page password").fill(protection.password);
    await livePage.getByRole("button", { name: "Open page" }).click();
    await expect(
      livePage.getByRole("heading", { name: "Private orchid guide" }),
    ).toBeVisible();
    expect(
      (
        await post(accessPath, {
          ...protection,
          version: 1,
          password: "replacement-example",
        })
      ).ok(),
    ).toBeTruthy();
    expect((await unlock(protection.password)).status()).toBe(403);
    expect((await unlock("replacement-example")).status()).toBe(200);
    await guest.close();
    const archive = "/s/" + source.id + "/_archive";
    expect(await (await p.get(archive)).text()).toContain(archive + "/2");
    expect(await (await p.get(archive + "/2")).text()).toContain("Entry 0");
    expect((await p.get(archive + "/3")).status()).toBe(404);
    const exportURL = path + base + "releases/" + id + "/export";
    expect((await visitor.request.get(exportURL)).ok()).toBe(false);
    const zip = unzipSync(await (await p.get(exportURL)).body());
    expect(
      Object.values(zip).every(
        (bytes) => !Buffer.from(bytes).includes("Private orchid guide"),
      ),
    ).toBe(true);
    expect(strFromU8(zip["404.html"])).toContain("Try another address");
    expect(strFromU8(zip["duplicate-guide/index.html"])).toContain(
      'srcset="../_media/' + crop + '.png 32w"',
    );
    const exported = strFromU8(zip["duplicate-guide/index.html"]);
    for (const key of alternatives) {
      expect(exported).toContain('srcset="../_files/' + key + '"');
      expect(zip["_files/" + key]).toBeDefined();
    }
    expect(exported).toContain(
      'as="image" href="../_files/' + alternatives[0] + '"',
    );
    expect(zip["sitemap-index.xml"]).toBeDefined();
    expect(strFromU8(zip["duplicate-guide/index.html"])).toContain(
      'src="../_files/' + recording + '"',
    );
    expect(Buffer.from(zip["_files/" + recording])).toEqual(wave());
    expect(strFromU8(zip["duplicate-guide/index.html"])).toContain(
      'src="../_files/' + clip + '"',
    );
    const html = strFromU8(zip["गाइड/index.html"]);
    expect(html).toContain(
      '<link rel="icon" href="../_media/' + asset + '.png">',
    );
    expect(html).toContain('datetime="2029-01-31"');
    expect(html).toContain('"@type":"Event"');
    expect(html).toContain("<strong>&lt;Garden&gt;</strong>");
    expect(html).toContain('alt="Blue iris"');
    expect(html).toContain("../_media/" + asset + ".png");
    expect(html).toContain("../_files/" + visible);
    expect(html).toContain('src="../_files/' + clip + '"');
    expect(Buffer.from(zip["_files/" + clip])).toEqual(Buffer.from(movie));
    expect(zip["_media/" + asset + ".png"]).toBeDefined();
    expect(zip["_files/" + visible]).toBeDefined();
    expect(zip["_files/" + hidden]).toBeUndefined();
    expect(
      (await p.get("/s/" + source.id + "/_files/" + hidden)).status(),
    ).toBe(404);
    await test.step("Customize a static copy without running the code in Flow", async () => {
      await button("Releases");
      await page.getByRole("button", { name: "Customize ZIP" }).first().click();
      const dialog = page.getByRole("dialog", { name: "Customize static ZIP" });
      await expect(dialog.locator(".monaco-editor").first()).toBeVisible({
        timeout: 15000,
      });
      await dialog.getByLabel("Plain text editor").check();
      await expect(
        dialog.locator('option[value="duplicate-guide/index.html"]'),
      ).toHaveCount(1);
      const edit = dialog.getByRole("textbox", { name: "Custom code" });
      await edit.fill("<aside>Export only</aside>");
      await dialog.getByLabel("Code section").selectOption("css");
      await edit.fill("aside { color: #123456; }");
      await dialog
        .getByLabel("Apply to")
        .selectOption("duplicate-guide/index.html");
      await dialog.getByLabel("Code section").selectOption("javascript");
      await edit.fill("let broken = ;");
      await button("Validate and build ZIP");
      await expect(dialog.getByRole("alert")).toContainText("javascript");
      await edit.fill('document.title = "Custom script ran";');
      const saveSettings = page.waitForEvent("download");
      await button("Save settings");
      const settingsFile = await saveSettings;
      expect(settingsFile.suggestedFilename()).toMatch(
        new RegExp("^flow-code\\." + source.id + "\\.[a-f0-9-]{36}\\.json$"),
      );
      const projectBytes = await (
        await import("node:fs/promises")
      ).readFile(await settingsFile.path());
      expect(projectBytes.toString()).toContain("aside { color: #123456; }");
      await edit.fill("/* changed */");
      page.once("dialog", (dialog) => dialog.accept());
      await dialog.getByLabel("Load settings").setInputFiles({
        name: settingsFile.suggestedFilename(),
        mimeType: "application/json",
        buffer: projectBytes,
      });
      await expect(dialog.getByLabel("Apply to")).toHaveValue("*");
      await dialog
        .getByLabel("Apply to")
        .selectOption("duplicate-guide/index.html");
      await expect(edit).toHaveValue('document.title = "Custom script ran";');
      await button("Validate and build ZIP");
      const download = dialog.getByRole("button", {
        name: "Download customized ZIP",
      });
      await expect(download).toBeDisabled();
      await dialog.getByLabel(/I reviewed all code/).check();
      const saved = page.waitForEvent("download");
      await download.click();
      const customized = unzipSync(
        await (
          await import("node:fs/promises")
        ).readFile(await (await saved).path()),
      );
      expect(strFromU8(customized["index.html"])).toContain("Export only");
      expect(strFromU8(customized["index.html"])).toContain(
        '<link rel="stylesheet" href="_custom/',
      );
      expect(strFromU8(customized["index.html"])).not.toContain(
        '<script defer src="_custom/',
      );
      expect(strFromU8(customized["duplicate-guide/index.html"])).toContain(
        '<script defer src="../_custom/',
      );
      const exportedSite = await browser.newContext({
        serviceWorkers: "block",
      });
      try {
        await exportedSite.route("**/*", (route) => {
          const url = new URL(route.request().url());
          const file = decodeURIComponent(url.pathname.slice(1));
          if (
            url.origin !== "https://static.example" ||
            !Object.hasOwn(customized, file)
          )
            return route.abort();
          return route.fulfill({
            body: Buffer.from(customized[file]),
            contentType: file.endsWith(".html")
              ? "text/html; charset=utf-8"
              : file.endsWith(".js")
                ? "text/javascript"
                : file.endsWith(".css")
                  ? "text/css"
                  : "application/octet-stream",
          });
        });
        const opened = await exportedSite.newPage();
        await opened.goto("https://static.example/duplicate-guide/index.html");
        await expect(opened).toHaveTitle("Custom script ran");
        await expect(
          opened.getByText("Export only", { exact: true }),
        ).toHaveCSS("color", "rgb(18, 52, 86)");
      } finally {
        await exportedSite.close();
      }
      expect(await page.title()).not.toBe("Custom script ran");
      expect(
        await page.locator("aside").filter({ hasText: "Export only" }).count(),
      ).toBe(0);
      expect(
        await (
          await visitor.request.get(publicRoot + "duplicate-guide")
        ).text(),
      ).not.toContain("Export only");
      page.once("dialog", async (d) => {
        await d.accept();
      });
      await button("Close");
      await expect(
        page.getByRole("dialog", { name: "Website releases" }),
      ).toBeVisible();
      await button("Close");
    });
    await visitor.close();
    expect(strFromU8(zip["_archive/2/index.html"])).toContain(
      "../../blog/entry-0/index.html",
    );
  });
  await test.step("Create independent draft from a workspace layout", async () => {
    const text = element("h1", "Reusable header");
    const layout = (
      await (
        await post(base + "layouts", {
          format: "flow-layout",
          schema: 1,
          title: "Editorial header",
          revision: 1,
          blocks: [text],
        })
      ).json()
    ).id;
    await page.getByRole("tab", { name: "Pages", exact: true }).click();
    await button("New page");
    await page.getByLabel("Page template").selectOption(layout);
    await page.locator('input[name="title"]').fill("Another article");
    await page.locator('input[name="slug"]').fill("team/design");
    await button("Create draft");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const entry = (await get(base + "pages")).find(
      (r: { slug: string }) => r.slug === "team/design",
    );
    const block = (await get(base + "pages/" + entry.id)).document.blocks[0];
    expect(block.text).toBe(text.text);
    expect(block.id).not.toBe(text.id);
    await button("CMS collections");
    await page.getByLabel("CMS source").selectOption(guideId);
    await expect(
      page.getByRole("button", { name: "Insert collection list" }),
    ).toBeDisabled();
    await page
      .getByRole("dialog")
      .getByLabel("Description", { exact: true })
      .check();
    await button("Insert collection list");
    await expect(
      page.getByRole("combobox", { name: "Collection", exact: true }),
    ).toHaveValue(guideId);
    await button("Undo");
    await page.getByLabel("Element type").selectOption("table");
    await button("Add element");
    const canvas = page.frameLocator('iframe[title="Page canvas"]');
    const table = canvas.locator("[id]:has(>table)");
    await expect(table).toHaveAttribute("data-flow-movable", "true");
    const fromBox = await table.boundingBox();
    const toBox = await canvas.locator("#b" + block.id).boundingBox();
    if (!fromBox || !toBox) throw Error("Canvas layers are missing");
    await page.mouse.move(fromBox.x + 55, fromBox.y + 14);
    await page.mouse.down();
    await page.mouse.move(toBox.x + 55, toBox.y + 10, { steps: 12 });
    await page.mouse.up();
    await expect(
      canvas.locator("main [id]").first().locator("table"),
    ).toHaveCount(1);
    await button("Undo");
    await expect(canvas.locator("main [id]").first()).toHaveAttribute(
      "id",
      "b" + block.id,
    );
    await page.getByLabel("Table caption").fill("Hours");
    await page.getByLabel("Heading 1", { exact: true }).fill("Weekday");
    await page.getByLabel("Weekday", { exact: true }).fill("Monday");
    await button("Add row");
    await page.getByLabel("Element type").selectOption("ol");
    await button("Add element");
    await page.getByLabel("List items (one per line)").fill("First\nSecond");
    await page.getByLabel("Element type").selectOption("audio");
    await button("Add element");
    await page.getByLabel("Hosted clip").selectOption(recording);
    await page.getByLabel("Audio name").fill("Test sound");
    await page.getByLabel("Element type").selectOption("video");
    await button("Add element");
    await page.getByLabel("Hosted clip").selectOption(clip);
    await page.getByLabel("Video name").fill("Garden walk");
    await page.getByLabel("Transcript", { exact: true }).fill("Blue flowers.");
    await button("Save draft");
    await expect
      .poll(
        async () =>
          (await get(base + "pages/" + entry.id)).document.blocks.at(-1).clip,
      )
      .toBe(clip);
    await button("Browse drafts");
    await page.getByLabel("Find pages and posts").fill("For members");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /For members/ })
      .click();
    await expect(page.locator(".designer header strong")).toHaveText(
      "For members",
    );
    expect((await p.get("/s/" + source.id + "/team/design")).status()).toBe(
      404,
    );
  });

  await test.step("Reject releases without the protected form configuration", async () => {
    const formSite =
      "sites/" +
      (
        await (
          await post("sites", { ...site, name: "Forms", workspace })
        ).json()
      ).id +
      "/";
    const formPage =
      formSite + "pages/" + (await get(formSite + "pages"))[0].id;
    const original = await get(formPage);
    const contact = element("form");
    contact.form!.turnstile = true;
    const save = () =>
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
    const writes = await Promise.all([save(), save()]);
    expect(writes.map((r) => r.status()).sort()).toEqual([200, 409]);
    const gated = await get(formSite + "report");
    expect(gated.challengeBlocked).toBe(true);
    expect(
      (
        await post(formSite + "publish", {
          versions: gated.versions,
          etag: null,
        })
      ).status(),
    ).toBe(409);
  });
  await test.step("Keep upload limits atomic", async () => {
    const sized = (size: number, fill: number) => {
      const pad = Buffer.alloc(size - sample.length, fill);
      pad.writeUInt32BE(pad.length);
      pad.write("free", 4);
      return post(base + "files", {
        ...clipUpload,
        data: Buffer.concat([Buffer.from(sample), pad]).toString("base64"),
      });
    };
    expect((await sized(1000001, 0)).status()).toBe(400);
    const results = await Promise.all([sized(1000000, 1), sized(1000000, 2)]);
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
  });
  await test.step("Keep collection edits atomic across MCP retries and grant changes", async () => {
    const a = source.id;
    const b = (
      await (
        await post("sites", { ...site, name: "MCP catalog", workspace })
      ).json()
    ).id;
    const formSite = "sites/" + b + "/";
    const endpoint = baseURL + "/mcp";
    const keypair = await importJWK(
      JSON.parse(process.env.QA_PRIVATE!),
      "ES256",
    );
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
    const untrusted = (result: {
      content: { text: string }[];
      isError?: boolean;
    }) => {
      expect(result.isError, result.content[0].text).toBeFalsy();
      return JSON.parse(result.content[0].text).untrusted_content;
    };

    const reader = await jwt("flow:read");
    const call = async (token: string, name: string, args: object) => {
      const response = await rpc(token, name, args);
      expect(response.status(), name).toBe(200);
      return (await response.json()).result;
    };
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
    expect((await call(cms, "list_collections", { site: a })).isError).toBe(
      true,
    );
    const createArgs = { ...schemaArgs, request: crypto.randomUUID() };
    untrusted(await call(cms, "create_collection", createArgs));
    expect(
      untrusted(await call(cms, "list_collections", { site: b })),
    ).toHaveLength(0);
    const createSchema = () =>
      call(cms, "create_collection", { ...createArgs, dryRun: false });
    const createdSchemas = await Promise.all([createSchema(), createSchema()]);
    for (const response of createdSchemas)
      expect(untrusted(response)).toEqual({
        collection: schemaArgs.collection,
      });
    const targetCollection = { site: b, collection: schemaArgs.collection };
    const rename = {
      ...targetCollection,
      name: "Products",
      previous: "Stock",
      dryRun: false,
    };
    const renameArgs = { ...rename, request: crypto.randomUUID() };
    const renamed = untrusted(await call(cms, "update_collection", renameArgs));
    expect(untrusted(await call(cms, "update_collection", renameArgs))).toEqual(
      renamed,
    );
    expect(
      (
        await call(cms, "update_collection", {
          ...renameArgs,
          previous: "Products",
          name: "Unsafe",
        })
      ).isError,
    ).toBe(true);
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
      items: records.map(
        ({ id, version }: { id: string; version: number }) => ({
          id,
          version,
        }),
      ),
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
    expect(untrusted(bulkWrites.find((r) => !r.isError)!)).toEqual({
      saved: 3,
    });
    // Receipts preserve the original response after later revisions. A dry
    // run or failed compare-and-swap must never reserve a request UUID.
    const retryBatch = {
      ...patchRecords,
      request: crypto.randomUUID(),
      value: 11,
      items: patchRecords.items.map((row: { id: string; version: number }) => ({
        ...row,
        version: row.version + 1,
      })),
    };
    const committedBatch = { ...retryBatch, dryRun: false };
    expect(
      (
        await call(cms, batchTool, {
          ...committedBatch,
          items: patchRecords.items,
        })
      ).isError,
    ).toBe(true);
    expect(
      untrusted(await call(cms, batchTool, retryBatch)).changes,
    ).toHaveLength(3);
    const repeatBatch = () => call(cms, batchTool, committedBatch);
    for (const response of await Promise.all([repeatBatch(), repeatBatch()]))
      expect(untrusted(response)).toEqual({ saved: 3 });
    const recordEdit = {
      ...targetCollection,
      request: crypto.randomUUID(),
      item: one.ids[0],
      version: 4,
      data: [13],
      dryRun: false,
    };
    const editTool = "update_collection_item";
    const repeatRow = () => call(cms, editTool, recordEdit);
    for (const response of await Promise.all([repeatRow(), repeatRow()]))
      expect(untrusted(response)).toEqual({
        item: recordEdit.item,
        version: 5,
      });
    expect(untrusted(await repeatBatch())).toEqual({ saved: 3 });
    expect(
      (await call(cms, editTool, { ...recordEdit, version: 5, data: [15] }))
        .isError,
    ).toBe(true);
    expect((await call(reader, editTool, recordEdit)).isError).toBe(true);
    const latestRecords = untrusted(
      await call(cms, "list_collection_items", targetCollection),
    );
    expect(latestRecords[2]).toMatchObject({ version: 5, data: [13] });
    expect(latestRecords[1]).toMatchObject({ version: 3, data: [11] });
    await removeGrant(collectionGrant);
    expect((await rpc(cms, editTool, recordEdit)).status()).toBe(403);
    const replacementGrant = await newGrant("collections");
    expect((await repeatRow()).isError).toBe(true);
    await removeGrant(replacementGrant);
    expect((await rpc(cms, "list_collections", { site: b })).status()).toBe(
      403,
    );
  });
});

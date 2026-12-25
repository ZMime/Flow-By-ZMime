import { flowClient } from "../../packages/sdk";
import { simplePNG } from "../png";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { element } from "../../packages/engine";
import { importJWK, SignJWT } from "jose";
import { test, expect } from "@playwright/test";
test("only one deployment owner can claim, losing transaction leaves no user", async ({
  request,
  browser,
  page,
  baseURL,
}) => {
  const fullPng = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    return canvas.toDataURL().split(",")[1];
  });
  const headers = { Origin: baseURL! };
  const claims = ["alpha", "beta"].map((n) => ({
    name: n,
    email: n + "@example.org",
    password: "unique-example-" + n,
    key: process.env.QA_KEY,
    workspace: n,
    site: {
      name: n,
      kind: "Business",
      locale: "en",
      template: "Blank",
      timezone: "UTC",
    },
  }));
  for (const bad of [{ kind: "Unknown" }, { template: "Unknown" }]) {
    const invalid = await request.post("/api/v1/setup", {
      headers,
      data: { ...claims[0], site: { ...claims[0].site, ...bad } },
    });
    expect(invalid.status()).toBe(400);
  }
  expect((await (await request.get("/api/v1/state")).json()).installed).toBe(
    false,
  );
  const results = await Promise.all(
    claims.map((data) => request.post("/api/v1/setup", { data, headers })),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
  const { sites } = await (await request.get("/api/v1/state")).json();
  expect(sites).toHaveLength(1);
  expect(
    (await (await request.get("/api/v1/updates/status")).json()).configured,
  ).toBe(false);
  expect(await (await request.get("/api/v1/authenticator")).json()).toEqual({
    configured: false,
    enabled: false,
  });
  const analytics = "/api/v1/sites/" + sites[0].id + "/analytics";
  expect(await (await request.get(analytics)).json()).toEqual({
    available: false,
  });
  expect(
    (
      await request.post(analytics, {
        headers,
        data: { version: 0, enabled: true },
      })
    ).status(),
  ).toBe(409);
  const { email, password } =
    claims[results.findIndex((r) => r.status() === 409)];
  expect(
    (
      await request.post("/api/v1/login", {
        data: { email, password },
        headers,
      })
    ).status(),
  ).toBe(401);

  await test.step("Register, verify and revoke a discoverable passkey", async () => {
    const owner = claims[results.findIndex((r) => r.status() === 201)];
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    expect((await page.request.get("/api/v1/passkeys")).status()).toBe(401);
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto("/");
    await expect(page).toHaveTitle("Orchid Studio");
    await expect(page.locator(".logo.agency")).toContainText("Orchid Studio");
    expect(
      (await (await request.get("/api/v1/infrastructure")).json())
        .databaseBudget.warning,
    ).toBe(true);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const open = async () => {
      await page.locator("button.account").click();
      await page.getByText(/^Passkeys \(/).click();
      await page.getByLabel("Confirm account password").fill(owner.password);
    };
    await open();
    await page.getByLabel("Device label").fill("Local key");
    const confirmed = page.waitForResponse(
      (r) => r.url().endsWith("/passkeys/confirm"),
      { timeout: 9000 },
    );
    await button("Add passkey");
    const registration = await confirmed;
    expect(registration.status(), await registration.text()).toBe(201);
    const replay = (url: string, data: unknown) =>
      page.request.post("/api/v1/passkeys/" + url, { headers, data });
    expect(
      (await replay("confirm", registration.request().postDataJSON())).status(),
    ).toBe(401);
    await expect(page.getByText("Remove Local key")).toBeVisible();
    await page.keyboard.press("Escape");
    await button("Sign out");
    const logged = page.waitForResponse(
      (r) => r.url().endsWith("/passkeys/login"),
      { timeout: 9000 },
    );
    await button("Sign in with a passkey");
    const result = await logged;
    expect(result.status(), await result.text()).toBe(200);
    expect(
      (await replay("login", result.request().postDataJSON())).status(),
    ).toBe(401);
    await open();
    const [savedKey] = await (
      await page.request.get("/api/v1/passkeys")
    ).json();
    expect(
      (
        await replay("remove", {
          id: savedKey.id,
          password: "wrong-password-value",
        })
      ).status(),
    ).toBe(401);
    const remove = () =>
      replay("remove", { id: savedKey.id, password: owner.password });
    expect(
      (await Promise.all([remove(), remove()])).map((r) => r.status()).sort(),
    ).toEqual([200, 404]);
    expect(await (await page.request.get("/api/v1/passkeys")).json()).toEqual(
      [],
    );
    await page.getByLabel("Device label").fill("Recovery test");
    await button("Add passkey");
    await expect(page.getByText("Remove Recovery test")).toBeVisible();
    const { code } = await (
      await page.request.post("/api/v1/security", {
        headers,
        data: { action: "recovery", password: owner.password },
      })
    ).json();
    const credentials = {
      email: owner.email,
      password: owner.password + "-restored",
    };
    expect(
      (
        await page.request.post("/api/v1/recover", {
          headers,
          data: { ...credentials, code },
        })
      ).status(),
    ).toBe(200);
    await page.close();
    expect(
      (
        await request.post("/api/v1/login", { headers, data: credentials })
      ).status(),
    ).toBe(200);
    expect(await (await request.get("/api/v1/passkeys")).json()).toEqual([]);
  });
  await test.step("Editorial workflows in an isolated installation", async () => {
    const path = "/api/v1/",
      p = request,
      b = sites[0].id,
      a = crypto.randomUUID(),
      formSite = "sites/" + b + "/",
      addr = baseURL + "/s/" + b + "/";
    const get = async (url: string) => (await p.get(path + url)).json();
    const post = (url: string, data: unknown) =>
      p.post(path + url, { data, headers });
    const pub = formSite;
    const guest = await browser.newContext({ baseURL });
    const g = (url: string, data: unknown) =>
      guest.request.post(path + url, { data, headers });
    const { code } = await (
      await post(pub + "invite", { role: "viewer" })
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
    expect(
      (
        await g(pub + "files", { name: "x", format: "txt", data: "YQ==" })
      ).status(),
    ).toBe(404);
    const draftKey = { label: "Private draft test", scope: "drafts", days: 1 };
    expect((await g(pub + "keys", draftKey)).status()).toBe(404);
    expect(
      (await post(pub + "keys", { ...draftKey, scope: "admin" })).status(),
    ).toBe(400);

    expect(
      (await g(pub + "keys", { ...draftKey, scope: "analytics" })).status(),
    ).toBe(404);
    expect((await guest.request.get(path + pub + "libraries")).status()).toBe(
      404,
    );
    expect(
      (
        await g(pub + "libraries", {
          version: 1,
          title: "No access",
          revision: 1,
        })
      ).status(),
    ).toBe(404);
    await guest.close();

    const layoutPath = pub + "layouts";
    const layoutInput = {
      title: "Shared cover",
      format: "flow-layout",
      schema: 1,
      revision: 1,
      blocks: [element("h1", "Shared heading")],
    };
    expect(
      (await post(layoutPath, { ...layoutInput, revision: 2 })).status(),
    ).toBe(409);
    const saveLayout = () => post(layoutPath, layoutInput);
    expect(
      (await Promise.all([saveLayout(), saveLayout()]))
        .map((r) => r.status())
        .sort(),
    ).toEqual([201, 409]);
    const [savedLayout] = await get(layoutPath);
    expect(
      (
        await post(layoutPath, {
          ...layoutInput,
          revision: 2,
          blocks: [element("h1", "Changed heading")],
        })
      ).status(),
    ).toBe(201);
    expect(await get(layoutPath + "/" + savedLayout.id)).toEqual(layoutInput);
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
    const proposed = {
      site: b,
      slug: "orchard",
      request: crypto.randomUUID(),
      title: "Visit the orchard",
      body: "Open in April",
      description: "Seasonal hours",
    };
    const call = async (token: string, name: string, args: object) => {
      const response = await rpc(token, name, args);
      expect(response.status(), name).toBe(200);
      return (await response.json()).result;
    };
    const authorGrant = await newGrant("author"),
      author = await jwt("flow:read flow:author"),
      reader = await jwt("flow:read");
    const postDraft = untrusted(
      await call(author, "create_post", { ...proposed, dryRun: false }),
    );
    const created = (await get(formSite + "pages")).find(
      (item: { slug: string }) => !item.slug,
    );
    await removeGrant(authorGrant);
    const editGrant = await newGrant("editorial");
    const editor = await jwt("flow:read flow:editorial");
    const book = { site: b, page: postDraft.id, version: 1 };
    const write = { dryRun: false, confirm: true };
    const renamePost = { ...book, title: "Orchard updates" };
    expect((await call(reader, "update_post", renamePost)).isError).toBe(true);
    expect(
      (await call(editor, "update_post", { ...renamePost, site: a })).isError,
    ).toBe(true);
    expect(
      (await call(editor, "update_post", { ...renamePost, dryRun: false }))
        .isError,
    ).toBe(true);
    expect(untrusted(await call(editor, "update_post", renamePost)).saved).toBe(
      false,
    );
    const editPost = () =>
      call(editor, "update_post", { ...renamePost, ...write });
    expect(
      (await Promise.all([editPost(), editPost()])).filter((x) => x.isError),
    ).toHaveLength(1);
    for (const [tool, v] of [
      ["manage_categories", 2],
      ["manage_tags", 3],
    ] as const) {
      expect(
        untrusted(
          await call(editor, tool, {
            ...book,
            ...write,
            version: v,
            values: ["An orchard"],
          }),
        ).version,
      ).toBe(v + 1);
    }
    const pageCopy = crypto.randomUUID();
    const copyDraft = {
      site: b,
      page: created.id,
      version: 1,
      copy: pageCopy,
      title: "New page",
      slug: "opening-hours",
      ...write,
    };
    const keyedCopy = { ...copyDraft, request: crypto.randomUUID() };
    const copy = async () =>
      untrusted(await call(editor, "duplicate_page", keyedCopy));
    expect((await call(reader, "duplicate_page", keyedCopy)).isError).toBe(
      true,
    );
    const [originalCopy, retriedCopy] = await Promise.all([copy(), copy()]);
    expect(originalCopy.page).toBe(pageCopy);
    expect(retriedCopy).toEqual(originalCopy);
    expect(
      (
        await call(editor, "duplicate_page", {
          ...keyedCopy,
          copy: crypto.randomUUID(),
          slug: "other-copy",
        })
      ).isError,
    ).toBe(true);
    const modify = async (name: string, version: number, args: object = {}) =>
      untrusted(
        await call(editor, name, {
          site: b,
          page: pageCopy,
          version,
          ...args,
          ...write,
        }),
      );
    await modify("update_page", 1, { title: "Hours" });
    expect(await copy()).toEqual(originalCopy);
    expect((await get(formSite + "pages/" + pageCopy)).title).toBe("Hours");
    const insertion = {
      tag: "h2",
      text: "Hours",
      request: crypto.randomUUID(),
    };
    const [oneBlock, otherBlock] = await Promise.all([
      modify("create_element", 2, insertion),
      modify("create_element", 2, insertion),
    ]);
    expect(oneBlock).toEqual(otherBlock);
    const blockId = oneBlock.element;
    expect(blockId).toBeTruthy();
    const secondId = (
      await modify("duplicate_element", 3, { element: blockId })
    ).copy;
    await modify("move_element", 4, { element: secondId, before: blockId });
    await modify("remove_element", 5, { element: blockId });
    const archiveRequest = { request: crypto.randomUUID() };
    expect(
      (
        await call(editor, "archive_page", {
          site: b,
          page: pageCopy,
          version: 6,
          ...archiveRequest,
          dryRun: false,
        })
      ).isError,
    ).toBe(true);
    await modify("archive_page", 6, archiveRequest);
    const readCopy = () => get(formSite + "pages/" + pageCopy);
    expect((await readCopy()).archived).toBe(1);
    await modify("restore_page_version", 7, {
      revision: 1,
      request: crypto.randomUUID(),
    });
    expect((await modify("archive_page", 6, archiveRequest)).version).toBe(7);
    expect((await readCopy()).title).toBe("New page");
    expect((await readCopy()).archived).toBe(0);
    const commits = await get(formSite + "history?category=saved");
    const actionsForPage = commits.filter((item: { action: string }) =>
      item.action.includes(pageCopy),
    );
    expect(
      actionsForPage.map(
        (item: { action: string }) => item.action.split(".")[2],
      ),
    ).toEqual([
      "restore_page_version",
      "archive_page",
      "create_element",
      "duplicate_page",
    ]);
    const newest = await get(formSite + "history?category=saved&limit=1");
    expect(newest).toEqual([commits[0]]);
    expect(
      await get(
        formSite + "history?category=saved&limit=1&before=" + newest[0].id,
      ),
    ).toEqual([commits[1]]);
    expect(
      (await p.get(path + formSite + "history?category=unknown")).status(),
    ).toBe(400);
    expect((await p.get(addr + "opening-hours")).status()).toBe(404);
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const upload = { site: b, name: "sample.png", base64: png };
    expect((await call(reader, "upload_asset", upload)).isError).toBe(true);
    const asset = untrusted(await call(editor, "upload_asset", upload)).id;
    expect(
      untrusted(await call(reader, "list_assets", { site: b })).total,
    ).toBe(0);
    const send = () => call(editor, "upload_asset", { ...upload, ...write });
    for (const r of await Promise.all([send(), send()]))
      expect(untrusted(r).id).toBe(asset);
    expect(
      untrusted(await call(reader, "find_unused_assets", { site: b })).total,
    ).toBe(1);
    const meta = {
      site: b,
      asset,
      version: 0,
      folder: "Plants",
      alt: "Orchard",
      ...write,
    };
    expect((await call(reader, "update_asset_metadata", meta)).isError).toBe(
      true,
    );
    const change = () => call(editor, "update_asset_metadata", meta);
    expect(
      (await Promise.all([change(), change()])).filter((x) => x.isError),
    ).toHaveLength(1);
    const move = { folder: "Garden", items: [{ id: asset, version: 1 }] };
    expect(
      (
        await post(pub + "media/move", {
          folder: "Wrong",
          items: [...move.items, { id: "0".repeat(64), version: 0 }],
        })
      ).status(),
    ).toBe(409);
    const moveFiles = () => post(pub + "media/move", move);
    expect(
      (await Promise.all([moveFiles(), moveFiles()]))
        .map((r) => r.status())
        .sort(),
    ).toEqual([200, 409]);
    expect((await get(pub + "media"))[0]).toMatchObject({
      version: 2,
      alt: "Orchard",
      folder: "Garden",
    });
    const source = untrusted(
      await call(editor, "upload_asset", {
        site: b,
        name: "plain.png",
        base64: simplePNG().toString("base64"),
        ...write,
      }),
    ).id;
    const optimize = { site: b, asset: source };
    expect((await call(reader, "optimize_asset", optimize)).isError).toBe(true);
    expect(
      (await call(editor, "optimize_asset", { ...optimize, site: a })).isError,
    ).toBe(true);
    const variant = untrusted(await call(editor, "optimize_asset", optimize));
    expect(variant.after).toBeLessThan(variant.before);
    const imageURL = path + pub + "media/" + variant.id;
    expect((await p.get(imageURL)).status()).toBe(404);
    const compress = () =>
      call(editor, "optimize_asset", { ...optimize, ...write });
    for (const r of await Promise.all([compress(), compress()]))
      expect(untrusted(r).id).toBe(variant.id);
    expect((await p.get(imageURL)).status()).toBe(200);
    expect(await (await p.get(path + pub + "media/" + source)).body()).toEqual(
      simplePNG(),
    );
    await modify("update_page", 8, { title: "Hours", slug: "hours" });
    const target = { site: b, page: pageCopy };
    expect(
      untrusted(await call(reader, "suggest_redirects", target)).suggestions,
    ).toContainEqual({ slug: "opening-hours" });
    const route = {
      ...target,
      version: 9,
      from: "opening-hours",
      status: 301,
      ...write,
    };
    expect((await call(reader, "create_redirect", route)).isError).toBe(true);
    const addRoute = () => call(editor, "create_redirect", route);
    expect(
      (await Promise.all([addRoute(), addRoute()])).filter((x) => x.isError),
    ).toHaveLength(1);
    expect(
      untrusted(
        await call(reader, "validate_structured_data", {
          site: b,
          page: postDraft.id,
        }),
      ).valid,
    ).toBe(true);
    const preview = untrusted(await call(reader, "create_preview", target));
    expect(preview.html).toContain("Hours");
    expect(
      (
        await call(reader, "create_preview", {
          ...target,
          offset: 1,
          digest: "0".repeat(64),
        })
      ).isError,
    ).toBe(true);
    expect(
      (await call(reader, "create_preview", { ...target, site: a })).isError,
    ).toBe(true);
    const heading = (await readCopy()).document.blocks[0];
    const patch = {
      ...target,
      ...write,
      version: 10,
      changes: [
        { element: heading.id, previous: heading.text, text: "Weekday hours" },
      ],
    };
    expect((await call(reader, "apply_document_patch", patch)).isError).toBe(
      true,
    );
    expect(
      (
        await call(editor, "apply_document_patch", {
          ...patch,
          changes: [...patch.changes, ...patch.changes],
        })
      ).isError,
    ).toBe(true);
    const submitPatch = () => call(editor, "apply_document_patch", patch);
    expect(
      (await Promise.all([submitPatch(), submitPatch()])).filter(
        (x) => x.isError,
      ),
    ).toHaveLength(1);
    expect(
      untrusted(await call(reader, "create_preview", target)).html,
    ).toContain("Weekday hours");
    expect((await p.get(addr + "hours")).status()).toBe(404);
    await removeGrant(editGrant);
    const reviewPath = pub + "report?page=" + pageCopy;
    expect((await p.get(path + reviewPath)).status()).toBe(409);
    const full = await get(pub + "report");
    expect(
      (
        await post(pub + "publish", { etag: null, versions: full.versions })
      ).status(),
    ).toBe(201);
    const liveState = await get(pub + "releases");
    const firstReport = await get(reviewPath);
    expect(firstReport.count).toBe(3);
    const editText = async (id: string, text: string) => {
      const { document, version, title, kind, slug } = await get(
        pub + "pages/" + id,
      );
      document.blocks[0].text = text;
      expect(
        (
          await post(pub + "pages/" + id, {
            document,
            version,
            title,
            kind,
            slug,
            archived: false,
          })
        ).status(),
      ).toBe(200);
    };
    await editText(created.id, "Unrelated private edit");
    await editText(pageCopy, "Updated public hours");
    const publishOne = (versions: string[]) =>
      post(pub + "publish", { page: pageCopy, versions, etag: liveState.etag });
    expect((await publishOne(firstReport.versions)).status()).toBe(409);
    const current = await get(reviewPath);
    const race = await Promise.all([
      publishOne(current.versions),
      publishOne(current.versions),
    ]);
    expect(race.map((x) => x.status()).sort()).toEqual([201, 409]);
    expect(await (await p.get(addr + "hours")).text()).toContain(
      "Updated public hours",
    );
    expect(await (await p.get(addr)).text()).not.toContain(
      "Unrelated private edit",
    );
    expect(
      (await get(pub + "pages/" + created.id)).document.blocks[0].text,
    ).toBe("Unrelated private edit");
    expect((await publishOne(current.versions)).status()).toBe(409);
    const grant = await newGrant("publication");
    const publisher = await jwt("flow:read flow:publication");
    const proposal = {
      site: b,
      request: crypto.randomUUID(),
      page: created.id,
    };
    expect((await call(reader, "publish_page", proposal)).isError).toBe(true);
    expect(
      untrusted(await call(publisher, "publish_page", proposal)).state,
    ).toBe("preview");
    const ask = () =>
      call(publisher, "publish_page", { ...proposal, ...write });
    const [one, two] = await Promise.all([ask(), ask()]);
    const pending = untrusted(one);
    expect(pending).toEqual(untrusted(two));
    expect(await get(pub + "approvals")).toHaveLength(1);
    expect(await (await p.get(addr)).text()).not.toContain(
      "Unrelated private edit",
    );
    const decide = (id: string, decision = "approve") =>
      post(pub + "approvals", { id, decision });
    const approve = () => decide(pending.id);
    expect(
      (await Promise.all([approve(), approve()])).map((r) => r.status()).sort(),
    ).toEqual([201, 409]);
    expect(await (await p.get(addr)).text()).toContain(
      "Unrelated private edit",
    );
    const submitProposal = async (tool: string, options: object = {}) =>
      untrusted(
        await call(publisher, tool, {
          ...write,
          site: b,
          request: crypto.randomUUID(),
          ...options,
        }),
      );
    const comparison = {
      site: b,
      from: liveState.active,
      to: (await get(pub + "releases")).active,
    };
    expect(
      untrusted(await call(publisher, "compare_releases", comparison)).changes
        .length,
    ).toBeGreaterThan(0);
    expect(
      (await call(publisher, "compare_releases", { ...comparison, site: a }))
        .isError,
    ).toBe(true);
    const rollback = await submitProposal("rollback_release", {
      release: liveState.active,
    });
    expect((await decide(rollback.id)).status()).toBe(200);
    expect(await (await p.get(addr)).text()).not.toContain(
      "Unrelated private edit",
    );
    const siteRequest = await submitProposal("publish_site");
    await editText(created.id, "Newer draft");
    expect((await decide(siteRequest.id)).status()).toBe(409);
    const scheduling = await submitProposal("schedule_post", {
      page: postDraft.id,
      due: Date.now() + 3600000,
    });
    expect((await decide(scheduling.id, "reject")).status()).toBe(200);
    expect((await decide(scheduling.id)).status()).toBe(409);
    const revoked = await submitProposal("publish_site");
    await removeGrant(grant);
    expect((await decide(revoked.id)).status()).toBe(409);
    const fullImage = (
      await (
        await post(pub + "media", { name: "full.png", base64: fullPng })
      ).json()
    ).id;
    const draft = await readCopy();
    const filePath = pub + "files";
    const fontData = readFileSync(
      "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
    );
    const uploadFile = (format: string, bytes: Buffer) =>
      post(filePath, {
        name: "Sample." + format,
        format,
        data: bytes.toString("base64"),
      });
    expect((await uploadFile("pdf", Buffer.from("bad"))).status()).toBe(400);
    expect((await uploadFile("woff2", Buffer.from("bad"))).status()).toBe(400);
    const font = (await (await uploadFile("woff2", fontData)).json()).id;
    expect(font).toMatch(/woff2$/);
    const addDoc = () => uploadFile("txt", Buffer.from("Opening times"));
    const uploads = await Promise.all([addDoc(), addDoc()]);
    expect(uploads.map((r) => r.status()).sort()).toEqual([200, 201]);
    const download = (await uploads[0].json()).id;
    const rename = () =>
      post(filePath + "/" + download, { version: 1, name: "Hours" });
    expect(
      (await Promise.all([rename(), rename()])).map((r) => r.status()).sort(),
    ).toEqual([200, 409]);
    expect((await p.get(addr + "_files/" + download)).status()).toBe(404);
    expect(await (await p.get(path + filePath + "/" + download)).text()).toBe(
      "Opening times",
    );
    const picture = element("img", "View");
    const changePicture = (smallImage: string) =>
      post(pub + "pages/" + pageCopy, {
        title: draft.title,
        slug: draft.slug,
        kind: draft.kind,
        archived: false,
        version: draft.version,
        document: {
          ...draft.document,
          blocks: [
            ...draft.document.blocks,
            { ...picture, image: fullImage, smallImage },
            { ...element("a", "Download hours"), fontFile: font, download },
          ],
        },
      });
    expect((await changePicture("0".repeat(64))).status()).toBe(400);
    expect(
      (await Promise.all([changePicture(asset), changePicture(asset)]))
        .map((r) => r.status())
        .sort(),
    ).toEqual([200, 409]);
    const stage = await post(pub + "publish", {
      mode: "stage",
      etag: (await get(pub + "releases")).etag,
      versions: (await get(pub + "report")).versions,
    });
    expect(stage.status()).toBe(201);
    const stagedId = (await stage.json()).id;
    const zip = unzipSync(
      await (
        await p.get(path + pub + "releases/" + stagedId + "/export")
      ).body(),
    );
    expect(strFromU8(zip["hours/index.html"])).toContain(
      'srcset="../_media/' +
        asset +
        ".png 1w, ../_media/" +
        fullImage +
        '.png 64w"',
    );
    expect(zip["_media/" + asset + ".png"]).toBeDefined();
    expect(zip["_media/" + fullImage + ".png"]).toBeDefined();
    const markup = strFromU8(zip["hours/index.html"]);
    expect(markup).toContain('href="../_files/' + download + '"');
    expect(markup).toContain('url("../_files/' + font + '")');
    expect(Buffer.from(zip["_files/" + font]).equals(fontData)).toBe(true);
    expect(strFromU8(zip["_files/" + download])).toBe("Opening times");
    const activation = await post(pub + "activate", {
      etag: (await get(pub + "releases")).etag,
      id: stagedId,
    });
    expect(activation.status()).toBe(200);
    const response = await p.get(addr + "_files/" + download);
    expect(response.headers()["content-disposition"]).toContain("attachment");
    expect(await response.text()).toBe("Opening times");
    expect(
      (await p.get(addr + "_files/" + font)).headers()["content-type"],
    ).toBe("font/woff2");
    const savedFiles = await (await post(pub + "backups", {})).json();
    expect(
      (await get(pub + "backups/" + savedFiles.id)).resources,
    ).toHaveLength(2);
    await test.step("Export only a granted site and verify snapshot bytes", async () => {
      const backup = savedFiles;
      const saved = await get(pub + "backups/" + backup.id);
      const exportGrant = await (
        await post(pub + "connections", {
          subject: "agent",
          client: "test",
          permission: "export",
        })
      ).json();
      const exporter = await jwt("flow:read flow:export");
      const workspaces = JSON.parse(
        (await call(reader, "list_workspaces", {})).content[0].text,
      ).untrusted_content;
      expect(workspaces).toEqual([{ id: expect.any(String), sites: [b] }]);
      expect(workspaces[0].id).toBe(sites[0].workspace);
      expect((await call(reader, "export_site", { site: b })).isError).toBe(
        true,
      );
      expect((await call(exporter, "export_site", { site: a })).isError).toBe(
        true,
      );
      expect(
        (await call(exporter, "export_site", { site: b, offset: 45000 }))
          .isError,
      ).toBe(true);
      let offset: number | null = 0;
      const parts: Buffer[] = [];
      while (offset !== null) {
        const part: {
          backup: string;
          offset: number;
          next: number | null;
          base64: string;
        } = JSON.parse(
          (
            await call(exporter, "export_site", {
              site: b,
              ...(offset ? { offset, backup: backup.id } : {}),
            })
          ).content[0].text,
        ).untrusted_content;
        expect(part.backup).toBe(backup.id);
        expect(part.offset).toBe(offset);
        parts.push(Buffer.from(part.base64, "base64"));
        offset = part.next;
      }
      expect(JSON.parse(Buffer.concat(parts).toString())).toMatchObject(saved);
      expect(
        (await post(pub + "connections/revoke", { id: exportGrant.id })).ok(),
      ).toBe(true);
      expect((await rpc(exporter, "export_site", { site: b })).status()).toBe(
        403,
      );
    });
    await test.step("Verify selected pages and rotate daily copies without deleting manual checkpoints", async () => {
      const schedule = pub + "backup-schedule",
        list = pub + "backups";
      const update = (version: number, enabled = true) =>
        post(schedule, { version, enabled, keep: 1 });
      expect((await get(schedule)).enabled).toBe(0);
      expect(
        (await Promise.all([update(0), update(0)]))
          .map((r) => r.status())
          .sort(),
      ).toEqual([200, 409]);
      const tick = () => p.get("/__scheduled");
      await Promise.all([tick(), tick()]);
      const daily = async () =>
        (await get(list)).filter((r: { kind: string }) => r.kind === "daily");
      await expect.poll(async () => (await daily()).length).toBe(1);
      const first = (await daily())[0].id;
      const preview = await get(list + "/" + first + "/preview");
      expect(preview.pages.length).toBeGreaterThan(1);
      const restore = (slugs: string[]) =>
        post(list + "/" + first + "/restore", {
          name: "Selected pages",
          slugs,
        });
      expect((await restore(["absent"])).status()).toBe(400);
      const copy = await (await restore([""])).json();
      expect(await get("sites/" + copy.id + "/pages")).toHaveLength(1);
      await test.step("Scope REST editors, deduplicate retries and serialize updates", async () => {
        const prefix = "sites/" + copy.id + "/";
        const issue = async (scope: string) =>
          await (
            await post(prefix + "keys", {
              label: "Test client",
              days: 1,
              scope,
            })
          ).json();
        const key = await issue("editor");
        const sdk = flowClient(baseURL!, copy.id, key.secret);
        const readonly = flowClient(
          baseURL!,
          copy.id,
          (await issue("drafts")).secret,
        );
        const other = flowClient(baseURL!, b, key.secret);
        const draft = {
          title: "Editorial",
          slug: "editorial",
          kind: "page" as const,
          document: {
            schema: 1 as const,
            noindex: true,
            description: "Draft",
            blocks: [element("p", "Hello")],
          },
        };
        const change = { draft };
        const request = crypto.randomUUID();
        await expect(readonly.saveDraft(change, request)).rejects.toMatchObject(
          { status: 403 },
        );
        await expect(other.saveDraft(change, request)).rejects.toMatchObject({
          status: 403,
        });
        expect(
          (
            await post("integrations/" + copy.id + "/drafts", { draft })
          ).status(),
        ).toBe(401);
        await expect(sdk.previewDraft(change)).resolves.toEqual({
          saved: false,
          version: 1,
        });
        expect((await sdk.pages()).items).toHaveLength(1);
        const [one, two] = await Promise.all([
          sdk.saveDraft(change, request),
          sdk.saveDraft(change, request),
        ]);
        expect(one).toEqual(two);
        expect(one.version).toBe(1);
        await expect(
          sdk.saveDraft({ draft: { ...draft, title: "Different" } }, request),
        ).rejects.toMatchObject({ status: 409 });
        const edit = {
          target: { id: one.id, version: 1 },
          draft: { ...draft, title: "Edited" },
        };
        const results = await Promise.allSettled([
          sdk.saveDraft(edit, crypto.randomUUID()),
          sdk.saveDraft(edit, crypto.randomUUID()),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        expect(results.find((r) => r.status === "rejected")).toMatchObject({
          reason: { status: 409 },
        });
        expect((await sdk.page(one.id)).version).toBe(2);
        expect(await sdk.saveDraft(change, request)).toEqual(one);
        expect(
          await get(prefix + "pages/" + one.id + "/versions"),
        ).toHaveLength(2);
        expect((await get(prefix + "releases")).active).toBeNull();
        expect(
          (await post(prefix + "keys/" + key.id + "/revoke", {})).ok(),
        ).toBe(true);
        await expect(sdk.saveDraft(change, request)).rejects.toMatchObject({
          status: 403,
        });
      });
      const before = await (await post(list, { kind: "pre-update" })).json();
      expect((await update(1, false)).ok()).toBe(true);
      expect((await update(2)).ok()).toBe(true);
      await tick();
      await expect.poll(async () => (await daily())[0]?.id).not.toBe(first);
      expect(await daily()).toHaveLength(1);
      expect((await p.get(path + list + "/" + first)).status()).toBe(404);
      for (const id of [savedFiles.id, before.id])
        expect((await p.get(path + list + "/" + id)).ok()).toBe(true);
      expect((await update(3, false)).ok()).toBe(true);
    });
    const restoredSite = await (
      await post(pub + "backups/" + savedFiles.id + "/restore", {
        name: "Restored library",
      })
    ).json();
    expect(
      await (
        await p.get(path + "sites/" + restoredSite.id + "/files/" + download)
      ).text(),
    ).toBe("Opening times");
    expect(
      (
        await p.get(path + "sites/" + restoredSite.id + "/files/" + font)
      ).status(),
    ).toBe(200);
    const postReport = await get(pub + "report?page=" + postDraft.id);
    expect(
      (
        await post(pub + "publish", {
          mode: "schedule",
          due: Date.now() + 3600000,
          page: postDraft.id,
          versions: postReport.versions,
          etag: (await get(pub + "releases")).etag,
        })
      ).status(),
    ).toBe(201);
    await test.step("Share an immutable workspace library across sites", async () => {
      const source = "sites/" + restoredSite.id + "/";
      const lib = await get(source + "design");
      const variable = {
        id: crypto.randomUUID(),
        kind: "spacing",
        name: "Page margins",
        value: 32,
      };
      const saved = await (
        await post(source + "design", {
          version: lib.version,
          data: { ...lib.data, variables: [variable] },
        })
      ).json();
      const proposal = {
        title: "House style",
        revision: 1,
        version: saved.version,
      };
      const share = () => post(source + "libraries", proposal);
      const attempts = await Promise.all([share(), share()]);
      expect(attempts.map((r) => r.status()).sort()).toEqual([201, 409]);
      const [first] = await get(pub + "libraries");
      expect((await get(pub + "libraries/" + first.id)).variables).toEqual([
        variable,
      ]);
      expect(
        (
          await post(source + "libraries", { ...proposal, revision: 3 })
        ).status(),
      ).toBe(409);
      expect(
        (
          await post(source + "libraries", { ...proposal, revision: 2 })
        ).status(),
      ).toBe(201);
      expect(
        (await get(pub + "libraries")).map(
          (v: { revision: number }) => v.revision,
        ),
      ).toEqual([2, 1]);
      expect(
        (await p.get(path + "sites/" + a + "/libraries/" + first.id)).status(),
      ).toBe(404);
      expect((await get(pub + "design")).data.variables).toBeUndefined();
    });
    await test.step("Review, accept and revoke site invitations for an existing account", async () => {
      const ctx = await browser.newContext({ baseURL });
      const reader = ctx.request;
      const send = (url: string, data: unknown) =>
        reader.post(path + url, { headers, data });
      expect(
        (
          await send("login", {
            email: "reader@example.org",
            password: "test-example-reader",
          })
        ).ok(),
      ).toBe(true);
      const id = (await (await reader.get(path + "state")).json()).user.id;
      const base = "sites/" + restoredSite.id + "/";
      expect(
        (
          await send(pub + "backup-schedule", {
            version: 4,
            enabled: true,
            keep: 1,
          })
        ).status(),
      ).toBe(404);
      expect(
        (
          await reader.get(path + pub + "backups/" + savedFiles.id + "/preview")
        ).status(),
      ).toBe(404);
      const invite = async () =>
        (await (await post(base + "invite", { role: "viewer" })).json()).code;
      const unused = await invite();
      const refs = await get(base + "invitations");
      expect(refs).toHaveLength(1);
      expect(JSON.stringify(refs)).not.toContain(unused);
      expect((await reader.get(path + base + "invitations")).status()).toBe(
        404,
      );
      const revoke = () =>
        post(base + "invitations/revoke", { id: refs[0].id });
      expect(
        (await Promise.all([revoke(), revoke()])).filter((r) => r.ok()),
      ).toHaveLength(1);
      expect(
        (await send("invitation", { code: unused, accept: true })).status(),
      ).toBe(409);
      const code = await invite();
      const review = await ctx.newPage();
      await review.goto("/#join=" + code);
      await expect(
        review.getByRole("heading", { name: "Restored library" }),
      ).toBeVisible();
      const accept = () => send("invitation", { code, accept: true });
      const claims = await Promise.all([accept(), accept()]);
      expect(claims.map((r) => r.status()).sort()).toEqual([200, 409]);
      expect((await get(base + "members"))[0].id).toBe(id);
      expect(await get(base + "invitations")).toHaveLength(0);
      const role = { previous: "viewer", role: "editor", user: id };
      expect((await send(base + "members/role", role)).status()).toBe(404);
      const change = () => post(base + "members/role", role);
      expect(
        (await Promise.all([change(), change()])).map((r) => r.status()).sort(),
      ).toEqual([200, 409]);
      expect((await get(base + "members"))[0].role).toBe("editor");
      expect((await reader.get(path + base + "invitations")).status()).toBe(
        404,
      );
      expect(
        (await get(base + "history")).map((r: { action: string }) => r.action),
      ).toContain("invitation.accepted.viewer");
      const endpoint = base + "ownership";
      const propose = () => post(endpoint, { action: "offer", user: id });
      expect(
        (await send(endpoint, { action: "offer", user: id })).status(),
      ).toBe(404);
      const proposals = await Promise.all([propose(), propose()]);
      expect(proposals.map((r) => r.status()).sort()).toEqual([201, 409]);
      const first = (await get(endpoint)).offer.id;
      expect(
        (await post(endpoint, { action: "accept", id: first })).status(),
      ).toBe(409);
      expect(
        (await send(endpoint, { action: "cancel", id: first })).status(),
      ).toBe(409);
      expect((await post(endpoint, { action: "cancel", id: first })).ok()).toBe(
        true,
      );
      expect(
        (await send(endpoint, { action: "accept", id: first })).status(),
      ).toBe(409);
      const second = (await (await propose()).json()).id;
      expect(
        (await send(endpoint, { action: "decline", id: second })).ok(),
      ).toBe(true);
      const pendingCode = await invite();
      const final = (await (await propose()).json()).id;
      expect((await (await reader.get(path + endpoint)).json()).offer.id).toBe(
        final,
      );
      const pageKey = (await get(base + "pages"))[0].id;
      const lockUrl = base + "pages/" + pageKey + "/access";
      expect(
        (
          await post(lockUrl, {
            enabled: true,
            password: "example-previous-owner",
            version: 0,
          })
        ).ok(),
      ).toBeTruthy();
      const take = () => send(endpoint, { action: "accept", id: final });
      const attempts = await Promise.all([take(), take()]);
      expect(attempts.map((r) => r.status()).sort()).toEqual([200, 409]);
      const destination = (await attempts.find((r) => r.ok())!.json())
        .workspace;
      const transferred = await (await reader.get(path + "state")).json();
      expect(
        transferred.sites.find(
          (site: { id: string }) => site.id === restoredSite.id,
        ),
      ).toMatchObject({ workspace: destination, role: "owner" });
      expect((await p.get(path + base + "members")).status()).toBe(404);
      expect(
        (
          await post(lockUrl, { enabled: false, confirm: true, version: 2 })
        ).status(),
      ).toBe(404);
      expect((await reader.get(path + base + "report")).status()).toBe(409);
      expect(
        (
          await send(lockUrl, {
            enabled: true,
            password: "example-next-owner",
            version: 2,
          })
        ).status(),
      ).toBe(200);
      expect(
        (
          await post("invitation", { code: pendingCode, accept: true })
        ).status(),
      ).toBe(409);
      expect(await (await reader.get(path + base + "members")).json()).toEqual(
        [],
      );
      expect(
        (await (await reader.get(path + base + "history")).json()).map(
          (row: { action: string }) => row.action,
        ),
      ).toEqual(
        expect.arrayContaining([
          "transfer.accepted." + final,
          "invitation.accepted.viewer",
        ]),
      );
      expect(
        (await (await reader.get(path + base + "design")).json()).data
          .variables[0].name,
      ).toBe("Page margins");
      await ctx.close();
    });
    await test.step("Request and approve private sites only within the granting workspace", async () => {
      const grant = await newGrant("provision"),
        bearer = await jwt("flow:read flow:provision");
      const target = pub + "site-requests";
      const before = (await get("state")).sites.length;
      const settings = { ...claims[0].site, name: "New private site" };
      const preview = { site: b, request: crypto.randomUUID(), settings };
      expect((await call(reader, "create_site", preview)).isError).toBe(true);
      expect(
        (await call(bearer, "create_site", { ...preview, site: a })).isError,
      ).toBe(true);
      expect(untrusted(await call(bearer, "create_site", preview)).state).toBe(
        "preview",
      );
      expect(await get(target)).toHaveLength(0);
      const submit = { ...preview, dryRun: false, confirm: true };
      const ids = await Promise.all(
        [1, 2].map(
          async () => untrusted(await call(bearer, "create_site", submit)).id,
        ),
      );
      expect(ids[0]).toBe(ids[1]);
      expect(
        (
          await call(bearer, "create_site", {
            ...submit,
            settings: { ...settings, name: "Changed" },
          })
        ).isError,
      ).toBe(true);
      expect((await get("state")).sites).toHaveLength(before);
      const approve = (id: string) => post(target, { id, decision: "approve" });
      const competing = await Promise.all(ids.map(approve));
      expect(competing.map((r) => r.status()).sort()).toEqual([201, 409]);
      const created = await competing.find((r) => r.ok())!.json();
      expect(
        (await get("sites/" + created.id + "/releases")).active,
      ).toBeNull();
      const copy = async () =>
        untrusted(
          await call(bearer, "clone_site", {
            site: b,
            name: "Copied private site",
            request: crypto.randomUUID(),
            dryRun: false,
            confirm: true,
          }),
        ).id;
      const denied = await copy();
      expect(
        (await post(target, { id: denied, decision: "reject" })).status(),
      ).toBe(200);
      expect((await approve(denied)).status()).toBe(409);
      const clone = await copy();
      expect((await get(target))[0].tool).toBe("clone_site");
      const accepted = await approve(clone);
      expect(accepted.status()).toBe(201);
      const cloned = await accepted.json();
      expect((await get("sites/" + cloned.id + "/releases")).active).toBeNull();
      expect((await get("sites/" + cloned.id + "/pages")).length).toBe(
        (await get(pub + "pages")).length,
      );
      expect(untrusted(await call(bearer, "list_sites", {}))).toEqual([
        { id: b },
      ]);
      const pageOf = async (offset: number) =>
        JSON.parse(
          (await call(bearer, "list_pages", { site: b, limit: 1, offset }))
            .content[0].text,
        );
      const firstPage = await pageOf(0);
      expect(firstPage.untrusted_content).toHaveLength(1);
      expect(firstPage.pagination.offset).toBe(0);
      const count = (await get(pub + "pages")).filter(
        (p: { archived: boolean }) => !p.archived,
      ).length;
      expect(firstPage.pagination.next).toBe(count > 1 ? 1 : null);
      if (count > 1)
        expect((await pageOf(1)).untrusted_content[0].id).not.toBe(
          firstPage.untrusted_content[0].id,
        );
      expect((await pageOf(count)).pagination.next).toBeNull();
      expect(
        (await call(bearer, "list_pages", { site: b, limit: 0 })).isError,
      ).toBe(true);
      expect(
        (await call(bearer, "list_pages", { site: b, unexpected: true }))
          .isError,
      ).toBe(true);
      expect(
        (await call(bearer, "list_pages", { site: a, offset: 1 })).isError,
      ).toBe(true);
      expect((await get("state")).sites).toHaveLength(before + 2);
      await test.step("Run enabled release rules through site-scoped MCP and block invalid staging", async () => {
        const registry = pub + "extensions";
        const manifest = {
          api: 1,
          id: "policy",
          version: 1,
          name: "Review",
          permissions: ["publish.check", "mcp.review"],
          publish: { rule: "description", mode: "block", minLength: 320 },
          mcp: "review",
        };
        const args = {
          site: b,
          page: postDraft.id,
          id: manifest.id,
          version: 1,
        };
        expect(
          (
            await post(registry, {
              version: 0,
              change: { action: "install", manifest },
            })
          ).ok(),
        ).toBe(true);
        expect(
          untrusted(await call(reader, "list_extension_tools", { site: b })),
        ).toEqual([]);
        const review = () => call(reader, "run_extension_review", args);
        expect((await review()).isError).toBe(true);
        expect(
          (
            await post(registry, {
              version: 1,
              change: { action: "enable", id: manifest.id },
            })
          ).ok(),
        ).toBe(true);
        expect(
          untrusted(await call(reader, "list_extension_tools", { site: b }))[0]
            .id,
        ).toBe("policy");
        expect(untrusted(await review()).checks[0].blocking).toBe(true);
        expect(
          (await call(reader, "run_extension_review", { ...args, site: a }))
            .isError,
        ).toBe(true);
        expect(
          (await call(reader, "run_extension_review", { ...args, version: 2 }))
            .isError,
        ).toBe(true);
        const report = await get(pub + "report");
        expect(report.blocked).toBe(true);
        const releases = await get(pub + "releases");
        const blocked = await post(pub + "publish", {
          mode: "stage",
          etag: releases.etag,
          versions: report.versions,
        });
        expect(blocked.status()).toBe(409);
        expect((await blocked.json()).error).toContain("blocking extension");
        expect((await get(pub + "releases")).releases).toEqual(
          releases.releases,
        );
        expect(
          (
            await post(registry, {
              version: 2,
              change: { action: "disable", id: manifest.id },
            })
          ).ok(),
        ).toBe(true);
        expect((await review()).isError).toBe(true);
      });
      const pending = await copy();
      await removeGrant(grant);
      expect((await approve(pending)).status()).toBe(409);
    });
    await test.step("Authorize one site through Flow and rotate and revoke credentials", async () => {
      const discovery = await (
        await p.get("/.well-known/oauth-authorization-server")
      ).json();
      expect(discovery.issuer).toBe(baseURL);
      expect(discovery.code_challenge_methods_supported).toEqual(["S256"]);
      const metadata = await (
        await p.get("/.well-known/oauth-protected-resource/mcp")
      ).json();
      expect(metadata.authorization_servers).toContain(baseURL);
      const redirect_uri = "http://127.0.0.1:4831/callback";
      const code_verifier = "v".repeat(60);
      const client_id = "fixture",
        resource = baseURL + "/mcp";
      const params = {
        client_id,
        redirect_uri,
        resource,
        state: "test-state",
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(code_verifier)
          .digest("base64url"),
        scope: "flow:read flow:analytics",
        response_type: "code",
      };
      const raw = new URLSearchParams(params).toString(),
        endpoint = "/oauth/authorize?";
      for (const bad of [
        { client_id: "unknown" },
        { redirect_uri: redirect_uri + "/other" },
        { resource: baseURL + "/else" },
        { code_challenge_method: "plain" },
        { scope: "flow:read flow:edit" },
      ]) {
        const response = await p.get(
          endpoint + new URLSearchParams({ ...params, ...bad }),
          { maxRedirects: 0 },
        );
        expect([400, 403]).toContain(response.status());
        expect(response.headers().location).toBeUndefined();
      }
      expect(
        (
          await p.get(endpoint + raw + "&state=duplicate", { maxRedirects: 0 })
        ).status(),
      ).toBe(400);
      const consent = (site: string, request = raw) =>
        post("oauth/consent", { request, decision: "allow", site });
      expect((await consent(a)).status()).toBe(404);
      const policy = await get("installation/settings");
      expect(
        (
          await post("installation/settings", { ...policy, connections: false })
        ).status(),
      ).toBe(200);
      expect((await consent(b)).status()).toBe(409);
      expect(
        (
          await post("installation/settings", {
            ...policy,
            version: policy.version + 1,
          })
        ).status(),
      ).toBe(200);
      const denied = await (
        await post("oauth/consent", { request: raw, decision: "deny" })
      ).json();
      expect(new URL(denied.url).searchParams.get("error")).toBe(
        "access_denied",
      );
      const ctx = await browser.newContext({ baseURL });
      const consentPage = await ctx.newPage();
      expect(
        (
          await ctx.request.post(path + "oauth/consent", {
            headers,
            data: { request: raw, decision: "allow", site: b },
          })
        ).status(),
      ).toBe(401);
      await ctx.addCookies((await p.storageState()).cookies);
      await consentPage.route(redirect_uri + "**", (route) =>
        route.fulfill({ body: "connected", contentType: "text/plain" }),
      );
      await consentPage.goto(endpoint + raw);
      await expect(consentPage.getByText("Local assistant")).toBeVisible();
      const allow = consentPage.getByRole("button", { name: "Allow access" });
      await expect(allow).toBeDisabled();
      await consentPage
        .getByRole("combobox", { name: "Website", exact: true })
        .selectOption(b);
      await allow.click();
      await consentPage.waitForURL(redirect_uri + "**");
      const callback = new URL(consentPage.url());
      expect(callback.searchParams.get("state")).toBe(params.state);
      expect(callback.searchParams.get("iss")).toBe(baseURL);
      const code = callback.searchParams.get("code")!;
      await ctx.close();
      expect((await consent(b)).status()).toBe(409);
      const exchange = (form: Record<string, string>) =>
        p.post("/oauth/token", { form: { client_id, resource, ...form } });
      const original = {
        grant_type: "authorization_code",
        code_verifier,
        code,
        redirect_uri,
      };
      expect(
        (
          await exchange({ ...original, code_verifier: "x".repeat(60) })
        ).status(),
      ).toBe(400);
      expect(
        (
          await exchange({
            ...original,
            redirect_uri: "https://invalid.example.org",
          })
        ).status(),
      ).toBe(400);
      const tokens = await (await exchange(original)).json();
      expect(tokens.expires_in).toBe(900);
      expect(
        untrusted(await call(tokens.access_token, "list_sites", {})),
      ).toEqual([{ id: b }]);
      expect(
        (await call(tokens.access_token, "get_site_usage", { site: a }))
          .isError,
      ).toBe(true);
      expect(
        (await call(tokens.access_token, "get_site_usage", { site: b }))
          .isError,
      ).toBeFalsy();
      const grants = (await get(pub + "connections")).list;
      expect(grants).toContainEqual(
        expect.objectContaining({
          client: client_id,
          consentScope: params.scope,
          consentExpires: expect.any(Number),
        }),
      );
      expect(JSON.stringify(grants)).not.toContain(tokens.access_token);
      expect((await get(pub + "catalog")).oauth_authorizations).toBe(1);
      const refresh = {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
      };
      expect(
        (await exchange({ ...refresh, resource: baseURL + "/wrong" })).status(),
      ).toBe(400);
      expect(
        (await exchange({ ...refresh, scope: "flow:read flow:edit" })).status(),
      ).toBe(400);
      const next = await (await exchange(refresh)).json();
      expect(next.refresh_token).not.toBe(tokens.refresh_token);
      const status = async (access: string) =>
        (await rpc(access, "list_sites", {})).status();
      expect(await status(tokens.access_token)).toBe(401);
      expect(await status(next.access_token)).toBe(200);
      expect((await exchange(refresh)).status()).toBe(400);
      expect(await status(next.access_token)).toBe(401);
      const make = async () => ({
        ...original,
        code: new URL(
          (
            await (
              await consent(
                b,
                new URLSearchParams({
                  ...params,
                  state: crypto.randomUUID(),
                }).toString(),
              )
            ).json()
          ).url,
        ).searchParams.get("code")!,
      });
      const race = await make();
      const competing = await Promise.all([exchange(race), exchange(race)]);
      expect(competing.map((r) => r.status()).sort()).toEqual([200, 400]);
      expect(
        await status(
          (await competing.find((r) => r.ok())!.json()).access_token,
        ),
      ).toBe(401);
      const fresh = await (await exchange(await make())).json();
      const revoke = () =>
        p.post("/oauth/revoke", {
          form: { client_id, token: fresh.refresh_token },
        });
      expect((await revoke()).status()).toBe(200);
      expect((await revoke()).status()).toBe(200);
      expect(await status(fresh.access_token)).toBe(401);
      expect((await get(pub + "catalog")).oauth_authorizations).toBe(0);
      const actions = (await get(pub + "history")).map(
        (r: { action: string }) => r.action.split(".").slice(0, 2).join("."),
      );
      expect(actions).toEqual(
        expect.arrayContaining([
          "oauth.issued",
          "oauth.rotated",
          "oauth.closed",
        ]),
      );
      const rotate = await (await exchange(await make())).json();
      const refreshAgain = () =>
        exchange({ ...refresh, refresh_token: rotate.refresh_token });
      const rotated = await Promise.all([refreshAgain(), refreshAgain()]);
      expect(rotated.map((r) => r.status()).sort()).toEqual([200, 400]);
      expect(
        await status((await rotated.find((r) => r.ok())!.json()).access_token),
      ).toBe(401);
      expect(
        (
          await exchange({ ...refresh, refresh_token: fresh.refresh_token })
        ).status(),
      ).toBe(400);
    });
  });
});

import { sign } from "node:crypto";
import {
  test,
  expect,
  type APIRequestContext,
  type APIResponse,
} from "@playwright/test";
test("delegation, private review notes, scoped editing and restoring record history", async ({
  page,
  browser,
  baseURL,
}) => {
  const headers = { Origin: baseURL! };
  const owner = page.request;
  const context = await browser.newContext({ baseURL });
  const member = context.request;
  const password = "orchid-local-test";
  const post = (who: APIRequestContext, path: string, data: unknown) =>
    who.post("/api/v1/" + path, { headers, data });
  const get = (who: APIRequestContext, path: string) =>
    who.get("/api/v1/" + path);
  async function ok(r: Promise<APIResponse>) {
    const res = await r;
    expect(res.ok(), (await res.text()).slice(0, 180)).toBe(true);
    return res.json();
  }
  async function race(run: () => Promise<APIResponse>) {
    const states = (await Promise.all([run(), run()]))
      .map((r) => r.status())
      .sort();
    expect(states).toEqual([200, 409]);
  }
  const site = {
    name: "Rose",
    kind: "Blog",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
  };
  await ok(
    post(owner, "setup", {
      key: process.env.QA_KEY,
      name: "Admin",
      email: "owner@example.org",
      workspace: "Garden",
      site,
      password,
    }),
  );
  const state = await ok(get(owner, "state"));
  const { workspace, id } = state.sites[0],
    base = "sites/" + id + "/";
  const other =
    "sites/" +
    (await ok(post(owner, "sites", { workspace, ...site, name: "Elsewhere" })))
      .id +
    "/";
  const pageId = (await ok(get(owner, base + "pages")))[0].id;
  const draft = base + "pages/" + pageId;
  const original = await ok(get(owner, draft));
  const { code } = await ok(post(owner, base + "invite", { role: "client" }));
  expect((await ok(get(owner, base + "invitations")))[0].role).toBe("client");
  await ok(
    post(member, "join", {
      code,
      email: "client@example.org",
      name: "Guest",
      password,
    }),
  );
  const user = (await ok(get(member, "state"))).user;
  await test.step("Owner pauses new grants without removing access or changing DNS", async () => {
    const policy = "installation/settings";
    const initial = await ok(get(owner, policy));
    expect(initial).toEqual({
      version: 1,
      announcement: "",
      invitations: true,
      connections: true,
    });
    const pause = {
      ...initial,
      invitations: false,
      connections: false,
      announcement: "Maintenance this evening",
    };
    expect((await post(member, policy, pause)).status()).toBe(404);
    await race(() => post(owner, policy, pause));
    expect(await ok(get(owner, policy))).toEqual({ ...pause, version: 2 });
    expect((await ok(get(member, "state"))).account.announcement).toEqual(
      pause.announcement,
    );
    expect(
      (await post(owner, base + "invite", { role: "viewer" })).status(),
    ).toBe(409);
    expect(
      (
        await post(owner, base + "connections", {
          subject: "agent",
          client: "test",
          permission: "read",
        })
      ).status(),
    ).toBe(409);
    await page.goto("/");
    await expect(page.getByText(pause.announcement)).toBeVisible();
    await expect(
      page.getByRole("main", { name: "Website dashboard" }),
    ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Dashboard navigation" }),
    ).toBeVisible();
    await page.keyboard.press("Control+k");
    const lookup = page.getByRole("combobox", { name: "Search all websites" });
    await expect(lookup).toHaveAccessibleDescription(/Enter to open/);
    await lookup.fill("Installation settings");
    await expect(
      page.getByRole("status").filter({ hasText: "1 match." }),
    ).toHaveCount(1);
    await expect(page.getByRole("option", { selected: true })).toHaveCount(1);
    await lookup.press("Enter");
    await page.getByLabel("Dashboard announcement").fill("");
    await page.getByLabel("Allow new invitations").check();
    await page.getByLabel("Allow new MCP connections").check();
    await page
      .getByRole("button", { name: "Save installation settings" })
      .click();
    await expect(page.getByText(pause.announcement)).toHaveCount(0);
    expect(await ok(get(owner, policy))).toEqual({ ...initial, version: 3 });
    const plan = "domains/plans?host=studio.example.org",
      body = { confirm: true };
    expect((await post(member, base + plan, body)).status()).toBe(404);
    await race(() => post(owner, base + plan, body));
    const domains = await ok(get(owner, base + "domains"));
    expect(domains.names).toEqual([]);
    expect(domains.plans).toMatchObject([{ host: "studio.example.org" }]);
    const remove = "domains/plans/remove",
      removePlan = { id: domains.plans[0].id, confirm: true };
    expect((await post(owner, other + remove, removePlan)).status()).toBe(409);
    expect((await post(member, base + remove, removePlan)).status()).toBe(404);
    await race(() => post(owner, base + remove, removePlan));
    await ok(post(owner, base + plan, body));
    expect((await post(owner, base + remove, removePlan)).status()).toBe(409);
  });
  const asRole = async (role: string) => {
    expect(
      (await ok(get(member, "state"))).sites.find(
        (s: { id: string }) => s.id === id,
      ).role,
    ).toBe(role);
    expect((await ok(get(owner, base + "members")))[0].role).toBe(role);
  };
  const change = async (previous: string, role: string) => {
    await race(() =>
      post(owner, base + "members/role", { user: user.id, previous, role }),
    );
    await asRole(role);
  };
  await asRole("client");
  for (const resource of [
    "catalog",
    "members",
    "invitations",
    "connections",
    "jobs",
  ])
    expect((await get(member, base + resource)).status()).toBe(404);
  expect(
    (
      await post(member, base + "members/role", {
        role: "site_admin",
        user: user.id,
        previous: "client",
      })
    ).status(),
  ).toBe(404);
  const visitor = await context.newPage();
  await visitor.goto("/");
  await visitor
    .getByRole("button", { name: "Rose Shared with me · Blog" })
    .click();
  await visitor
    .getByRole("button", { name: "Review notes", exact: true })
    .click();
  await visitor
    .getByLabel("Review note", { exact: true })
    .fill("Change heading");
  await visitor.getByRole("button", { name: "Add note" }).click();
  await expect(
    visitor.getByText("Change heading", { exact: true }),
  ).toBeVisible();
  await ok(
    post(owner, draft + "/notes", {
      version: original.version,
      body: "Internal note",
    }),
  );
  const notes = await ok(get(member, draft + "/notes"));
  expect(notes.notes).toHaveLength(1);
  const resolve = draft + "/notes/" + notes.notes[0].id + "/resolve";
  expect((await post(member, resolve, {})).status()).toBe(404);
  await race(() => post(owner, resolve, {}));
  expect(
    (await get(member, other + "pages/" + pageId + "/notes")).status(),
  ).toBe(404);
  await change("client", "seo");
  expect((await post(member, draft + "/copy", {})).status()).toBe(404);
  const metadata = {
    title: "Flower beds",
    description: "In bloom",
    version: original.version,
    noindex: true,
  };
  expect(
    (
      await post(member, draft + "/metadata", { ...metadata, slug: "secret" })
    ).status(),
  ).toBe(400);
  await race(() => post(member, draft + "/metadata", metadata));
  const seo = await ok(get(owner, draft));
  expect(seo.document.search.title).toBe("Flower beds");
  expect(seo.document.blocks).toEqual(original.document.blocks);
  await change("seo", "content");
  expect((await post(member, draft + "/metadata", metadata)).status()).toBe(
    404,
  );
  expect((await post(member, draft, {})).status()).toBe(404);
  const text = {
    title: "Summer garden",
    version: seo.version,
    changes: [{ id: seo.document.blocks[0].id, text: "Welcome" }],
  };
  await race(() => post(member, draft + "/copy", text));
  const edited = await ok(get(owner, draft));
  expect(edited.document.blocks[0].text).toBe("Welcome");
  expect(edited.document.search.title).toBe("Flower beds");
  const schema = {
    name: "Plants",
    fields: [{ type: "number", label: "Quantity", required: true }],
  };
  const records =
    base +
    "collections/" +
    (await ok(post(member, base + "collections", schema))).id;
  const item = (await ok(post(member, records, { data: [40] }))).id;
  const history = records + "/items/" + item + "/versions";
  await ok(post(member, records, { item, version: 1, data: [50] }));
  expect(
    (await ok(get(member, history))).versions.map(
      (v: { version: number }) => v.version,
    ),
  ).toEqual([2, 1]);
  expect((await get(owner, history.replace(base, other) + "/1")).status()).toBe(
    404,
  );
  expect(
    (
      await post(member, history + "/restore", {
        version: 2,
        from: 1,
        confirm: false,
      })
    ).status(),
  ).toBe(400);
  await race(() =>
    post(member, history + "/restore", { version: 2, from: 1, confirm: true }),
  );
  expect((await ok(get(member, history + "/3"))).data).toEqual([40]);
  await visitor.goto("/");
  await visitor
    .getByRole("button", { name: "Rose Shared with me · Blog" })
    .click();
  await visitor.getByRole("tab", { name: "Collections" }).click();
  await visitor.getByRole("button", { name: /Plants/ }).click();
  await visitor.getByRole("button", { name: "Record history" }).click();
  await visitor.getByRole("button", { name: /Revision 2/ }).click();
  visitor.once("dialog", (d) => d.accept());
  await visitor.getByRole("button", { name: "Restore revision 2" }).click();
  await expect(visitor.getByText("Quantity · 50")).toBeVisible();
  await change("content", "designer");
  expect((await get(member, history)).status()).toBe(404);
  expect((await post(member, history + "/restore", {})).status()).toBe(404);
  expect((await post(member, records, { data: [20] })).status()).toBe(404);
  const library = await ok(get(member, base + "design"));
  library.data.tokens = [
    { id: crypto.randomUUID(), name: "Leaf", color: "#123456" },
  ];
  await race(() => post(member, base + "design", library));
  expect((await post(member, base + "publish", {})).status()).toBe(404);
  await visitor.goto("/");
  await visitor
    .getByRole("button", { name: "Rose Shared with me · Blog" })
    .click();
  await visitor.getByRole("tab", { name: "Themes", exact: true }).click();
  await visitor.getByRole("button", { name: "Preview Iris" }).click();
  await visitor.getByRole("button", { name: "Save palette" }).click();
  await expect(visitor.getByText(/Saved Iris in/)).toBeVisible();
  const theme = (await ok(get(owner, base + "design"))).data;
  expect(theme.classes[0].name).toBe("Iris");
  expect(
    theme.tokens.find(
      (t: { id: string }) => t.id === theme.classes[0].colorToken,
    ).darkColor,
  ).toBe("#f8eeff");
  expect((await ok(get(owner, other + "design"))).data.classes).toHaveLength(0);
  await visitor.getByRole("button", { name: "Preview Clay" }).click();
  visitor.once("dialog", (d) => d.accept());
  await visitor.getByRole("button", { name: "Update palette" }).click();
  await expect
    .poll(
      async () => (await ok(get(owner, base + "design"))).data.tokens[1].color,
    )
    .toBe("#662911");
  await change("designer", "site_admin");
  await ok(post(member, base + "invite", { role: "designer" }));
  expect((await get(member, other + "pages")).status()).toBe(404);
  expect((await get(member, base + "connections")).status()).toBe(404);
  expect(
    (await post(member, base + "invite", { role: "owner" })).status(),
  ).toBe(400);
  const invite = (await ok(post(owner, other + "invite", { role: "seo" })))
    .code;
  const preview = await ok(
    post(member, "invitation", { code: invite, accept: false }),
  );
  expect(preview.role).toBe("seo");
  await ok(post(member, "invitation", { code: invite, accept: true }));
  expect(
    (await ok(get(member, "state"))).sites.find(
      (s: { id: string }) => other === "sites/" + s.id + "/",
    ).role,
  ).toBe("seo");
  await change("site_admin", "viewer");
  expect((await post(member, base + "design", library)).status()).toBe(404);
  expect(
    (await post(member, base + "invite", { role: "editor" })).status(),
  ).toBe(404);
  expect((await get(member, draft + "/notes")).status()).toBe(404);
  const counts = await ok(get(owner, base + "catalog"));
  expect(counts).toMatchObject({
    collection_item_versions: 4,
    domains: 1,
    collection_items: 1,
    collection_fields: 1,
    design_tokens: 3,
    seo_metadata: 1,
    locales: 1,
  });
  for (const scope of ["installation", workspace]) {
    const path = "administrators/" + scope;
    const grant = {
      user: user.id,
      email: user.email,
      action: "grant",
      confirm: true,
    };
    expect((await post(member, path, grant)).status()).toBe(404);
    expect(
      (
        await post(owner, path, { ...grant, email: "wrong@example.org" })
      ).status(),
    ).toBe(409);
    await race(() => post(owner, path, grant));
    expect((await ok(get(owner, path))).length).toBe(1);
    expect((await get(member, path)).status()).toBe(404);
    expect((await get(member, "installation/settings")).status()).toBe(404);
    expect((await get(member, "updates/history")).status()).toBe(404);
    if (scope === "installation") {
      await ok(get(member, "infrastructure"));
      expect((await get(member, "updates/status")).status()).toBe(404);
      expect((await get(member, base + "members")).status()).toBe(404);
    } else {
      expect(
        (await ok(get(member, "state"))).sites.every(
          (s: { role: string }) => s.role === "admin",
        ),
      ).toBe(true);
      await ok(get(member, base + "members"));
      expect((await get(member, "infrastructure")).status()).toBe(404);
    }
    await race(() => post(owner, path, { ...grant, action: "revoke" }));
    expect((await get(member, "infrastructure")).status()).toBe(404);
    expect((await get(member, base + "members")).status()).toBe(404);
  }
  await test.step("Verify signed update history and revoke concurrent sessions", async () => {
    const path = "/api/v1/",
      mail = "owner@example.org";
    const get = async (route: string) => (await owner.get(path + route)).json();
    const post = (route: string, data: unknown) =>
      owner.post(path + route, { headers, data });
    const g = (route: string, data: unknown) =>
      member.post(path + route, { headers, data });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.goto("/");
    const notifications = await get("updates/status");
    expect(notifications.configured).toBe(true);
    expect(notifications.mode).toBe("offline");
    expect((await post("updates/check", {})).status()).toBe(409);
    expect((await member.get(path + "updates/status")).status()).toBe(404);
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
    expect((await member.get(path + "updates/history")).status()).toBe(404);
    const checks = await get("updates/history");
    expect(checks.items[0]).toMatchObject({
      source: "local",
      outcome: "verified",
      candidate: metadata.version,
    });
    expect(JSON.stringify(checks)).not.toContain(pair.signature);
    const recordCheck = () => post("updates/inspect", pair);
    for (const check of await Promise.all([recordCheck(), recordCheck()]))
      expect(check.status()).toBe(200);
    const laterChecks = await get("updates/history");
    expect(laterChecks.items).toHaveLength(checks.items.length + 2);
    expect(
      (await get("updates/history?before=" + laterChecks.items[1].id)).items,
    ).toEqual(checks.items);
    const secondary = await browser.newContext({ baseURL });
    const signin = () =>
      secondary.request.post(path + "login", {
        headers,
        data: { email: mail, password },
      });
    expect((await signin()).ok()).toBe(true);
    expect((await get("state")).account).toMatchObject({
      lastLogin: expect.any(Number),
      method: "login",
    });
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
  });
  await context.close();
});

import { expect, it } from "vitest";
import { csvCell } from "../../apps/worker/csv";
import { validateForm } from "../../apps/worker/forms";
import { contact, element, formReady, starter } from "../../packages/engine";
import { render } from "../../packages/engine/render";

it("rejects incomplete or duplicate fields before activation", () => {
  const f = element("form").form!;
  expect(formReady(f)).toBe(true);
  f.fields[1].label = " NAME ";
  expect(formReady(f)).toBe(false);
  expect(formReady({ ...element("form").form!, submit: " " })).toBe(false);
});
it("requires independent consent and rejects duplicate, fabricated and oversized answers", () => {
  const f = element("form").form!;
  f.fields.push({
    label: "Respond by email",
    type: "checkbox",
    required: false,
  });
  const data = new URLSearchParams({
    f0: " Lin ",
    f1: "lin@example.com",
    f2: "Hello",
    consent: "on",
  });
  expect(validateForm(f, data)).toEqual([
    "Lin",
    "lin@example.com",
    "Hello",
    "",
  ]);
  for (const [key, value] of [
    ["f3", "untrue"],
    ["f1", "lin"],
    ["f2", "a".repeat(2001)],
    ["consent", "off"],
    ["website", "spam"],
    ["f4", "on"],
  ]) {
    const invalid = new URLSearchParams(data);
    invalid.set(key, value);
    expect(validateForm(f, invalid)).toBeNull();
  }
  data.append("f1", "extra@example.com");
  expect(validateForm(f, data)).toBeNull();
});
it("escapes configured forms and neutralizes spreadsheet formulas", () => {
  const page = starter({
    name: "Garden",
    kind: "Blog",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
  });
  const block = element("form");
  block.form!.title = '"><script>alert(1)</script>';
  page.document.blocks.push(block);
  const html = render(page, "en", "https://example.org/", "_media/", []);
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;script&gt;");
  expect(html).toContain('type="submit" disabled');
  expect(csvCell('  =cmd("x")')).toBe('"\'  =cmd(""x"")"');
  expect(csvCell("Lin, Kim")).toBe('"Lin, Kim"');
});

it("checks conditional values on the server and ignores inactive answers", () => {
  const f = element("form").form!;
  f.fields = [
    { type: "checkbox", label: "Opt in", required: false },
    { label: "Email", type: "email", required: true, whenChecked: 0 },
  ];
  const data = new URLSearchParams({ consent: "on", f1: "hidden" });
  expect(validateForm(f, data)).toEqual(["", ""]);
  data.set("f0", "on");
  expect(validateForm(f, data)).toBeNull();
  data.set("f1", "ok@example.org");
  expect(validateForm(f, data)).toEqual(["on", "ok@example.org"]);
  f.fields[0].whenChecked = 1;
  expect(contact.safeParse(f).success).toBe(false);
});

it.each(["select", "radio"] as const)(
  "validates %s choices and conditional answers",
  (type) => {
    const f = element("form").form!;
    const options = [" A ", "a"];
    f.fields = [
      { label: "More", type: "checkbox", required: false },
      { type, label: "Choose", required: true, options, whenChecked: 0 },
    ];
    expect(formReady(f)).toBe(false);
    options[1] = " ";
    expect(formReady(f)).toBe(false);
    options[1] = "B";
    expect(formReady(f)).toBe(true);
    const data = new URLSearchParams({ consent: "on", f1: "C" });
    expect(validateForm(f, data)).toEqual(["", ""]);
    data.set("f0", "on");
    expect(validateForm(f, data)).toBeNull();
    data.set("f1", "A");
    expect(validateForm(f, data)).toEqual(["on", "A"]);
    data.append("f1", "B");
    expect(validateForm(f, data)).toBeNull();
    options.push("x".repeat(81));
    expect(contact.safeParse(f).success).toBe(false);
  },
);

import { protectedForm, verifyForm } from "../../apps/worker/formChallenge";
it("isolates the public challenge and requires a single response for its host and action", async () => {
  const page = starter({
    name: "Garden",
    kind: "Blog",
    template: "Blank",
    locale: "en",
    timezone: "UTC",
  });
  const b = element("form");
  b.form!.turnstile = true;
  b.form!.title = "Contact </h1><script>";
  page.document.blocks.push(b);
  const base = "https://garden.example/";
  const submit =
    base + "_submit/" + crypto.randomUUID() + "/" + crypto.randomUUID() + "/";
  const url = new URL(submit + b.id);
  const site = render(page, "en", base, "/", [], undefined, undefined, submit);
  expect(site).not.toContain("<script");
  expect(site).not.toContain("<form");
  expect(site).toContain('href="' + url.href + '"');
  const html = protectedForm(b.form!, url, b.id, "widget-key");
  expect(html).toContain('action="' + url.href + '"');
  expect(html.match(/<script/g)).toHaveLength(1);
  expect(html).toContain("Contact &lt;/h1&gt;&lt;script&gt;");
  const action = html.match(/data-action="([^"]+)"/)![1];
  expect(action).toMatch(/^form_[a-f0-9]{24}$/);
  for (const change of [
    {},
    { success: false },
    { hostname: "other.example" },
    { action: "flow_account" },
  ]) {
    const data = new URLSearchParams({
      "cf-turnstile-response": "visitor-response",
      f0: "Private answer",
    });
    const ok = await verifyForm(data, url, "secret", async (_, init) => {
      expect(String(init?.body)).not.toContain("Private");
      return Response.json({
        hostname: url.hostname,
        success: true,
        action,
        ...change,
      });
    });
    expect(ok).toBe(!Object.keys(change).length);
    expect([...data.keys()]).toEqual(["f0"]);
  }
  for (const data of [
    new URLSearchParams(),
    new URLSearchParams("cf-turnstile-response=a&cf-turnstile-response=b"),
  ]) {
    let called = false;
    expect(
      await verifyForm(data, url, "secret", async () => {
        called = true;
        throw Error();
      }),
    ).toBe(false);
    expect(called).toBe(false);
  }
});

import { Hono } from "hono";
import { vi } from "vitest";
import type { App, Bindings } from "../../apps/worker/service";
import { publicRoute } from "../../apps/worker/publishing";
it("serves the widget only for live mapped protected forms and stores verified answers alone", async () => {
  const site = crypto.randomUUID(),
    release = crypto.randomUUID(),
    page = crypto.randomUUID(),
    block = element("form");
  const origin = "https://garden.example";
  const path = "/_submit/" + release + "/" + page + "/" + block.id;
  const writes: unknown[][] = [];
  const env = {
    FLOW_DOMAINS: JSON.stringify({ "garden.example": site }),
    BUCKET: {
      get: async () => ({
        json: async () => ({
          id: release,
          origin: "https://admin.example",
          consent: true,
        }),
      }),
    },
    FLOW_FORM_TURNSTILE_KEY: "widget-key",
    FLOW_FORM_TURNSTILE_SECRET: "private-key",
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: unknown[]) => ({
          sql,
          args,
          first: async () =>
            sql.includes("attempts")
              ? 2
              : { definition: JSON.stringify(block.form), slug: "" },
        }),
      }),
      batch: async (items: { args: unknown[] }[]) =>
        writes.push(...items.map((i) => i.args)),
    },
  } as unknown as Bindings;
  const app = new Hono<App>();
  app.all("*", async (c) => (await publicRoute(c)) ?? c.notFound());
  const get = () => app.request(origin + path, {}, env);
  expect((await get()).status).toBe(404);
  block.form!.turnstile = true;
  expect(
    (await app.request("https://admin.example/s/" + site + path, {}, env))
      .status,
  ).toBe(503);
  expect(
    (
      await app.request(
        origin + path,
        {},
        { ...env, FLOW_FORM_TURNSTILE_SECRET: undefined },
      )
    ).status,
  ).toBe(503);
  const response = await get();
  expect(response.headers.get("content-security-policy")).toContain(
    "script-src https://challenges.cloudflare.com",
  );
  const html = await response.text();
  expect(html).not.toContain("private-key");
  const action = html.match(/data-action="([^"]+)"/)![1];
  const body =
    "f0=Lin&f1=lin%40example.com&f2=Hello&consent=on&cf-turnstile-response=visitor-response";
  const post = (host = origin) =>
    app.request(
      origin + path,
      {
        method: "POST",
        headers: {
          Origin: host,
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": String(body.length),
        },
        body,
      },
      env,
    );
  const send = vi
    .fn()
    .mockRejectedValueOnce(Error("unavailable"))
    .mockResolvedValueOnce(
      Response.json({ success: true, hostname: "garden.example", action }),
    );
  vi.stubGlobal("fetch", send);
  try {
    expect((await post("https://other.example")).status).toBe(403);
    expect(send).not.toHaveBeenCalled();
    expect((await post()).status).toBe(403);
    expect(writes).toHaveLength(0);
    expect((await post()).status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(writes[0].at(-1)).toBe(
      JSON.stringify(["Lin", "lin@example.com", "Hello"]),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

it("checks autofill purpose against the control and caps field descriptions", () => {
  const form = element("form").form!;
  expect(form.fields[0].purpose).toBe("name");
  form.fields[0].hint = "x".repeat(241);
  expect(contact.safeParse(form).success).toBe(false);
  form.fields[0].hint = "Family name as printed";
  form.fields[0].purpose = "family-name";
  expect(contact.safeParse(form).success).toBe(true);
  form.fields[0].type = "email";
  expect(contact.safeParse(form).success).toBe(false);
});

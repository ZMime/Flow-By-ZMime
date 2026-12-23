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

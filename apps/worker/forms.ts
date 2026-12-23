import { formKeys, formCSP, protectedForm, verifyForm } from "./formChallenge";
import { configured, enqueue } from "./delivery";
import { csvCell } from "./csv";
import { measure } from "./analytics";
import { Hono } from "hono";
import { z } from "zod";
import { contact, type Contact } from "../../packages/engine";
import { escape } from "../../packages/engine/render";
import {
  access,
  query,
  throttle,
  audit,
  fail,
  type App,
  type C,
} from "./service";

export function validateForm(f: Contact, data: URLSearchParams) {
  const result = checkSubmission(f, data);
  return typeof result === "string" ? null : result;
}
function checkSubmission(f: Contact, data: URLSearchParams): string | string[] {
  const names = ["website", "consent", ...f.fields.map((_, i) => "f" + i)];
  if (
    data.get("website") ||
    Array.from(data.keys()).some(
      (k) => !names.includes(k) || data.getAll(k).length !== 1,
    )
  )
    return "Return to the form and submit each field once.";
  if (data.get("consent") !== "on")
    return "Read and accept the consent checkbox before sending.";
  const answers: string[] = [];
  for (const [i, field] of f.fields.entries()) {
    if (
      field.whenChecked !== undefined &&
      answers[field.whenChecked] !== "on"
    ) {
      answers.push("");
      continue;
    }
    const value = (data.get("f" + i) ?? "").trim();
    if (field.required && !value)
      return "Complete the required field “" + field.label + "”.";
    if (
      value.includes("\0") ||
      value.length > (field.type === "textarea" ? 2000 : 254)
    )
      return "Check the length and characters in “" + field.label + "”.";
    if (
      value &&
      ((field.type === "email" && !z.email().safeParse(value).success) ||
        (field.type === "checkbox" && value !== "on") ||
        ((field.type === "radio" || field.type === "select") &&
          !field.options?.some((o) => o.trim() === value)))
    )
      return field.type === "email"
        ? "Enter a valid email address for “" + field.label + "”."
        : "Choose a listed option for “" + field.label + "”.";
    answers.push(value);
  }
  return answers;
}
export async function receive(
  c: C,
  site: string,
  release: string,
  page: string,
  block: string,
  canMeasure: boolean,
  publicDomain: boolean,
) {
  const submit = c.req.method === "POST";
  if (submit) {
    if (
      c.req.header("content-type")?.split(";")[0].trim().toLowerCase() !==
      "application/x-www-form-urlencoded"
    )
      return c.text("Invalid form encoding.", 415);
    const size = Number(c.req.header("content-length"));
    if (!Number.isInteger(size) || size <= 0 || size > 32768)
      return c.text("Use a smaller message.", 413);
    await throttle(c, "form:" + site, 12);
  }
  const row = await query(
    c,
    "SELECT definition,slug FROM release_forms WHERE site=? AND release=? AND page=? AND block=?",
    site,
    release,
    page,
    block,
  ).first<{ definition: string; slug: string }>();
  if (!row) return c.notFound();
  const f = contact.parse(JSON.parse(row.definition));
  c.header("Cache-Control", "no-store");
  const url = new URL(c.req.url);
  if (!submit && !f.turnstile) return c.notFound();
  if (f.turnstile) {
    const keys = formKeys(c.env);
    if (!publicDomain || !keys)
      return c.text(
        "This form is unavailable. Contact the website owner.",
        503,
      );
    if (!submit) {
      c.header("Content-Security-Policy", formCSP);
      c.header("X-Robots-Tag", "noindex");
      c.header("Referrer-Policy", "same-origin");
      return c.html(protectedForm(f, url, block, keys.key));
    }
    if (c.req.header("Origin") !== url.origin)
      return c.text("Open the form on this website.", 403);
  }
  const data = new URLSearchParams(await c.req.text());
  if (f.turnstile && !(await verifyForm(data, url, formKeys(c.env)!.secret)))
    return c.text(
      "Security check expired or failed. Reopen the form and try again.",
      403,
    );
  const values = checkSubmission(f, data);
  c.header(
    "Content-Security-Policy",
    "sandbox; default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  );
  const reply = (message: string, status: 200 | 400) =>
    c.html(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
        (status === 400 ? "Form error · " : "") +
        escape(f.title) +
        '</title><main style="max-width:35rem;margin:10vh auto;padding:1rem;font:18px/1.6 system-ui"><h1>' +
        escape(f.title) +
        (status === 400 ? '</h1><p role="alert">' : "</h1><p>") +
        escape(message) +
        '</p><a href="../../../' +
        escape(row.slug) +
        '">Return to page</a></main></html>',
      status,
    );
  if (typeof values === "string") return reply(values, 400);
  const submission = crypto.randomUUID(),
    now = Date.now();
  await c.env.DB.batch([
    query(
      c,
      "INSERT INTO form_submissions VALUES(?,?,?,?,?,?,?)",
      site,
      submission,
      release,
      page,
      block,
      now,
      JSON.stringify(values),
    ),
    ...enqueue(c.env, site, submission, now),
  ]);
  if (canMeasure) measure(c, site, row.slug);
  if (f.redirect !== undefined)
    return c.redirect(new URL("../../../" + f.redirect, c.req.url).href, 303);
  return reply(f.success, 200);
}
export const submissions = new Hono<App>();
submissions.post("/submissions/policy", async (c) => {
  const s = await access(c, "manage");
  const { days, version } = z
    .strictObject({
      days: z.union([
        z.literal(0),
        z.literal(7),
        z.literal(30),
        z.literal(90),
        z.literal(365),
      ]),
      version: z.number().int().nonnegative(),
      confirm: z.literal(true),
    })
    .parse(await c.req.json());
  const result = await query(
    c,
    `INSERT INTO submission_policies(site,days,version)
 SELECT ?,?,1 WHERE ?=0 OR EXISTS(SELECT 1 FROM submission_policies WHERE site=? AND version=?)
 ON CONFLICT(site) DO UPDATE SET days=excluded.days,version=version+1 WHERE version=?
 RETURNING days,version`,
    s.id,
    days,
    version,
    s.id,
    version,
    version,
  ).first();
  if (!result) fail(409, "Policy changed. Refresh the inbox.");
  await audit(c, "retention.days." + days, s.workspace, s.id).run();
  return c.json(result);
});
submissions.get("/submissions", async (c) => {
  const s = await access(c, "manage");
  const before = z.uuid().optional().parse(c.req.query("before"));
  const args = before ? [s.id, s.id, before] : [s.id];
  const rows = (
    await query(
      c,
      "SELECT a.id,a.submitted,a.answers,a.release,f.slug,f.definition FROM form_submissions a JOIN release_forms f USING(site,release,page,block) WHERE a.site=? " +
        (before
          ? "AND (a.submitted,a.id)<(SELECT submitted,id FROM form_submissions WHERE site=? AND id=?) "
          : "") +
        "ORDER BY a.submitted DESC,a.id DESC LIMIT 51",
      ...args,
    ).all<{
      id: string;
      submitted: number;
      answers: string;
      release: string;
      slug: string;
      definition: string;
    }>()
  ).results;
  const items = rows.slice(0, 50).map((r) => {
    const f = contact.parse(JSON.parse(r.definition)),
      answers = z.array(z.string()).parse(JSON.parse(r.answers));
    return {
      id: r.id,
      submitted: r.submitted,
      release: r.release,
      slug: r.slug,
      title: f.title,
      consent: f.consent,
      fields: f.fields.map((field, i) => [field.label, answers[i]]),
    };
  });
  c.header("Cache-Control", "private, no-store");
  if (c.req.query("format") === "csv") {
    const lines = [
      [
        "Received (UTC)",
        "Release",
        "Page",
        "Form",
        "Consent accepted",
        ...Array.from({ length: 8 }, (_, i) => [
          "Label " + (i + 1),
          "Answer " + (i + 1),
        ]).flat(),
      ],
      ...items.map((x) => [
        new Date(x.submitted).toISOString(),
        x.release,
        "/" + x.slug,
        x.title,
        x.consent,
        ...x.fields.flat(),
        ...Array((8 - x.fields.length) * 2).fill(""),
      ]),
    ];
    await audit(c, "submissions.export", s.workspace, s.id).run();
    return c.body(
      "\ufeff" + lines.map((row) => row.map(csvCell).join(",")).join("\r\n"),
      200,
      {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="submissions.csv"',
      },
    );
  }
  const policy = (await query(
    c,
    "SELECT days,version FROM submission_policies WHERE site=?",
    s.id,
  ).first()) ?? { days: 0, version: 0 };
  const channels = Object.keys(configured(c.env.FLOW_FORM_DELIVERY, s.id));
  const delivery = (
    await query(
      c,
      "SELECT submission,channel,state,attempts FROM form_delivery WHERE site=? AND submission IN (SELECT value FROM json_each(?))",
      s.id,
      JSON.stringify(items.map((i) => i.id)),
    ).all()
  ).results;
  return c.json({ items, policy, channels, delivery, more: rows.length > 50 });
});
submissions.post("/submissions/:entry/delete", async (c) => {
  const s = await access(c, "manage"),
    id = z.uuid().parse(c.req.param("entry"));
  const [result] = await c.env.DB.batch([
    query(c, "DELETE FROM form_submissions WHERE site=? AND id=?", s.id, id),
    audit(c, "submission.delete.request." + id, s.workspace, s.id),
  ]);
  if (result.meta.changes !== 1) fail(404, "Submission unavailable.");
  return c.json({ deleted: true });
});

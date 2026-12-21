import { DatabaseSync } from "node:sqlite";
import { it, expect } from "vitest";
import { expireSubmissions } from "../../apps/worker/retention";
import { contact, element } from "../../packages/engine";
it("only purges expired opt-in messages in bounded batches", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE form_submissions(site TEXT,submitted INTEGER);
CREATE TABLE submission_policies(site TEXT PRIMARY KEY,days INTEGER);
INSERT INTO submission_policies VALUES ('a',7),('b',0);
INSERT INTO form_submissions VALUES ('a',86400000),('b',0),('c',0);`);
  for (let i = 0; i < 251; i++)
    db.exec("INSERT INTO form_submissions VALUES ('a',0)");
  const expire = db.prepare(expireSubmissions);
  expect(expire.run(86400000 * 8).changes).toBe(250);
  expect(expire.run(86400000 * 8).changes).toBe(1);
  expect(expire.run(86400000 * 8).changes).toBe(0);
  expect(
    db.prepare("SELECT count(*) AS n FROM form_submissions").get()?.n,
  ).toBe(3);
  db.close();
});
it("limits success redirects to site paths", () => {
  const form = element("form").form;
  for (const redirect of [
    "https://other.test",
    "//other.test",
    "../admin",
    "thanks?email=1",
  ])
    expect(contact.safeParse({ ...form, redirect }).success).toBe(false);
  expect(contact.safeParse({ ...form, redirect: "fr/merci" }).success).toBe(
    true,
  );
});

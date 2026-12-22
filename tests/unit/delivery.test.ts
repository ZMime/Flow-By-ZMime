import { it, expect } from "vitest";
import { createHmac, randomBytes } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { configured, deliver, enqueue } from "../../apps/worker/delivery";
import type { Bindings } from "../../apps/worker/service";
const webhook = {
  url: "https://example.org/hook",
  secret: randomBytes(32).toString("hex"),
};
const email = {
  url: "https://example.org/mail",
  token: randomBytes(32).toString("hex"),
  from: "flow@example.org",
  to: "owner@example.org",
};
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE sites(id TEXT PRIMARY KEY,archived INTEGER);
CREATE TABLE form_submissions(site TEXT,id TEXT,submitted INTEGER,release TEXT,page TEXT,block TEXT,answers TEXT,PRIMARY KEY(site,id));
INSERT INTO sites VALUES('one',0);
INSERT INTO form_submissions VALUES('one','entry',10,'release','page','block','private answer');`);
  db.exec(readFileSync("migrations/0020_form_delivery.sql", "utf8"));
  const env = {
    FLOW_FORM_DELIVERY: JSON.stringify({ one: { webhook, email } }),
    DB: {
      prepare(sql: string) {
        const query = db.prepare(sql);
        return {
          bind(...args: SQLInputValue[]) {
            return {
              async run() {
                return { meta: query.run(...args) };
              },
              async all() {
                return { results: query.all(...args) };
              },
            };
          },
        };
      },
    },
  } as unknown as Bindings;
  return {
    env,
    db,
    rows: () =>
      db
        .prepare("SELECT state,attempts FROM form_delivery ORDER BY channel")
        .all(),
  };
}
it("fails closed for missing or invalid site destinations", () => {
  for (const raw of [
    undefined,
    "bad",
    JSON.stringify({ two: { email } }),
    JSON.stringify({
      one: { webhook: { ...webhook, url: "http://example.org" } },
    }),
  ])
    expect(configured(raw, "one")).toEqual({});
});
it("claims once per channel, signs events, retries failures and omits answers", async () => {
  const { env, rows } = fixture();
  for (const op of enqueue(env, "one", "entry", 20)) await op.run();
  const bodies: string[] = [];
  let attempt = 0;
  const send: typeof fetch = async (url, init) => {
    const body = String(init?.body),
      headers = new Headers(init?.headers);
    bodies.push(body);
    expect(init?.redirect).toBe("error");
    if (url === webhook.url) {
      expect(headers.get("X-Flow-Signature")).toBe(
        "sha256=" +
          createHmac("sha256", Buffer.from(webhook.secret, "hex"))
            .update("20." + body)
            .digest("hex"),
      );
      expect(JSON.parse(body).submission).toBe("entry");
    } else {
      expect(headers.get("Authorization")).toBe("Bearer " + email.token);
      if (!attempt++) return new Response(null, { status: 503 });
    }
    return new Response(null, { status: 204 });
  };
  await Promise.all([deliver(env, 20, send), deliver(env, 20, send)]);
  expect(rows()).toEqual([
    { state: "pending", attempts: 1 },
    { state: "sent", attempts: 1 },
  ]);
  await deliver(env, 21, send);
  expect(bodies).toHaveLength(2);
  await deliver(env, 300020, send);
  expect(rows()[0]).toEqual({ state: "sent", attempts: 2 });
  expect(bodies.join("")).not.toContain("private answer");
});
it("cancels changed destinations and cascades inbox deletion", async () => {
  const { env, db, rows } = fixture();
  for (const op of enqueue(env, "one", "entry", 20)) await op.run();
  env.FLOW_FORM_DELIVERY = JSON.stringify({
    one: { email: { ...email, to: "other@example.org" } },
  });
  let sent = 0;
  await deliver(env, 21, async () => {
    sent++;
    return new Response();
  });
  expect(sent).toBe(0);
  expect(rows().map((x) => x.state)).toEqual(["cancelled", "cancelled"]);
  db.exec("DELETE FROM form_submissions");
  expect(rows()).toEqual([]);
});
it("stops after five unsuccessful delivery attempts", async () => {
  const { env, rows } = fixture();
  for (const op of enqueue(env, "one", "entry", 20)) await op.run();
  for (let n = 1; n <= 7; n++)
    await deliver(env, n * 10000000, async () => {
      throw Error("offline");
    });
  expect(rows()).toEqual(Array(2).fill({ state: "failed", attempts: 5 }));
});

import { queueRelease, sendReleases } from "../../apps/worker/releaseEvents";
import { manifest } from "../../packages/sdk/extensions";
function releaseFixture() {
  const { db, env } = fixture();
  db.exec(`ALTER TABLE sites ADD COLUMN workspace TEXT;
 UPDATE sites SET workspace='before';
 CREATE TABLE releases(site TEXT,id TEXT,created INTEGER,PRIMARY KEY(site,id));
 INSERT INTO releases VALUES('one','release',20);
 CREATE TABLE site_extensions(site TEXT PRIMARY KEY,version INTEGER);
 INSERT INTO site_extensions VALUES('one',2);`);
  db.exec(readFileSync("migrations/0032_release_events.sql", "utf8"));
  const extension = manifest.parse({
    api: 1,
    id: "events",
    name: "Events",
    version: 1,
    permissions: ["webhook.release"],
    webhook: "release.built",
  });
  const queue = (enabled = true) =>
    queueRelease(
      env,
      { version: 2, items: [{ manifest: extension, enabled }] },
      "one",
      "release",
      20,
    );
  env.FLOW_RELEASE_WEBHOOKS = JSON.stringify({ one: { webhook } });
  const status = () =>
    db.prepare("SELECT attempts,state FROM release_events").get();
  return { db, env, queue, status };
}
it("sends a signed release event once across concurrent ticks and retries with a stable key", async () => {
  const { env, queue, status } = releaseFixture();
  expect(queue(false)).toEqual([]);
  await queue()[0].run();
  let count = 0;
  const send: typeof fetch = async (url, init) => {
    count++;
    const headers = new Headers(init?.headers),
      body = String(init?.body);
    expect(url).toBe(webhook.url);
    expect(init?.redirect).toBe("error");
    expect(headers.get("Idempotency-Key")).toBe("one-release");
    expect(JSON.parse(body)).toEqual({
      type: "release.built",
      site: "one",
      release: "release",
      created: 20,
    });
    expect(headers.get("X-Flow-Signature")).toBe(
      "sha256=" +
        createHmac("sha256", Buffer.from(webhook.secret, "hex"))
          .update(headers.get("X-Flow-Timestamp") + "." + body)
          .digest("hex"),
    );
    return new Response(null, { status: count === 1 ? 503 : 204 });
  };
  await Promise.all([sendReleases(env, 20, send), sendReleases(env, 20, send)]);
  expect(count).toBe(1);
  expect(status()).toEqual({ attempts: 1, state: "pending" });
  await sendReleases(env, 300020, send);
  expect(status()).toEqual({ attempts: 2, state: "sent" });
});
it("cancels pending events on destination changes, registry revisions and ownership transfer", async () => {
  for (const change of ["target", "extension", "ownership"]) {
    const { db, env, queue, status } = releaseFixture();
    await queue()[0].run();
    if (change === "target")
      env.FLOW_RELEASE_WEBHOOKS = JSON.stringify({
        one: { webhook: { ...webhook, url: "https://other.example.org" } },
      });
    if (change === "extension") db.exec("UPDATE site_extensions SET version=3");
    if (change === "ownership") db.exec("UPDATE sites SET workspace='after'");
    let attempts = 0;
    await sendReleases(env, 20, async () => {
      attempts++;
      return new Response();
    });
    expect(attempts).toBe(0);
    expect(status()?.state).toBe("cancelled");
  }
});

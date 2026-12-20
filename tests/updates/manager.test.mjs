import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createRelease,
  authenticate,
  policy,
  discover,
  install,
  rollback,
} from "../../scripts/updates.mjs";
const keys = () =>
  generateKeyPairSync("ed25519", {
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
const { privateKey, publicKey } = keys();
const git = (cwd, ...args) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
function fixture(migration = false) {
  const root = mkdtempSync(join(tmpdir(), "flow-signed-test-"));
  const publisher = join(root, "publisher"),
    user = join(root, "user");
  function init(dir) {
    mkdirSync(dir);
    git(dir, "init", "-q");
    git(dir, "config", "user.name", "Local tester");
    git(dir, "config", "user.email", "tester@example.invalid");
    mkdirSync(join(dir, "apps"));
    mkdirSync(join(dir, "migrations"));
    writeFileSync(join(dir, "apps", "page.ts"), "export const label='Old';\n");
    writeFileSync(
      join(dir, "migrations/0001.sql"),
      "CREATE TABLE sites(id TEXT);\n",
    );
    writeFileSync(
      join(dir, "wrangler.jsonc"),
      dir === publisher ? "publisher" : "installation-specific",
    );
    update(dir, "1.0.0");
  }
  function update(dir, version) {
    writeFileSync(
      join(dir, "package.json"),
      JSON.stringify({ name: "flow-by-zmime", version }) + "\n",
    );
    git(dir, "add", ".");
    git(dir, "commit", "-qm", version);
  }
  init(publisher);
  init(user);
  writeFileSync(join(publisher, "apps/page.ts"), "export const label='New';\n");
  if (migration)
    writeFileSync(
      join(publisher, "migrations/0002.sql"),
      "CREATE TABLE more(id TEXT);\n",
    );
  update(publisher, "1.0.1");
  return {
    user,
    release: createRelease(publisher, "HEAD^", privateKey, "stable", true),
  };
}
test("authenticates the manifest before fetching assets and rejects replay or tampering", async () => {
  const { user, release: r } = fixture();
  const m = authenticate(r.data, r.signature, publicKey);
  assert.throws(
    () => authenticate(r.data, r.signature, keys().publicKey),
    /signature/,
  );
  assert.throws(
    () =>
      authenticate(
        Buffer.concat([r.data, Buffer.from(" ")]),
        r.signature,
        publicKey,
      ),
    /signature/,
  );
  assert.throws(
    () => authenticate(r.data, r.signature, publicKey, m.expires),
    /Expired/,
  );
  assert.throws(
    () => install(user, { ...r, patch: Buffer.from("wrong") }, publicKey),
    /checksum/,
  );
  const fetched = [];
  const read = async (url) => {
    fetched.push(url);
    if (url.includes("api.github.com"))
      return Buffer.from(
        JSON.stringify([
          { tag_name: "v1.0.1", assets: [{ name: "flow.json" }] },
        ]),
      );
    return url.endsWith(".json")
      ? r.data
      : url.endsWith(".sig")
        ? r.signature
        : r.patch;
  };
  await assert.rejects(
    discover("1.0.0", keys().publicKey, "stable", read),
    /signature/,
  );
  assert.ok(!fetched.some((p) => p.endsWith(".patch")));
  assert.deepEqual(await discover("1.0.0", publicKey, "stable", read), r);
  fetched.length = 0;
  assert.deepEqual(
    await discover("1.0.0", publicKey, "stable", read, undefined, true),
    { data: r.data, signature: r.signature },
  );
  assert.ok(!fetched.some((path) => path.endsWith(".patch")));
});
test("checks and installs only compatible releases, keeps bindings, recovers and blocks an automatic retry", () => {
  const { user, release } = fixture();
  const before = git(user, "rev-parse", "HEAD");
  assert.equal(install(user, release, publicKey).installed, false);
  assert.throws(
    () =>
      install(user, release, publicKey, { apply: true }, () => {
        throw Error("bad build");
      }),
    /bad build/,
  );
  assert.equal(git(user, "rev-parse", "HEAD"), before);
  const result = install(
    user,
    release,
    publicKey,
    { apply: true },
    (dir, tree) => {
      assert.match(git(dir, "show", tree + ":apps/page.ts"), /New/);
      assert.equal(
        git(dir, "show", tree + ":wrangler.jsonc"),
        "installation-specific",
      );
      assert.throws(() => install(user, release, publicKey), /EEXIST/);
    },
  );
  assert.equal(result.installed, true);
  assert.equal(
    JSON.parse(readFileSync(join(user, "package.json"))).version,
    "1.0.1",
  );
  assert.throws(() => install(user, release, publicKey), /Incompatible/);
  assert.throws(() => rollback(user, before), /changed/);
  rollback(user, result.commit);
  assert.equal(
    git(user, "rev-parse", "HEAD^{tree}"),
    git(user, "rev-parse", before + "^{tree}"),
  );
  assert.throws(
    () => install(user, release, publicKey, { apply: true }),
    /reverted/,
  );
  assert.match(
    readFileSync(join(user, ".git/flow-history.jsonl"), "utf8"),
    /restored/,
  );
});
test("refuses migrations, policy mismatches and modified checkouts", () => {
  const { user, release } = fixture(true);
  assert.throws(() => install(user, release, publicKey), /operator upgrade/);
  writeFileSync(join(user, "apps/page.ts"), "local edits");
  assert.throws(() => install(user, release, publicKey), /clean/);
  const meta = {
    from: "1.2.3",
    version: "1.2.4",
    channel: "stable",
    security: false,
  };
  assert.equal(policy(meta), false);
  assert.equal(policy(meta, { mode: "patch" }), true);
  assert.equal(policy({ ...meta, version: "1.3.0" }, { mode: "minor" }), true);
  assert.equal(
    policy({ ...meta, version: "2.0.0", security: true }, { mode: "minor" }),
    false,
  );
  assert.equal(
    policy({ ...meta, version: "2.0.0" }, { approve: "2.0.0" }),
    true,
  );
  assert.equal(
    policy({ ...meta, channel: "nightly" }, { mode: "patch" }),
    false,
  );
});

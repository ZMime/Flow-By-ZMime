import { signReviewed } from "../../scripts/offline-sign.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  mkdtempSync,
  unlinkSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  prepareRelease,
  createRelease,
  distribute,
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
    publisher,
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
test("discovers a signed direct upgrade behind newer listings or by exact approved tag", async () => {
  const { release } = fixture();
  const entry = { tag_name: "v1.0.1", assets: [{ name: "flow.json" }] };
  const requests = [];
  const read = async (url) => {
    requests.push(url);
    if (url.includes("/tags/")) return Buffer.from(JSON.stringify(entry));
    if (url.includes("page=1"))
      return Buffer.from(JSON.stringify(Array(30).fill({ draft: true })));
    if (url.includes("page=2")) return Buffer.from(JSON.stringify([entry]));
    if (url.endsWith(".json")) return release.data;
    if (url.endsWith(".sig")) return release.signature;
    return release.patch;
  };
  assert.deepEqual(await discover("1.0.0", publicKey, "stable", read), release);
  assert.equal(requests.length, 5);
  requests.length = 0;
  await assert.rejects(discover("1.0.0", publicKey, "stable", read, "bad/tag"));
  assert.equal(await discover("1.0.0", publicKey, "beta", read, "1.0.1"), null);
  assert.equal(requests.length, 0);
  assert.deepEqual(
    await discover("1.0.0", publicKey, "stable", read, "1.0.1"),
    release,
  );
  assert.equal(
    requests[0],
    "https://api.github.com/repos/ZMime/Flow-By-ZMime/releases/tags/v1.0.1",
  );
  await assert.rejects(
    discover("1.0.0", publicKey, "stable", read, "1.0.2"),
    /Unexpected release tag/,
  );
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

test("distribution binds the signed patch to the checkout and verifies every staged byte before publishing", () => {
  const { publisher, release } = fixture();
  const tag = "v1.0.1";
  const assets = [
    ["flow.json", release.data],
    ["flow.sig", release.signature],
    ["flow.patch", release.patch],
  ];
  const info = {
    id: 10,
    draft: true,
    tag_name: tag,
    prerelease: false,
    assets: assets.map(([name, bytes], i) => ({
      name,
      size: bytes.length,
      url:
        "https://api.github.com/repos/ZMime/Flow-By-ZMime/releases/assets/" +
        (i + 1),
    })),
  };
  let created = 0,
    published = 0,
    tamper = false,
    wrongTag = false;
  function gh(...args) {
    if (args[0] === "release") {
      assert.equal(args[1], "create");
      assert.ok(args.includes("--draft") && args.includes("--verify-tag"));
      for (const [name, bytes] of assets)
        assert.deepEqual(
          readFileSync(args.find((p) => p.endsWith("/" + name))),
          bytes,
        );
      created++;
      return;
    }
    if (args[1].includes("/commits/"))
      return Buffer.from(
        wrongTag ? "other" : git(publisher, "rev-parse", "HEAD"),
      );
    if (args[1].includes("?per_page"))
      return Buffer.from(JSON.stringify([info]));
    if (args.includes("PATCH")) {
      assert.equal(args[1], "repos/ZMime/Flow-By-ZMime/releases/10");
      published++;
      return Buffer.from(JSON.stringify({ ...info, draft: false }));
    }
    return tamper
      ? Buffer.from("wrong")
      : assets.find(
          ([name]) => name === info.assets.find((a) => a.url === args[1]).name,
        )[1];
  }
  const run = (action, approval) =>
    distribute(publisher, action, "HEAD^", release, publicKey, approval, gh);
  assert.equal(run("verify-release").tag, tag);
  assert.equal(created, 0);
  wrongTag = true;
  assert.throws(() => run("draft-release"), /remote tag/);
  wrongTag = false;
  assert.equal(run("draft-release").published, false);
  assert.equal(created, 1);
  assert.throws(() => run("publish-release", "v1.0.2"), /Approve/);
  tamper = true;
  assert.throws(() => run("publish-release", tag), /differs/);
  assert.equal(published, 0);
  tamper = false;
  assert.equal(run("publish-release", tag).published, true);
  assert.equal(published, 1);
});

test("a failed pre-update data checkpoint blocks the source merge", () => {
  const { user, release } = fixture();
  const head = git(user, "rev-parse", "HEAD");
  const destination = mkdtempSync(join(tmpdir(), "flow-checkpoint-test-"));
  const apply = (recovery) =>
    install(user, release, publicKey, { apply: true, recovery }, () => {});
  assert.throws(() => apply({ destination }), /three recovery paths/);
  assert.throws(
    () =>
      apply({
        destination,
        database: join(destination, "absent"),
        objects: destination,
      }),
    /checkpoint failed/,
  );
  assert.equal(git(user, "rev-parse", "HEAD"), head);
});

test("prepares a reviewable patch without a key and signs only approved bytes", () => {
  const { publisher } = fixture();
  writeFileSync(join(publisher, ".git/info/exclude"), "output/\n");
  const summary = prepareRelease(publisher, "HEAD^", "stable", true);
  const folder = join(publisher, "output/releases/1.0.1");
  const keyFile = join(publisher, ".git/test-key");
  const signature = join(folder, "flow.sig");
  assert(!existsSync(signature));
  assert(summary.changes.includes("apps/page.ts"));
  assert.throws(() => prepareRelease(publisher, "HEAD^"), /already exists/);
  writeFileSync(keyFile, privateKey, { mode: 0o600 });
  try {
    const approve = (
      digest = summary.manifestDigest,
      pin = publicKey,
      now = Date.now(),
    ) => signReviewed(folder, digest, keyFile, pin, now);
    assert.throws(() => approve("0".repeat(64)), /reviewed/);
    assert.throws(
      () => approve(undefined, keys().publicKey),
      /signature rejected/,
    );
    assert.throws(
      () => approve(undefined, publicKey, summary.expires),
      /Expired/,
    );
    const patch = join(folder, "flow.patch"),
      bytes = readFileSync(patch);
    writeFileSync(patch, Buffer.from("changed"));
    assert.throws(() => approve(), /Patch differs/);
    assert(!existsSync(signature));
    writeFileSync(patch, bytes);
    assert.equal(approve().version, "1.0.1");
    assert.throws(() => approve(), /EEXIST/);
    assert.equal(
      authenticate(
        readFileSync(join(folder, "flow.json")),
        readFileSync(signature),
        publicKey,
      ).security,
      true,
    );
  } finally {
    unlinkSync(keyFile);
  }
});
test("blocks operator-only changes before offline signing", () => {
  const { publisher } = fixture(true);
  assert.throws(() => prepareRelease(publisher, "HEAD^"), /operator upgrade/);
  assert(!existsSync(join(publisher, "output/releases/1.0.1")));
});

import { withVerifiedTree } from "../../scripts/updates.mjs";
test("rollout rechecks the exact signed parent, patch and tree while excluding competing writers", async () => {
  const { user, release } = fixture();
  install(user, release, publicKey, { apply: true }, () => {});
  const run = (work, assets = release) =>
    withVerifiedTree(user, assets, publicKey, {}, work);
  await run(async ({ check, head }) => {
    assert.equal(head, git(user, "rev-parse", "HEAD"));
    await assert.rejects(
      run(() => {}),
      /EEXIST/,
    );
    assert.throws(() => rollback(user, head), /EEXIST/);
    check();
  });
  await assert.rejects(
    run(() => assert.fail(), { ...release, patch: Buffer.from("different") }),
    /checksum/,
  );
  await assert.rejects(
    run(() => assert.fail(), { ...release, signature: Buffer.alloc(64) }),
  );
  writeFileSync(join(user, "apps/page.ts"), "different");
  await assert.rejects(
    run(() => assert.fail()),
    /clean checkout/,
  );
});

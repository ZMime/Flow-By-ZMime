import { signReviewed } from "./offline-sign.mjs";
// Exercise the real installer without credentials, remotes, or persistent signing keys.
import {
  mkdtempSync,
  copyFileSync,
  rmSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import assert from "node:assert/strict";
import { prepareRelease, install, rollback, distribute } from "./updates.mjs";
const temp = mkdtempSync(join(tmpdir(), "flow-smoke-"));
const git = (cwd, ...args) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
try {
  const build = join(temp, "publisher"),
    client = join(temp, "client");
  const paths = git(process.cwd(), "ls-files", "-z")
    .split("\0")
    .filter(
      (x) =>
        x &&
        /^(apps|packages|tests|scripts|config|public|migrations)\/|^(package.json|pnpm-lock.yaml|tsconfig.json|index.html|pnpm-workspace.yaml|playwright.config.ts|lighthouserc.json|vite.config.ts|LICENSE)$/.test(
          x,
        ),
    );
  for (const root of [build, client]) {
    mkdirSync(root);
    for (const path of paths) {
      const out = join(root, path);
      mkdirSync(dirname(out), { recursive: true });
      copyFileSync(path, out);
    }
    const cfg = JSON.parse(readFileSync("config/wrangler.template"));
    cfg.name = root === client ? "flow-test-owner" : "flow-test-release";
    writeFileSync(join(root, "wrangler.jsonc"), JSON.stringify(cfg));
    git(root, "init", "-q");
    git(root, "config", "user.name", "Flow QA");
    git(root, "config", "user.email", "test@example.invalid");
    const put = (version) => {
      const file = join(root, "package.json"),
        pkg = JSON.parse(readFileSync(file));
      writeFileSync(file, JSON.stringify({ ...pkg, version }, null, 2) + "\n");
      git(root, "add", ".");
      git(root, "commit", "-qm", version);
    };
    put("1.0.0");
    if (root === build) put("1.0.1");
  }
  const { privateKey, publicKey } = generateKeyPairSync("ed25519", {
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" },
  });
  writeFileSync(join(build, ".git/info/exclude"), "output/\n");
  const candidate = prepareRelease(build, "HEAD^", "stable", true);
  const folder = join(build, "output/releases", candidate.version),
    keyPath = join(temp, "local-key.pem");
  writeFileSync(keyPath, privateKey, { mode: 0o600 });
  signReviewed(folder, candidate.manifestDigest, keyPath, publicKey);
  const release = {
    data: readFileSync(join(folder, "flow.json")),
    signature: readFileSync(join(folder, "flow.sig")),
    patch: readFileSync(join(folder, "flow.patch")),
  };
  distribute(build, "verify-release", "HEAD^", release, publicKey);
  const before = git(client, "rev-parse", "HEAD^{tree}");
  const next = install(client, release, publicKey, { apply: true });
  assert.ok(next.installed);
  assert.equal(
    JSON.parse(readFileSync(join(client, "wrangler.jsonc"))).name,
    "flow-test-owner",
  );
  rollback(client, next.commit);
  assert.equal(git(client, "rev-parse", "HEAD^{tree}"), before);
  console.log(
    "Verified signed installation, preservation of the owner configuration and exact source rollback.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}

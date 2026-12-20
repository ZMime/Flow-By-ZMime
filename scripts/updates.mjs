// Runs in a dedicated installer checkout, never in the public Worker.
import {
  createHash,
  createPublicKey,
  createPrivateKey,
  sign,
  verify,
} from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  appendFileSync,
  mkdtempSync,
  unlinkSync,
  rmSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import semver from "semver";
import { z } from "zod";

const repo = "ZMime/Flow-By-ZMime";
const limit = 16 * 1024 * 1024;
const checksum = (data) => createHash("sha256").update(data).digest("hex");
const safeVersion = z
  .string()
  .max(96)
  .refine((s) => semver.valid(s) === s);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const channel = z.enum(["stable", "beta", "nightly"]);
const manifest = z.strictObject({
  format: z.literal(1),
  project: z.literal(repo),
  from: safeVersion,
  version: safeVersion,
  channel,
  security: z.boolean(),
  base: hash,
  target: hash,
  sha256: hash,
  issued: z.number().int().positive(),
  expires: z.number().int().positive(),
  bytes: z.number().int().positive().max(limit),
});
const roots = [
  "apps",
  "packages",
  "migrations",
  "public",
  "scripts",
  "tests",
  "config",
  "index.html",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.json",
  "vite.config.ts",
  "playwright.config.ts",
  "lighthouserc.json",
  "LICENSE",
];
function assert(ok, message) {
  if (!ok) throw Error(message);
}
function git(cwd, args, input, index) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  if (index) env.GIT_INDEX_FILE = index;
  return execFileSync("git", args, {
    cwd,
    env,
    input,
    maxBuffer: limit,
    stdio: ["pipe", "pipe", "pipe"],
  });
}
const text = (dir, ...args) => git(dir, args).toString().trim();
function version(dir, ref) {
  const pkg = JSON.parse(text(dir, "show", ref + ":package.json"));
  assert(pkg.name === "flow-by-zmime", "Wrong package");
  return safeVersion.parse(pkg.version);
}
function inventory(dir, ref) {
  const raw = git(dir, ["ls-tree", "-rz", ref, "--", ...roots]);
  const names = raw
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((entry) => {
      const match = /^100644 blob [0-9a-f]+\t([a-zA-Z0-9._/-]+)$/.exec(entry);
      assert(
        match && !match[1].split("/").some((x) => x.startsWith(".")),
        "Unsupported managed path or file mode",
      );
      return match[1];
    });
  return { digest: checksum(raw), names };
}
function checkManifest(input, now = Date.now()) {
  const m = manifest.parse(input);
  assert(
    m.issued <= now + 300000 &&
      m.expires > now &&
      m.expires - m.issued <= 90 * 86400000 &&
      m.expires > m.issued,
    "Expired or invalid release window",
  );
  assert(semver.gt(m.version, m.from), "Versions must increase");
  const prerelease = semver.prerelease(m.version);
  assert(
    m.channel === "stable" ? !prerelease : prerelease?.[0] === m.channel,
    "Incorrect release channel",
  );
  return m;
}
export function createRelease(
  dir,
  fromRef,
  privateKey,
  track,
  security = false,
  now = Date.now(),
) {
  const key = createPrivateKey(privateKey);
  assert(
    key.asymmetricKeyType === "ed25519",
    "An Ed25519 signing key is required",
  );
  const from = text(
    dir,
    "rev-parse",
    "--verify",
    "--end-of-options",
    fromRef + "^{commit}",
  );
  const to = text(dir, "rev-parse", "HEAD");
  const patch = git(dir, [
    "diff",
    "--binary",
    "--no-ext-diff",
    "--no-textconv",
    "--full-index",
    "--no-renames",
    from,
    to,
    "--",
    ...roots,
  ]);
  const data = Buffer.from(
    JSON.stringify(
      checkManifest(
        {
          format: 1,
          project: repo,
          from: version(dir, from),
          version: version(dir, to),
          channel: track,
          security,
          base: inventory(dir, from).digest,
          target: inventory(dir, to).digest,
          sha256: checksum(patch),
          bytes: patch.length,
          issued: now,
          expires: now + 30 * 86400000,
        },
        now,
      ),
    ),
  );
  return { data, signature: sign(null, data, key), patch };
}
export function authenticate(data, signature, pem, now = Date.now()) {
  assert(
    data.length <= 4096 && signature.length === 64,
    "Invalid release metadata size",
  );
  const key = createPublicKey(pem);
  assert(
    key.asymmetricKeyType === "ed25519" && verify(null, data, key, signature),
    "Release signature rejected",
  );
  return checkManifest(JSON.parse(data.toString()), now);
}
export function policy(
  m,
  { track = "stable", mode = "security", approve } = {},
) {
  channel.parse(track);
  z.enum(["security", "patch", "minor", "manual"]).parse(mode);
  if (m.channel !== track) return false;
  if (approve) return approve === m.version;
  if (mode === "manual" || semver.major(m.from) !== semver.major(m.version))
    return false;
  const minor = semver.minor(m.from) !== semver.minor(m.version);
  if (minor) return mode === "minor";
  return m.security || mode === "patch" || mode === "minor";
}
function stage(dir, head, m, patch, folder) {
  assert(
    patch.length === m.bytes && checksum(patch) === m.sha256,
    "Bad patch checksum",
  );
  assert(
    version(dir, head) === m.from && inventory(dir, head).digest === m.base,
    "Incompatible or locally modified source",
  );
  const index = join(folder, "candidate-index");
  git(dir, ["read-tree", head], undefined, index);
  git(dir, ["apply", "--cached", "--whitespace=nowarn", "-"], patch, index);
  const tree = git(dir, ["write-tree"], undefined, index).toString().trim();
  const changed = git(dir, [
    "diff",
    "--name-only",
    "-z",
    "--no-renames",
    head,
    tree,
  ])
    .toString()
    .split("\0")
    .filter(Boolean);
  const target = inventory(dir, tree);
  assert(
    target.digest === m.target && version(dir, tree) === m.version,
    "Unexpected target tree",
  );
  for (const path of changed) {
    assert(
      roots.includes(path) ||
        [
          "apps",
          "packages",
          "migrations",
          "public",
          "scripts",
          "tests",
          "config",
        ].includes(path.split("/")[0]),
      "Protected file changed",
    );
    assert(
      !path.startsWith("migrations/") &&
        path !== "config/wrangler.template" &&
        path !== "config/analytics.json",
      "Schema or binding changes require an operator upgrade",
    );
  }
  return { tree, changed };
}
function locked(dir, fn) {
  const path = text(dir, "rev-parse", "--absolute-git-dir");
  const lock = join(path, "flow-update.lock");
  const history = join(path, "flow-history.jsonl");
  writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  const log = (event, details) =>
    appendFileSync(
      history,
      JSON.stringify({ time: new Date().toISOString(), event, ...details }) +
        "\n",
      { mode: 0o600 },
    );
  try {
    assert(
      !text(dir, "status", "--porcelain"),
      "Use a clean installer checkout",
    );
    return fn(log);
  } catch (error) {
    log("failed", {});
    throw error;
  } finally {
    unlinkSync(lock);
  }
}
export function validateCandidate(dir, tree, folder) {
  const candidate = join(folder, "candidate");
  mkdirSync(candidate);
  execFileSync("tar", ["-xf", "-", "-C", candidate], {
    input: git(dir, ["archive", "--format=tar", tree, "--", ...roots]),
    maxBuffer: limit,
  });
  copyFileSync(
    join(candidate, "config/wrangler.template"),
    join(candidate, "wrangler.jsonc"),
  );
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    CI: "true",
    WRANGLER_SEND_METRICS: "false",
  };
  for (const args of [
    ["install", "--frozen-lockfile", "--ignore-scripts"],
    ["check"],
    ["test"],
    ["build"],
    ["dry"],
  ])
    execFileSync("pnpm", args, {
      cwd: candidate,
      env,
      stdio: "inherit",
      timeout: 180000,
    });
}
export function install(
  dir,
  release,
  publicKey,
  options = {},
  validate = validateCandidate,
) {
  const m = authenticate(release.data, release.signature, publicKey);
  return locked(dir, (log) => {
    const head = text(dir, "rev-parse", "HEAD");
    const folder = mkdtempSync(join(tmpdir(), "flow-update-"));
    try {
      const { tree, changed } = stage(dir, head, m, release.patch, folder);
      const report = {
        version: m.version,
        from: m.from,
        security: m.security,
        channel: m.channel,
        changes: changed.length,
        eligible: policy(m, options),
      };
      log("checked", report);
      if (
        text(
          dir,
          "for-each-ref",
          "--format=%(refname)",
          "refs/flow/blocked/" + m.sha256,
        ) &&
        options.approve !== m.version
      )
        throw Error("Previously reverted update requires explicit approval");
      if (!options.apply || !report.eligible)
        return { ...report, installed: false };
      validate(dir, tree, folder);
      assert(
        text(dir, "rev-parse", "HEAD") === head &&
          !text(dir, "status", "--porcelain"),
        "Checkout changed during validation",
      );
      const checkpoint = "refs/flow/checkpoints/" + head;
      const commit = text(
        dir,
        "commit-tree",
        tree,
        "-p",
        head,
        "-m",
        "Apply verified Flow " + m.version + " (" + m.sha256 + ")",
      );
      git(dir, ["update-ref", checkpoint, head]);
      git(dir, ["update-ref", "refs/flow/verified/" + commit, commit]);
      log("checkpoint", { head, commit });
      git(dir, ["merge", "--ff-only", "--no-overwrite-ignore", commit]);
      log("installed", { ...report, commit });
      return { ...report, installed: true, commit };
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
}
export function rollback(dir, expected) {
  return locked(dir, (log) => {
    assert(
      /^[a-f0-9]{40}$/.test(expected) &&
        text(dir, "rev-parse", "HEAD") === expected,
      "The installation has changed",
    );
    assert(
      text(dir, "rev-parse", "--verify", "refs/flow/verified/" + expected) ===
        expected,
      "Unverified commit",
    );
    const before = text(dir, "rev-parse", expected + "^");
    assert(
      text(dir, "rev-parse", "--verify", "refs/flow/checkpoints/" + before) ===
        before,
      "Missing checkpoint",
    );
    const sha = text(dir, "log", "-1", "--format=%s").match(
      /\(([a-f0-9]{64})\)$/,
    )?.[1];
    assert(sha, "Missing release digest");
    git(dir, ["update-ref", "refs/flow/blocked/" + sha, expected]);
    const revert = text(
      dir,
      "commit-tree",
      before + "^{tree}",
      "-p",
      expected,
      "-m",
      "Restore Flow source before " + expected,
    );
    git(dir, ["merge", "--ff-only", "--no-overwrite-ignore", revert]);
    log("restored", { before, revert });
    return { restored: before, commit: revert };
  });
}

async function receive(url, max) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(30000),
      headers: {
        Accept: url.startsWith("https://api.github.com/")
          ? "application/vnd.github+json"
          : "application/octet-stream",
      },
    }).catch(() => null);
    if (!response || response.status >= 500) {
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      continue;
    }
    assert(response.ok && response.body, "Release download failed");
    let length = 0;
    const parts = [];
    for await (const bytes of response.body) {
      length += bytes.byteLength;
      assert(length <= max, "Release too large");
      parts.push(bytes);
    }
    return Buffer.concat(parts);
  }
  throw Error("Release service unavailable");
}
export async function discover(
  current,
  publicKey,
  track,
  read = receive,
  exact,
) {
  channel.parse(track);
  const entries = JSON.parse(
    (
      await read(
        "https://api.github.com/repos/" + repo + "/releases?per_page=30",
        4000000,
      )
    ).toString(),
  );
  const tags = entries
    .filter(
      (r) =>
        !r.draft &&
        safeVersion.safeParse(r.tag_name?.slice(1)).success &&
        r.tag_name.startsWith("v") &&
        semver.gt(r.tag_name.slice(1), current) &&
        r.assets?.some((a) => a.name === "flow.json"),
    )
    .map((r) => r.tag_name.slice(1))
    .sort(semver.rcompare);
  for (const v of tags) {
    if (exact && v !== exact) continue;
    if ((semver.prerelease(v)?.[0] ?? "stable") !== track) continue;
    const base =
      "https://github.com/" + repo + "/releases/download/v" + v + "/";
    const data = await read(base + "flow.json", 4096),
      signature = await read(base + "flow.sig", 64);
    const m = authenticate(data, signature, publicKey);
    assert(m.version === v && m.channel === track, "Release mismatch");
    if (m.from !== current) continue;
    const patch = await read(base + "flow.patch", m.bytes);
    assert(
      m.bytes === patch.length && checksum(patch) === m.sha256,
      "Bad patch checksum",
    );
    return { data, signature, patch };
  }
  return null;
}
async function main() {
  const dir = process.cwd();
  const [action = "check", arg] = process.argv.slice(2);
  const track = process.env.FLOW_CHANNEL || "stable";
  if (action === "history") {
    const path = join(
      text(dir, "rev-parse", "--absolute-git-dir"),
      "flow-history.jsonl",
    );
    if (existsSync(path)) console.log(readFileSync(path, "utf8"));
    return;
  }
  if (action === "rollback") return rollback(dir, arg);
  if (action === "sign") {
    const release = createRelease(
      dir,
      arg,
      readFileSync(process.env.FLOW_SIGNING_KEY),
      track,
      process.env.FLOW_SECURITY === "true",
    );
    const out = join(dir, "output/releases", JSON.parse(release.data).version);
    mkdirSync(out, { recursive: true });
    for (const [file, bytes] of [
      ["flow.json", release.data],
      ["flow.sig", release.signature],
      ["flow.patch", release.patch],
    ])
      writeFileSync(join(out, file), bytes, { flag: "wx" });
    return { out };
  }
  assert(
    ["check", "apply"].includes(action),
    "Expected check, apply, history, rollback or sign",
  );
  const key = process.env.FLOW_RELEASE_PUBLIC_KEY;
  assert(key, "Pin FLOW_RELEASE_PUBLIC_KEY outside the release assets");
  const release = arg
    ? {
        data: readFileSync(join(arg, "flow.json")),
        signature: readFileSync(join(arg, "flow.sig")),
        patch: readFileSync(join(arg, "flow.patch")),
      }
    : await discover(
        version(dir, "HEAD"),
        key,
        track,
        receive,
        process.env.FLOW_APPROVE_VERSION,
      );
  if (!release) return { message: "No direct signed upgrade found" };
  return install(dir, release, key, {
    track,
    apply: action === "apply",
    mode: process.env.FLOW_UPDATE_POLICY,
    approve: process.env.FLOW_APPROVE_VERSION,
  });
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  main()
    .then((result) => {
      if (result) console.log(JSON.stringify(result));
      if (result && process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(
          process.env.GITHUB_STEP_SUMMARY,
          "### Flow update report\n" + JSON.stringify(result) + "\n",
        );
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

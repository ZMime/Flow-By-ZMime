import { parseExpansion } from "./expansion.mjs";
import {
  repo,
  limit,
  checksum,
  safeVersion,
  channel,
  assert,
  checkManifest,
  authenticate,
  receive,
  discover,
} from "./release-checks.mjs";
export { authenticate, discover };
// Runs in a dedicated installer checkout, never in the public Worker.
import { createPrivateKey, sign } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  realpathSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  appendFileSync,
  mkdtempSync,
  unlinkSync,
  rmSync,
  renameSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import semver from "semver";
import { z } from "zod";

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
  const { data, patch } = buildCandidate(dir, fromRef, track, security, now);
  return { data, signature: sign(null, data, key), patch };
}
function buildCandidate(dir, fromRef, track, security, now) {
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
  return { data, patch, from, to };
}

export function prepareRelease(
  dir,
  previous,
  track = "stable",
  security = false,
  now = Date.now(),
) {
  assert(previous, "Provide a predecessor commit");
  return locked(dir, (log) => {
    const { data, patch, from, to } = buildCandidate(
      dir,
      previous,
      track,
      security,
      now,
    );
    const manifest = checkManifest(JSON.parse(data.toString()), now);
    const parent = join(dir, "output/releases");
    mkdirSync(parent, { recursive: true });
    const out = join(parent, manifest.version);
    assert(
      !existsSync(out),
      "A release folder already exists. Review it before preparing another.",
    );
    const temp = mkdtempSync(join(parent, ".prepare-"));
    try {
      const candidate = stage(dir, from, manifest, patch, temp);
      unlinkSync(join(temp, "candidate-index"));
      const manifestDigest = checksum(data);
      const summary = {
        from,
        head: to,
        version: manifest.version,
        channel: manifest.channel,
        security: manifest.security,
        expires: manifest.expires,
        manifestDigest,
        patchDigest: manifest.sha256,
        changes: candidate.changed,
      };
      assert(
        text(dir, "rev-parse", "HEAD") === to &&
          !text(dir, "status", "--porcelain", "--untracked-files=no"),
        "Checkout changed during preparation",
      );
      writeFileSync(join(temp, "flow.json"), data, { flag: "wx" });
      writeFileSync(join(temp, "flow.patch"), patch, { flag: "wx" });
      renameSync(temp, out);
      log("prepared", { version: manifest.version, manifestDigest, head: to });
      return summary;
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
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
  const schema = changed.filter((p) => p.startsWith("migrations/"));
  const additions = [];
  if (schema.length) {
    const previous = inventory(dir, head).names.filter((p) =>
      p.startsWith("migrations/"),
    );
    assert(
      schema.length === 1 && !previous.includes(schema[0]),
      "Schema or binding changes require an operator upgrade",
    );
    const name = schema[0].slice("migrations/".length);
    const sql = git(dir, ["show", tree + ":" + schema[0]]).toString();
    parseExpansion(name, sql, previous.length + 1);
    additions.push({ name, sql });
  }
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
      path !== "config/wrangler.template" && path !== "config/analytics.json",
      "Schema or binding changes require an operator upgrade",
    );
  }
  return { tree, changed, additions };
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
// Recreate the signed source transition independently of local history logs.
// Hold the same checkout lock as install and rollback across asynchronous I/O.
export async function withVerifiedTree(dir, release, key, options, execute) {
  const path = text(dir, "rev-parse", "--absolute-git-dir");
  const lock = join(path, "flow-update.lock");
  writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  let folder;
  const log = (event, fields = {}) =>
    appendFileSync(
      join(path, "flow-history.jsonl"),
      JSON.stringify({ time: new Date().toISOString(), event, ...fields }) +
        "\n",
      { mode: 0o600, flush: true },
    );
  try {
    folder = mkdtempSync(join(tmpdir(), "flow-rollout-"));
    const m = authenticate(release.data, release.signature, key);
    assert(policy(m, options), "Release is outside installation policy");
    const head = text(dir, "rev-parse", "HEAD");
    const parents = text(dir, "rev-list", "--parents", "-n", "1", head).split(
      " ",
    );
    assert(
      parents.length === 2,
      "Fetch the signed update and its single parent",
    );
    const { tree, additions } = stage(
      dir,
      parents[1],
      m,
      release.patch,
      folder,
    );
    const check = () => {
      checkManifest(m);
      assert(
        text(dir, "rev-parse", "HEAD") === head &&
          text(dir, "rev-parse", "HEAD^{tree}") === tree &&
          !text(dir, "status", "--porcelain"),
        "Expected a clean checkout of the exact signed update",
      );
      assert(
        !text(
          dir,
          "for-each-ref",
          "--format=%(refname)",
          "refs/flow/blocked/" + m.sha256,
        ) || options.approve === m.version,
        "Reverted release requires approval",
      );
    };
    check();
    return await execute({ m, head, tree, folder, log, check, additions });
  } catch (error) {
    log("rollout-failed");
    throw error;
  } finally {
    try {
      if (folder) rmSync(folder, { recursive: true, force: true });
    } finally {
      unlinkSync(lock);
    }
  }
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
      const { tree, changed, additions } = stage(
        dir,
        head,
        m,
        release.patch,
        folder,
      );
      const report = {
        version: m.version,
        from: m.from,
        security: m.security,
        channel: m.channel,
        changes: changed.length,
        migrations: additions.map((x) => x.name),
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
      if (options.recovery) {
        const { database, objects, destination } = options.recovery;
        assert(
          database && objects && destination,
          "Configure all three recovery paths",
        );
        const root = realpathSync(dir),
          out = realpathSync(destination);
        assert(
          root !== out && !out.startsWith(root + sep),
          "Store recovery copies outside the checkout",
        );
        const copy = mkdtempSync(join(out, "flow-" + head.slice(0, 12) + "-"));
        try {
          execFileSync(
            process.execPath,
            [
              fileURLToPath(new URL("./recovery.mjs", import.meta.url)),
              "create",
              resolve(database),
              resolve(objects),
              join(copy, "checkpoint"),
            ],
            { stdio: "pipe", timeout: 900000, env: {} },
          );
        } catch {
          throw Error(
            "Data checkpoint failed. Verify the offline SQLite and object copies before retrying.",
          );
        }
        log("data-checkpoint", { head, copy: copy.slice(out.length + 1) });
      }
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

// Release-owner tooling. Never loaded by the Worker or scheduled installer.
export function distribute(
  dir,
  action,
  previous,
  release,
  publicKey,
  approval,
  gh = (...args) =>
    execFileSync("gh", args, {
      cwd: dir,
      maxBuffer: limit + 4096,
      env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" },
    }),
) {
  assert(
    ["verify-release", "draft-release", "publish-release"].includes(action),
    "Unknown release operation",
  );
  const m = authenticate(release.data, release.signature, publicKey);
  const tag = "v" + m.version;
  const head = text(dir, "rev-parse", "HEAD");
  const base = text(
    dir,
    "rev-parse",
    "--verify",
    "--end-of-options",
    previous + "^{commit}",
  );
  assert(!text(dir, "status", "--porcelain"), "Use a clean release checkout");
  assert(
    version(dir, head) === m.version &&
      inventory(dir, head).digest === m.target,
    "Signed target differs from HEAD",
  );
  const folder = mkdtempSync(join(tmpdir(), "flow-distribute-"));
  try {
    const candidate = stage(dir, base, m, release.patch, folder);
    const summary = {
      tag,
      head,
      channel: m.channel,
      changes: candidate.changed.length,
      sha256: m.sha256,
    };
    if (action === "verify-release") return summary;
    const publish = action === "publish-release";
    if (publish)
      assert(approval === tag, "Approve this exact tag with FLOW_PUBLISH_TAG");
    const remote = () =>
      gh("api", "repos/" + repo + "/commits/refs/tags/" + tag, "--jq", ".sha")
        .toString()
        .trim();
    assert(remote() === head, "The existing remote tag must match HEAD");
    const assets = new Map([
      ["flow.json", release.data],
      ["flow.sig", release.signature],
      ["flow.patch", release.patch],
    ]);
    const prerelease = m.channel !== "stable";
    if (!publish) {
      const paths = [];
      for (const [name, bytes] of assets) {
        const file = join(folder, name);
        writeFileSync(file, bytes, { flag: "wx" });
        paths.push(file);
      }
      gh(
        "release",
        "create",
        tag,
        "--repo",
        repo,
        "--verify-tag",
        "--draft",
        "--title",
        "Flow " + tag,
        "--notes",
        "Signed " +
          m.channel +
          " update from " +
          m.from +
          ". SHA-256 " +
          m.sha256,
        ...(prerelease ? ["--prerelease"] : []),
        ...paths,
      );
    }
    const releases = JSON.parse(
      gh("api", "repos/" + repo + "/releases?per_page=100").toString(),
    );
    const entries = releases.filter((r) => r.tag_name === tag);
    const info = entries[0];
    assert(
      entries.length === 1 &&
        Number.isSafeInteger(info.id) &&
        info.draft === true &&
        info.prerelease === prerelease &&
        info.assets.length === assets.size,
      "Unexpected draft or release channel",
    );
    for (const [name, bytes] of assets) {
      const asset = info.assets.find((a) => a.name === name);
      const prefix =
        "https://api.github.com/repos/" + repo + "/releases/assets/";
      assert(
        asset?.size === bytes.length &&
          asset.url?.startsWith(prefix) &&
          /^\d+$/.test(asset.url.slice(prefix.length)),
        "Unexpected release asset",
      );
      const downloaded = gh(
        "api",
        asset.url,
        "-H",
        "Accept: application/octet-stream",
      );
      assert(
        downloaded.equals(bytes),
        "Draft asset differs from local signed bytes",
      );
    }
    if (publish) {
      assert(remote() === head, "Remote tag changed during verification");
      const result = JSON.parse(
        gh(
          "api",
          "repos/" + repo + "/releases/" + info.id,
          "-X",
          "PATCH",
          "-F",
          "draft=false",
        ).toString(),
      );
      assert(
        result.draft === false &&
          result.tag_name === tag &&
          result.id === info.id,
        "Check the remote release status",
      );
    }
    return { ...summary, published: publish };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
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
  if (["verify-release", "draft-release", "publish-release"].includes(action)) {
    const folder = join(dir, "output/releases", version(dir, "HEAD"));
    const key = process.env.FLOW_RELEASE_PUBLIC_KEY;
    assert(key && arg, "Supply the pinned public key and predecessor commit");
    return distribute(
      dir,
      action,
      arg,
      {
        data: readFileSync(join(folder, "flow.json")),
        signature: readFileSync(join(folder, "flow.sig")),
        patch: readFileSync(join(folder, "flow.patch")),
      },
      key,
      process.env.FLOW_PUBLISH_TAG,
    );
  }
  if (action === "prepare-release")
    return prepareRelease(
      dir,
      arg,
      track,
      process.env.FLOW_SECURITY === "true",
    );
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
    recovery: [
      "FLOW_RECOVERY_DATABASE",
      "FLOW_RECOVERY_OBJECTS",
      "FLOW_RECOVERY_DESTINATION",
    ].some((k) => Object.hasOwn(process.env, k))
      ? {
          database: process.env.FLOW_RECOVERY_DATABASE,
          objects: process.env.FLOW_RECOVERY_OBJECTS,
          destination: process.env.FLOW_RECOVERY_DESTINATION,
        }
      : undefined,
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

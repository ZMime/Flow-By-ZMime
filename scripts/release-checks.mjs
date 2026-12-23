import { createHash, createPublicKey, verify } from "node:crypto";
import { Buffer } from "node:buffer";
import semver from "semver";
import { z } from "zod";
export const repo = "ZMime/Flow-By-ZMime";
export const limit = 16 * 1024 * 1024;
export const checksum = (data) =>
  createHash("sha256").update(data).digest("hex");
export const safeVersion = z
  .string()
  .max(96)
  .refine((s) => semver.valid(s) === s);
export const hash = z.string().regex(/^[0-9a-f]{64}$/);
export const channel = z.enum(["stable", "beta", "nightly"]);
export const manifest = z.strictObject({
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
export function assert(ok, message) {
  if (!ok) throw Error(message);
}
export function checkManifest(input, now = Date.now()) {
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
export async function receive(url, max) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(30000),
      headers: {
        "User-Agent": "Flow-release-checker",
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
  metadataOnly = false,
) {
  channel.parse(track);
  const endpoint = "https://api.github.com/repos/" + repo + "/releases";
  const entries = [];
  if (exact) {
    safeVersion.parse(exact);
    if (
      !semver.gt(exact, current) ||
      (semver.prerelease(exact)?.[0] ?? "stable") !== track
    )
      return null;
    const entry = JSON.parse(
      (await read(endpoint + "/tags/v" + exact, 4000000)).toString(),
    );
    assert(entry.tag_name === "v" + exact, "Unexpected release tag");
    if (entry.assets?.some((a) => a.name === "flow.json")) entries.push(entry);
  } else {
    // Bound both the release history and memory used by scheduled checks.
    for (let page = 1; page <= 3; page++) {
      const batch = JSON.parse(
        (
          await read(endpoint + "?per_page=30&page=" + page, 4000000)
        ).toString(),
      );
      assert(
        Array.isArray(batch) && batch.length <= 30,
        "Invalid release list",
      );
      for (const item of batch)
        if (item?.assets?.some((a) => a.name === "flow.json"))
          entries.push({ draft: item.draft, tag_name: item.tag_name });
      if (batch.length < 30) break;
    }
  }
  const tags = entries
    .filter(
      (r) =>
        !r.draft &&
        safeVersion.safeParse(r.tag_name?.slice(1)).success &&
        r.tag_name.startsWith("v") &&
        semver.gt(r.tag_name.slice(1), current),
    )
    .map((r) => r.tag_name.slice(1))
    .sort(semver.rcompare);
  for (const v of tags) {
    if ((semver.prerelease(v)?.[0] ?? "stable") !== track) continue;
    const base =
      "https://github.com/" + repo + "/releases/download/v" + v + "/";
    const data = await read(base + "flow.json", 4096),
      signature = await read(base + "flow.sig", 64);
    const m = authenticate(data, signature, publicKey);
    assert(m.version === v && m.channel === track, "Release mismatch");
    if (m.from !== current) continue;
    if (metadataOnly) return { data, signature };
    const patch = await read(base + "flow.patch", m.bytes);
    assert(
      m.bytes === patch.length && checksum(patch) === m.sha256,
      "Bad patch checksum",
    );
    return { data, signature, patch };
  }
  return null;
}

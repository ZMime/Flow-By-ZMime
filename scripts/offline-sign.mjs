// Run from a trusted, offline tool checkout. Only the reviewed files are inputs.
import { createPrivateKey, sign } from "node:crypto";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  assert,
  authenticate,
  checkManifest,
  checksum,
  limit,
} from "./release-checks.mjs";

function read(path, max) {
  const info = lstatSync(path);
  assert(
    info.isFile() && info.size > 0 && info.size <= max,
    "Expected a bounded regular file",
  );
  const bytes = readFileSync(path);
  assert(bytes.length === info.size, "File changed during review");
  return bytes;
}
export function signReviewed(folder, approval, keyFile, pin, now = Date.now()) {
  assert(
    folder && approval && keyFile && pin,
    "Supply the release folder, reviewed manifest SHA-256, signing key path and public pin",
  );
  const data = read(join(folder, "flow.json"), 4096);
  assert(
    checksum(data) === approval,
    "Manifest differs from the reviewed SHA-256",
  );
  const manifest = checkManifest(JSON.parse(data.toString("utf8")), now);
  assert(
    Buffer.from(JSON.stringify(manifest)).equals(data),
    "Use the exact manifest produced by prepare-release",
  );
  const patch = read(join(folder, "flow.patch"), limit);
  assert(
    patch.length === manifest.bytes && checksum(patch) === manifest.sha256,
    "Patch differs from the approved release",
  );
  const key = createPrivateKey(read(keyFile, 16384));
  assert(
    key.asymmetricKeyType === "ed25519",
    "Use an Ed25519 release signing key",
  );
  const signature = sign(null, data, key);
  authenticate(data, signature, pin, now);
  writeFileSync(join(folder, "flow.sig"), signature, {
    flag: "wx",
    mode: 0o600,
  });
  return {
    version: manifest.version,
    channel: manifest.channel,
    security: manifest.security,
    manifestDigest: approval,
  };
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    const [folder, approval] = process.argv.slice(2);
    console.log(
      JSON.stringify(
        signReviewed(
          folder,
          approval,
          process.env.FLOW_SIGNING_KEY,
          process.env.FLOW_RELEASE_PUBLIC_KEY,
        ),
      ),
    );
  } catch (error) {
    console.error("Release signing stopped.", error.message);
    process.exitCode = 1;
  }
}

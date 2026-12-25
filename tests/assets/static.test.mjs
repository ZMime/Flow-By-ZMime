import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  writeFileSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  existsSync,
  symlinkSync,
} from "node:fs";
import { gunzipSync, brotliDecompressSync } from "node:zlib";
import { zipSync, unzipSync } from "fflate";
import { subset, compress } from "../../scripts/static-assets.mjs";

const font =
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), "flow-static-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const zip = join(dir, "input.zip"),
    text = join(dir, "sample.txt"),
    out = join(dir, "out.woff2");
  const files = {
    "index.html": Buffer.from(
      "<!doctype html><html><head><style>ABC</style></head><body><main>" +
        "Café &amp; ".repeat(400) +
        "</main><img alt='Ø'><script>throw Error()</script></body></html>",
    ),
    "fr/index.html": Buffer.from("<p>à</p>"),
    "_custom/site.js": Buffer.from("const a = 'b';".repeat(100)),
    "_files/image.webp": Buffer.from("fixture"),
  };
  writeFileSync(zip, zipSync(files, { level: 0 }));
  writeFileSync(text, "Café & Øà");
  return { dir, zip, text, out, files };
}
test("text samples and release markup select the same characters without scripts, styles or markup", async (t) => {
  const { dir, zip, text, out } = setup(t);
  const before = readFileSync(font);
  const report = await subset(font, zip, out);
  const other = join(dir, "text.woff2");
  const plain = await subset(font, text, other);
  assert.equal(report.requestedCharacters, 7);
  assert.deepEqual(report, plain);
  assert.ok(report.subsetBytes < before.length);
  assert.deepEqual(readFileSync(font), before);
  assert.deepEqual(readFileSync(out), readFileSync(other));
  assert.equal(readFileSync(out).toString("ascii", 0, 4), "wOF2");
});
test("concurrent font preparation keeps one output, rejects invalid and linked inputs", async (t) => {
  const { text, out, dir } = setup(t);
  const run = () => subset(font, text, out);
  const pair = await Promise.allSettled([run(), run()]);
  assert.equal(pair.filter((x) => x.status === "fulfilled").length, 1);
  const previous = readFileSync(out);
  await assert.rejects(subset(text, text, out), /WOFF2/);
  const link = join(dir, "linked.txt");
  symlinkSync(text, link);
  await assert.rejects(subset(font, link, out), /regular/);
  writeFileSync(text, "  ");
  await assert.rejects(run(), /No sample/);
  assert.deepEqual(readFileSync(out), previous);
});
test("gzip and Brotli representations decode to the original bytes alongside untouched media", (t) => {
  const { dir, zip, files } = setup(t);
  const target = join(dir, "public.zip");
  const report = compress(zip, target);
  assert.ok(report.gzipBytes < report.originalBytes);
  assert.ok(report.brotliBytes < report.originalBytes);
  const output = unzipSync(readFileSync(target));
  for (const [name, bytes] of Object.entries(files))
    assert.deepEqual(Buffer.from(output[name]), bytes);
  for (const name of ["index.html", "_custom/site.js"]) {
    assert.deepEqual(gunzipSync(output[name + ".gz"]), files[name]);
    assert.deepEqual(brotliDecompressSync(output[name + ".br"]), files[name]);
  }
  assert.equal(output["_files/image.webp.br"], undefined);
  assert.equal(output["fr/index.html.gz"], undefined);
  assert.throws(() => compress(zip, target), /EEXIST/);
});
test("rejects unsafe archives and private recovery packages before writing", async (t) => {
  const { dir, zip, out } = setup(t);
  const dest = join(dir, "copy.zip");
  for (const name of [
    "../page.html",
    "/other.html",
    "_custom/app.js.br",
    "backup.json",
    "INDEX.HTML",
  ]) {
    writeFileSync(
      zip,
      zipSync(
        { "index.html": Buffer.from("site"), [name]: Buffer.from("x") },
        { level: 0 },
      ),
    );
    assert.throws(() => compress(zip, dest), /safe file names/);
    await assert.rejects(subset(font, zip, out), /safe file names/);
  }
  assert.equal(existsSync(dest), false);
  assert.equal(existsSync(out), false);
});

// Local preparation only. Never execute HTML, open referenced URLs or modify inputs.
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import { unzipSync, zipSync } from "fflate";
import { parse } from "parse5";
import assert from "node:assert/strict";

function input(file, limit) {
  const stat = lstatSync(file);
  assert(
    stat.isFile() && stat.size > 0 && stat.size <= limit,
    "Choose a regular, non-empty file within the size limit.",
  );
  const bytes = readFileSync(file);
  assert(bytes.length === stat.size, "Input changed. Try again.");
  return bytes;
}
function archive(file) {
  const seen = new Set();
  let size = 0;
  const files = unzipSync(input(file, 34000000), {
    filter(entry) {
      // Flow and Customize ZIP both store files without ZIP compression.
      size += entry.originalSize;
      const name = entry.name;
      const canonical = name.normalize("NFC").toLowerCase();
      assert(
        entry.compression === 0 &&
          entry.size === entry.originalSize &&
          size <= 32000000 &&
          seen.size < 2048 &&
          !seen.has(canonical) &&
          !Object.hasOwn(Object.prototype, name) &&
          name.length <= 1024 &&
          name
            .split("/")
            .every(
              (part) =>
                /^[\p{L}\p{M}\p{N}_-][\p{L}\p{M}\p{N}_.-]*$/u.test(part) &&
                !part.endsWith("."),
            ) &&
          /(?:\.html|\.txt|\.xml|\.css|\.js|\.woff2|\.png|\.pdf|\.webp|\.avif|\.mp4|\.wav|^_redirects)$/.test(
            name,
          ),
        "Choose an unchanged static ZIP from Flow with unique, safe file names.",
      );
      seen.add(canonical);
      return true;
    },
  });
  assert(files["index.html"]?.length, "Missing public index.html.");
  return files;
}
function decoded(bytes) {
  const text = new TextDecoder("utf8", { fatal: true }).decode(bytes);
  assert(!text.includes("\0"), "Choose plain UTF-8 text.");
  return text;
}
function collect(node, letters) {
  const stack = [node];
  while (stack.length) {
    const current = stack.pop();
    if (["script", "style", "template", "head"].includes(current.tagName))
      continue;
    if (current.nodeName === "#text") letters(current.value);
    for (const attr of current.attrs ?? []) {
      if (["alt", "title", "aria-label", "placeholder"].includes(attr.name))
        letters(attr.value);
    }
    for (const child of current.childNodes ?? []) stack.push(child);
  }
}
function checkFont(font) {
  assert(
    font.length >= 48 &&
      font.toString("latin1", 0, 4) === "wOF2" &&
      font.readUInt32BE(8) === font.length &&
      font.readUInt16BE(12) > 0 &&
      font.readUInt32BE(16) <= 8000000 &&
      font.readUInt32BE(4) !== 0x74746366,
    "Use one valid WOFF2 font within Flow's limits.",
  );
}
export async function subset(original, sample, out) {
  assert(out.endsWith(".woff2"), "Use a new .woff2 destination.");
  const font = input(original, 4000000);
  checkFont(font);
  const chars = new Set();
  const remember = (text) => {
    for (const character of text) if (character.trim()) chars.add(character);
    assert(
      chars.size <= 16000,
      "Reduce the number of distinct characters to 16,000.",
    );
  };
  if (sample.endsWith(".zip")) {
    for (const [name, bytes] of Object.entries(archive(sample))) {
      if (name.endsWith(".html")) {
        assert(bytes.length <= 2000000, "Use a text sample for larger pages.");
        collect(parse(decoded(bytes)), remember);
      }
    }
  } else {
    assert(
      sample.endsWith(".txt"),
      "Choose a UTF-8 text sample or a Flow static ZIP.",
    );
    remember(decoded(input(sample, 2000000)));
  }
  assert(chars.size, "No sample characters found.");
  const { default: subsetFont } = await import("subset-font");
  const result = await subsetFont(
    font,
    " \u00a0" + [...chars].sort().join(""),
    {
      targetFormat: "woff2",
      preserveNameIds: [0, 7, 8, 9, 13, 14],
      notdefOutline: true,
    },
  );
  checkFont(result);
  assert(
    result.length <= 170000,
    "Subset is over 170 KB. Use a smaller sample or a different font.",
  );
  writeFileSync(out, result, { flag: "wx", mode: 0o600 });
  return {
    originalBytes: font.length,
    subsetBytes: result.length,
    requestedCharacters: chars.size,
  };
}
export function compress(source, out) {
  assert(out.endsWith(".zip"), "Choose a new .zip destination.");
  const files = archive(source);
  const report = { files: 0, originalBytes: 0, brotliBytes: 0, gzipBytes: 0 };
  for (const [name, bytes] of Object.entries(files)) {
    if (!/\.(?:css|html|js|xml|txt)$/.test(name)) continue;
    report.files++;
    report.originalBytes += bytes.length;
    for (const [suffix, key, data] of [
      [
        ".br",
        "brotliBytes",
        brotliCompressSync(bytes, {
          params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
        }),
      ],
      [".gz", "gzipBytes", gzipSync(bytes, { level: 9 })],
    ]) {
      if (data.length < bytes.length) files[name + suffix] = data;
      report[key] += Math.min(bytes.length, data.length);
    }
  }
  writeFileSync(out, zipSync(files, { level: 0 }), { flag: "wx", mode: 0o600 });
  return report;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [mode, ...args] = process.argv.slice(2);
  const fn = mode === "subset" ? subset : mode === "compress" ? compress : null;
  try {
    assert(
      fn && fn.length === args.length,
      "Use font:subset FONT.woff2 SAMPLE.txt|RELEASE.zip NEW.woff2 or compress:static RELEASE.zip NEW.zip",
    );
    console.log(JSON.stringify(await fn(...args)));
  } catch (e) {
    console.error(
      e.code === "EEXIST"
        ? "Choose a new output file. Existing file preserved."
        : e.message,
    );
    process.exitCode = 1;
  }
}

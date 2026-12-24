import { fail } from "./service";

function invalid(): never {
  return fail(
    400,
    "Choose a valid still WebP or AVIF image up to 8192 pixels per side.",
  );
}
function dimensions(w: number, h: number) {
  if (!w || !h || w > 8192 || h > 8192 || w * h > 32000000) invalid();
}
export function checkWebP(data: Buffer) {
  if (
    data.length < 20 ||
    data.toString("latin1", 0, 4) !== "RIFF" ||
    data.readUInt32LE(4) + 8 !== data.length ||
    data.toString("latin1", 8, 12) !== "WEBP"
  )
    invalid();
  let seen = false;
  for (let i = 12; i < data.length;) {
    if (i + 8 > data.length) invalid();
    const type = data.toString("latin1", i, i + 4),
      n = data.readUInt32LE(i + 4);
    i += 8;
    if (i + n + (n % 2) > data.length) invalid();
    if (type === "VP8X") {
      if (i !== 20 || n !== 10 || data[i] & 2) invalid();
      dimensions(1 + data.readUIntLE(i + 4, 3), 1 + data.readUIntLE(i + 7, 3));
    } else if (type === "VP8 " || type === "VP8L") {
      if (seen) invalid();
      seen = true;
      if (type === "VP8 ") {
        if (n <= 10 || data.readUIntBE(i + 3, 3) !== 0x9d012a) invalid();
        dimensions(
          data.readUInt16LE(i + 6) & 16383,
          data.readUInt16LE(i + 8) & 16383,
        );
      } else {
        if (n <= 5 || data[i] !== 47) invalid();
        const bits = data.readUInt32LE(i + 1);
        dimensions((bits & 16383) + 1, ((bits >>> 14) & 16383) + 1);
      }
    } else if (type === "ANIM" || type === "ANMF") invalid();
    i += n + (n % 2);
  }
  if (!seen) invalid();
}

// Walk only the item property hierarchy, never compressed payload bytes.
export function checkAvif(data: Buffer) {
  let count = 0,
    size = false,
    codec = false,
    payload = false;
  function walk(start: number, end: number, depth: number) {
    for (let i = start; i < end;) {
      if (++count > 1024 || i + 8 > end) invalid();
      const n = data.readUInt32BE(i),
        type = data.toString("latin1", i + 4, i + 8);
      if (n < 8 || i + n > end) invalid();
      if (
        i === 0 &&
        (type !== "ftyp" || n < 16 || data.toString("latin1", 8, 12) !== "avif")
      )
        invalid();
      if (depth === 0 && type === "mdat" && n > 8) payload = true;
      if (depth === 3 && type === "ispe") {
        if (n !== 20) invalid();
        dimensions(data.readUInt32BE(i + 12), data.readUInt32BE(i + 16));
        size = true;
      }
      if (depth === 3 && type === "av1C" && n >= 12) codec = true;
      if (type === ["meta", "iprp", "ipco"][depth])
        walk(i + (depth === 0 ? 12 : 8), i + n, depth + 1);
      i += n;
    }
  }
  walk(0, data.length, 0);
  if (!size || !codec || !payload) invalid();
}

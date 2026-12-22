import { crc32, inflateSync, deflateSync } from "node:zlib";
import { inspectPNG } from "./content";

// Recompress the original filtered scanlines. Preserve all other chunks and the original asset.
export function optimizePNG(bytes: Buffer) {
  const { width, height } = inspectPNG(bytes);
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[
    bytes[25]
  ];
  if (!channels || bytes[24] !== 8 || bytes[26] || bytes[27] || bytes[28])
    throw Error("Choose a non-interlaced 8-bit PNG.");
  const limit = height * (1 + width * channels);
  if (limit > 4 * 1024 * 1024)
    throw Error("Use an image with up to 4 MB of uncompressed scanlines.");
  const chunks: Buffer[] = [];
  let start = 0,
    end = 0;
  for (let i = 8; i < bytes.length;) {
    const length = bytes.readUInt32BE(i),
      data = i + 8,
      next = data + length + 4;
    const kind = bytes.toString("latin1", i + 4, data);
    if (crc32(bytes.subarray(i + 4, next - 4)) !== bytes.readUInt32BE(next - 4))
      throw Error("PNG chunk integrity check failed.");
    if (kind === "acTL") throw Error("Animated images are unsupported.");
    if (kind === "IDAT") {
      if (end && end !== i) throw Error("Unexpected PNG chunk order.");
      if (!start) start = i;
      end = next;
      chunks.push(bytes.subarray(data, next - 4));
    }
    i = next;
  }
  const scanlines = inflateSync(Buffer.concat(chunks), {
    maxOutputLength: limit,
  });
  if (scanlines.length !== limit) throw Error("Unexpected PNG length.");
  for (let pos = 0; pos < limit; pos += 1 + width * channels)
    if (scanlines[pos] > 4) throw Error("Invalid PNG filter.");
  const compressed = deflateSync(scanlines, { level: 9 });
  if (compressed.length + 12 >= end - start) return bytes;
  const chunk = Buffer.alloc(compressed.length + 12);
  chunk.writeUInt32BE(compressed.length);
  chunk.write("IDAT", 4);
  compressed.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return Buffer.concat([bytes.subarray(0, start), chunk, bytes.subarray(end)]);
}

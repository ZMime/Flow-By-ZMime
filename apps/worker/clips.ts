import { fail } from "./service";

// Walk only the MP4 container levels needed to find a video handler.
// This checks the container shape. Playback still depends on the codec.
export function checkClip(bytes: Buffer) {
  const invalid = (): never =>
    fail(400, "Choose a short MP4 with a video track.");
  let boxes = 0,
    video = false,
    data = false;
  function walk(start: number, end: number, depth: number) {
    const parents = ["moov", "trak", "mdia"];
    for (let at = start; at < end;) {
      if (++boxes > 1024 || end - at < 8) invalid();
      const size = bytes.readUInt32BE(at),
        type = bytes.toString("latin1", at + 4, at + 8);
      if (size < 8 || size > end - at) invalid();
      if (
        at === 0 &&
        (type !== "ftyp" ||
          size < 16 ||
          !/^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(
            bytes.toString("latin1", 8, 12),
          ))
      )
        invalid();
      if (!depth && type === "mdat" && size > 8) data = true;
      if (type === parents[depth]) walk(at + 8, at + size, depth + 1);
      if (
        depth === 3 &&
        type === "hdlr" &&
        size >= 32 &&
        bytes.toString("latin1", at + 16, at + 20) === "vide"
      )
        video = true;
      at += size;
    }
  }
  walk(0, bytes.length, 0);
  if (!video || !data) invalid();
}

// Store the complete small object in cache. A range is scoped to one response.
export function clipResponse(
  bytes: Uint8Array,
  headers: Headers,
  range?: string,
) {
  headers.set("Accept-Ranges", "bytes");
  const size = bytes.length;
  const hit = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (hit && (hit[1] || hit[2])) {
    const start = hit[1] ? Number(hit[1]) : Math.max(0, size - Number(hit[2]));
    const end =
      hit[1] && hit[2] ? Math.min(size - 1, Number(hit[2])) : size - 1;
    if (start > end) {
      headers.set("Content-Range", "bytes */" + size);
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(bytes.slice(start, end + 1), { status: 206, headers });
  }
  headers.set("Content-Length", String(size));
  return new Response(bytes.slice(), { headers });
}

// Support uncompressed, interleaved PCM. Reject incomplete chunks and mismatched sample sizes.
export function checkWave(bytes: Buffer) {
  const invalid = (): never =>
    fail(
      400,
      "Choose a mono or stereo PCM WAV file with 8-bit or 16-bit samples.",
    );
  if (
    bytes.length < 44 ||
    bytes.toString("latin1", 0, 4) !== "RIFF" ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.toString("latin1", 8, 12) !== "WAVE"
  )
    invalid();
  let frame = 0,
    found = false,
    chunks = 0;
  for (let at = 12; at < bytes.length;) {
    if (++chunks > 256 || bytes.length - at < 8) invalid();
    const type = bytes.toString("latin1", at, at + 4),
      length = bytes.readUInt32LE(at + 4),
      start = at + 8;
    at = start + length + (length % 2);
    if (at > bytes.length) invalid();
    if (type === "fmt ") {
      if (frame || length < 16 || bytes.readUInt16LE(start) !== 1) invalid();
      const channels = bytes.readUInt16LE(start + 2),
        rate = bytes.readUInt32LE(start + 4),
        bits = bytes.readUInt16LE(start + 14);
      if (
        ![1, 2].includes(channels) ||
        ![8, 16].includes(bits) ||
        rate < 8000 ||
        rate > 192000
      )
        invalid();
      frame = (channels * bits) / 8;
      if (
        bytes.readUInt32LE(start + 8) !== rate * frame ||
        bytes.readUInt16LE(start + 12) !== frame
      )
        invalid();
    } else if (type === "data") {
      if (found || !frame || !length || length % frame) invalid();
      found = true;
    }
  }
  if (!found) invalid();
}

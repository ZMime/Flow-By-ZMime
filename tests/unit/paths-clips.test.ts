import { it, expect } from "vitest";
import {
  pagePath,
  readPath,
  suggestPath,
  slugSegment,
} from "../../packages/engine/paths";
import { checkClip, clipResponse } from "../../apps/worker/clips";
import { fields, parseItem } from "../../apps/worker/records";
it("keeps multilingual addresses canonical and separates filenames and routes", () => {
  for (const slug of [
    "",
    "café/été",
    "花/茶",
    "गाइड",
    "مدونة/أخبار",
    "νέα-22",
    "東京/２０２６",
  ]) {
    expect(pagePath.parse(slug)).toBe(slug);
    expect(readPath(encodeURI(slug))).toBe(slug);
  }
  for (const bad of [
    "A",
    "_archive",
    "_files",
    "/abc",
    "..",
    "a//b",
    "a--b",
    "a/",
    "a%2Fb",
    "cafe\u0301",
    "a\u200b",
    "\u0301mark",
    "a\ufe0f",
    "花".repeat(84),
  ])
    expect(pagePath.safeParse(bad).success).toBe(false);
  for (const bad of [
    "%",
    "%FF",
    "%C0%AE",
    "%2F",
    "a%5Cb",
    "a%252Fb",
    "%5Ffiles",
    "%61",
    "%C3%A9%2Fhi",
  ])
    expect(readPath(bad)).toBeNull();
  expect(slugSegment.safeParse("花/茶").success).toBe(false);
  expect(suggestPath("  L’été — à Łódź!")).toBe("l-été-à-łódź");
  expect(suggestPath("Straße & Łódź, 東京", true)).toBe("strasse-lodz-東京");
});
it("rejects renamed files, malformed MP4 boxes and external URLs for hosted clips", () => {
  for (const bytes of [
    Buffer.from("<script>"),
    Buffer.alloc(0),
    Buffer.from("000000106674797069736f6d00000000000001006d646174", "hex"),
    Buffer.from("000000106674797069736f6d00000000000000096d64617400", "hex"),
  ])
    expect(() => checkClip(bytes)).toThrow();
  const shape = fields.parse([{ type: "clip", label: "Clip", required: true }]);
  for (const value of [
    "https://example.org/file.mp4",
    "a".repeat(64) + ".pdf",
    "../movie.mp4",
  ])
    expect(() => parseItem(shape, [value])).toThrow();
});
it("supports seeking without sending partial bytes on a subsequent full request", async () => {
  const bytes = new TextEncoder().encode("abcdef");
  const get = (range?: string) => clipResponse(bytes, new Headers(), range);
  expect(await get("bytes=-2").text()).toBe("ef");
  expect(await get("bytes=1-").text()).toBe("bcdef");
  expect(get("bytes=1-100").headers.get("Content-Range")).toBe("bytes 1-5/6");
  expect(get("bytes=6-").status).toBe(416);
  expect(get("bytes=2-1").status).toBe(416);
  expect(await get().text()).toBe("abcdef");
});

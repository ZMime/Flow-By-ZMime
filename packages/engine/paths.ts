import { z } from "zod";

// A segment starts with a letter or number. Combining marks may follow it.
export const segmentPattern = String.raw`[\p{L}\p{Nd}][\p{L}\p{Nd}\p{M}]*(?:-[\p{L}\p{Nd}][\p{L}\p{Nd}\p{M}]*)*`;
export const pathPattern = segmentPattern + "(?:/" + segmentPattern + ")*";
const segment = new RegExp("^" + segmentPattern + "$", "u");
export const slugSegment = z.string().max(120).regex(segment).refine(canonical);
function canonical(value: string) {
  return (
    value === value.toLowerCase().normalize("NFC") &&
    !/\p{Default_Ignorable_Code_Point}/u.test(value) &&
    new TextEncoder().encode(value).length <= 250
  );
}
export const pagePath = z
  .string()
  .max(160)
  .refine(
    (value) =>
      !value ||
      value.split("/").every((part) => segment.test(part) && canonical(part)),
    "Use lowercase letters, numbers and hyphens in each part of the address.",
  );

// Leave internal routes and filenames untouched. Never decode separators or
// double-encoded bytes into a different namespace.
export function readPath(raw: string) {
  if (!raw.includes("%")) return raw;
  if (raw.length > 160 * 9 || /%[0-7]/i.test(raw)) return null;
  try {
    const decoded = decodeURIComponent(raw);
    return pagePath.safeParse(decoded).success ? decoded : null;
  } catch {
    return null;
  }
}

export function suggestPath(title: string, latin = false) {
  let text = title.toLowerCase().normalize("NFC");
  if (latin) {
    const replacements: Record<string, string> = {
      ß: "ss",
      æ: "ae",
      œ: "oe",
      ø: "o",
      ł: "l",
      đ: "d",
      ð: "d",
      þ: "th",
    };
    text = text
      .replace(/[ßæœøłđðþ]/g, (letter) => replacements[letter])
      .normalize("NFD")
      .replace(/([a-z])\p{M}+/gu, "$1")
      .normalize("NFC");
  }
  return (
    text
      .replace(/\p{Default_Ignorable_Code_Point}/gu, "")
      .match(/[\p{L}\p{Nd}][\p{L}\p{Nd}\p{M}]*/gu)
      ?.join("-") ?? ""
  );
}

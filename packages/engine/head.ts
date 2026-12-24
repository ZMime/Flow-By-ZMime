import { z } from "zod";
const text = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .regex(/^[^"<>\r\n]+$/);
export const headTags = z.strictObject({
  "application-name": text.optional(),
  author: text.optional(),
  "theme-color": z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  "color-scheme": z
    .enum(["light", "dark", "light dark", "dark light"])
    .optional(),
});
export type HeadTags = z.infer<typeof headTags>;
export function parseHead(source: string) {
  if (source.length > 1024) return;
  const tags: Record<string, string> = {};
  for (const line of source.split("\n")) {
    if (!line.trim()) continue;
    const match = /^<meta name="([a-z-]+)" content="([^"]+)">$/.exec(
      line.trim(),
    );
    if (!match || Object.hasOwn(tags, match[1])) return;
    tags[match[1]] = match[2];
  }
  const result = headTags.safeParse(tags);
  return result.success ? result.data : undefined;
}

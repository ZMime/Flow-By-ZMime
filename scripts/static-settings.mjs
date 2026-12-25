import { z } from "zod";

const snippet = z.string().max(64000).default("");
const project = z.strictObject({
  schema: z.literal(1),
  entries: z
    .array(
      z.strictObject({
        path: z.string().min(1).max(512),
        head: snippet,
        body: snippet,
        css: snippet,
        javascript: snippet,
      }),
    )
    .max(256),
});
const limit = 256000;
export function parseProject(raw, paths) {
  if (new TextEncoder().encode(raw).length > limit)
    throw Error("Keep the settings file under 256 KB.");
  const data = project.parse(JSON.parse(raw));
  const seen = new Set();
  for (const entry of data.entries) {
    if (seen.has(entry.path)) throw Error("Duplicate scope in settings.");
    if (entry.path !== "*" && paths && !paths.includes(entry.path))
      throw Error("Unavailable page in settings: " + entry.path);
    seen.add(entry.path);
  }
  return data.entries;
}

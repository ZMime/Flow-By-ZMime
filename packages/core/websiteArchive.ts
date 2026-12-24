import { unzipSync } from "fflate";
import { z } from "zod";
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const file = z.object({
  path: z.string(),
  bytes: z.int().nonnegative(),
  sha256: sha,
});
const manifest = z.object({
  format: z.literal("flow-website"),
  version: z.literal(1),
  site: z.uuid(),
  activeRelease: z.uuid().nullable(),
  includesSubmissions: z.boolean(),
  files: z.array(file).max(99),
});
const history = z.object({
  releases: z
    .array(
      z.object({
        id: z.uuid(),
        files: z.int().positive(),
        manifest: z.string(),
      }),
    )
    .max(50),
  backups: z
    .array(z.object({ id: z.uuid(), bytes: z.int().positive(), checksum: sha }))
    .max(96),
  submissions: z.array(z.unknown()).optional(),
});
const list = z.object({ files: z.array(z.object({ hash: sha })).max(96) });
const pathPattern =
  /^(?:(?:site|history|index|analytics)\.json|objects\/[a-f0-9]{64}|backups\/[a-f0-9-]{36}\.json)$/;
export const zipLimit = 16100000;
export async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice());
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function readWebsiteArchive(bytes: Uint8Array) {
  const invalid = (): never => {
    throw Error(
      "Website ZIP verification failed. Download an original Flow website ZIP and try again.",
    );
  };
  try {
    if (bytes.length > zipLimit) invalid();
    let remaining = zipLimit;
    const names = new Set<string>();
    // Flow ZIPs use stored entries only. Bound all work before extraction,
    // including duplicated ranges pointing to the same source bytes.
    const entries = unzipSync(bytes, {
      filter: (e) => {
        remaining -= e.size;
        if (
          e.compression !== 0 ||
          e.size !== e.originalSize ||
          remaining < 0 ||
          names.size >= 100 ||
          names.has(e.name) ||
          !pathPattern.test(e.name)
        )
          invalid();
        names.add(e.name);
        return true;
      },
    });
    const json = (path: string) =>
      JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(entries[path]),
      ) as unknown;
    const index = manifest.parse(json("index.json"));
    const expected = new Map(index.files.map((item) => [item.path, item]));
    if (
      expected.size !== index.files.length ||
      expected.size + 1 !== names.size ||
      expected.has("index.json") ||
      !expected.has("site.json") ||
      !expected.has("history.json")
    )
      invalid();
    for (const item of index.files) {
      if (
        !names.has(item.path) ||
        entries[item.path].length !== item.bytes ||
        (await sha256(entries[item.path])) !== item.sha256
      )
        invalid();
    }
    if (entries["site.json"].length > 8000000) invalid();
    const data = json("site.json");
    if (z.object({ source: z.uuid() }).parse(data).source !== index.site)
      invalid();
    const info = history.parse(json("history.json"));
    if (
      index.includesSubmissions !== !!info.submissions ||
      (index.activeRelease &&
        !info.releases.some((r) => r.id === index.activeRelease))
    )
      invalid();
    const referenced = new Set(["site.json", "history.json"]);
    if (names.has("analytics.json")) referenced.add("analytics.json");
    for (const release of info.releases) {
      const { files } = list.parse(JSON.parse(release.manifest));
      if (files.length !== release.files) invalid();
      for (const f of files) {
        const path = "objects/" + f.hash;
        if (expected.get(path)?.sha256 !== f.hash) invalid();
        referenced.add(path);
      }
    }
    for (const b of info.backups) {
      const path = "backups/" + b.id + ".json";
      const f = expected.get(path);
      if (
        f?.sha256 !== b.checksum ||
        f?.bytes !== b.bytes ||
        z.object({ source: z.uuid() }).parse(json(path)).source !== index.site
      )
        invalid();
      referenced.add(path);
    }
    if (referenced.size !== expected.size) invalid();
    return {
      data,
      releases: info.releases.length,
      backups: info.backups.length,
    };
  } catch {
    return invalid();
  }
}

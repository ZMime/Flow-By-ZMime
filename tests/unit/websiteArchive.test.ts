import { expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import {
  readWebsiteArchive,
  sha256,
  zipLimit,
} from "../../packages/core/websiteArchive";

const site = crypto.randomUUID();
const encode = (data: unknown) => strToU8(JSON.stringify(data));
async function make(
  options: {
    history?: object;
    extra?: Record<string, Uint8Array>;
    index?: object;
    source?: string;
    compressed?: boolean;
  } = {},
) {
  const entries: Record<string, Uint8Array> = {
    "site.json": encode({ source: options.source ?? site }),
    "history.json": encode({ releases: [], backups: [], ...options.history }),
    ...options.extra,
  };
  const files = await Promise.all(
    Object.entries(entries).map(async ([path, bytes]) => ({
      path,
      bytes: bytes.length,
      sha256: await sha256(bytes),
    })),
  );
  entries["index.json"] = encode({
    format: "flow-website",
    version: 1,
    site,
    activeRelease: null,
    includesSubmissions: false,
    files,
    ...options.index,
  });
  return zipSync(entries, { level: options.compressed ? 6 : 0 });
}
const rejected = async (file: Promise<Uint8Array>) =>
  expect(readWebsiteArchive(await file)).rejects.toThrow(
    "ZIP verification failed",
  );
it("rejects compressed, oversized and unexpected ZIP entries", async () => {
  await expect(readWebsiteArchive(await make())).resolves.toMatchObject({
    data: { source: site },
    backups: 0,
    releases: 0,
  });
  await rejected(make({ compressed: true }));
  await rejected(make({ extra: { "../site.json": encode({}) } }));
  await rejected(Promise.resolve(new Uint8Array(zipLimit + 1)));
  await rejected(
    make({
      extra: Object.fromEntries(
        Array.from({ length: 100 }, (_, i) => [
          "objects/" + String(i).padStart(64, "0"),
          encode(i),
        ]),
      ),
    }),
  );
});
it("rejects a different site, an undeclared inbox and a missing active release even with matching file digests", async () => {
  await rejected(make({ source: crypto.randomUUID() }));
  await rejected(make({ history: { submissions: [] } }));
  await rejected(make({ index: { activeRelease: crypto.randomUUID() } }));
});
it("checks each embedded backup belongs to the exported website", async () => {
  const id = crypto.randomUUID();
  const copy = encode({ source: crypto.randomUUID() });
  await rejected(
    make({
      history: {
        backups: [{ id, bytes: copy.length, checksum: await sha256(copy) }],
      },
      extra: { ["backups/" + id + ".json"]: copy },
    }),
  );
});
it("verifies the release references the actual bytes under its content address", async () => {
  const hash = "a".repeat(64);
  const history = {
    releases: [
      {
        id: crypto.randomUUID(),
        files: 1,
        manifest: JSON.stringify({ files: [{ hash }] }),
      },
    ],
  };
  await rejected(make({ history }));
  await rejected(
    make({ history, extra: { ["objects/" + hash]: encode("changed") } }),
  );
  await rejected(
    make({ extra: { ["objects/" + hash]: encode("unreferenced") } }),
  );
});

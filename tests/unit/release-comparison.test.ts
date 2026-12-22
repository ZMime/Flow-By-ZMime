import { expect, it } from "vitest";
import { compareManifests, type Manifest } from "../../apps/worker/releases";
const original: Manifest = {
  shared: "first",
  pages: [{ title: "Page", id: "a", version: 2, slug: "old" }],
  routes: [{ from: "older", to: "old", status: 301 }],
  files: [
    { key: "old", hash: "1" },
    { key: "feed.xml", hash: "2" },
  ],
};
it("compares immutable file hashes, redirect destinations and page revisions in either direction", () => {
  const updated: Manifest = {
    shared: "second",
    pages: [{ ...original.pages[0], version: 3, slug: "new" }],
    routes: [{ from: "older", to: "new", status: 302 }],
    files: [
      { key: "new", hash: "2" },
      { key: "feed.xml", hash: "3" },
    ],
  };
  expect(compareManifests(original, original)).toEqual([]);
  expect(compareManifests(original, updated).map((x) => x.change)).toEqual([
    "Updated from v2 to v3",
    "Site settings, design, extensions or collection values changed",
    "301 /old → 302 /new",
    "File added",
    "File changed",
    "File removed",
  ]);
  expect(compareManifests(updated, original)[0].change).toBe(
    "Updated from v3 to v2",
  );
});

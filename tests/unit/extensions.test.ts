import { it, expect } from "vitest";
import {
  applyExtension,
  manifest,
  presetBlocks,
} from "../../packages/sdk/extensions";
import { doc } from "../../packages/engine";
const candidate = {
  id: "hero",
  name: "Feature",
  api: 1,
  version: 1,
  permissions: ["designer.preset"],
  preset: { heading: "Feature", text: "New item", style: { padding: 30 } },
};
it("rejects unknown API versions, hidden capabilities and unsafe styles", () => {
  for (const item of [
    { api: 2 },
    { permissions: ["seo.review"] },
    { permissions: ["designer.preset", "network"] },
    {
      preset: {
        ...candidate.preset,
        style: { backgroundImage: "url(example)" },
      },
    },
  ])
    expect(manifest.safeParse({ ...candidate, ...item }).success).toBe(false);
});
it("installs disabled, rejects downgrades and keeps inserted content on removal", () => {
  const m = manifest.parse(candidate);
  const install = { action: "install" as const, manifest: m };
  const data = applyExtension({ items: [], version: 0 }, install);
  expect(data.items[0].enabled).toBe(false);
  expect(() => applyExtension(data, install)).toThrow();
  const enabled = applyExtension(data, { action: "enable", id: m.id });
  const blocks = presetBlocks(enabled.items[0].manifest.preset!);
  expect(
    applyExtension(enabled, { action: "remove", id: m.id }).items,
  ).toHaveLength(0);
  expect(
    doc.parse({ schema: 1, description: "", noindex: false, blocks }).blocks[1]
      .text,
  ).toBe("Feature");
});

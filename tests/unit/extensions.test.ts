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

import {
  componentBlocks,
  publicationIssues,
} from "../../packages/sdk/extensions";
import { fields, parseItem } from "../../apps/worker/content";
import { readRecords } from "../../packages/core/records";
it("creates independent component trees and enforces opt-in release checks", () => {
  const m = manifest.parse({
    api: 1,
    id: "cards",
    version: 1,
    name: "Cards",
    permissions: ["designer.component", "publish.check", "mcp.review"],
    component: {
      container: "aside",
      style: { padding: 8 },
      children: [{ tag: "p", text: "Hello" }],
    },
    publish: { rule: "heading", mode: "block" },
    mcp: "review",
  });
  const blocks = componentBlocks(m.component!);
  expect(blocks[1].parent).toBe(blocks[0].id);
  expect(componentBlocks(m.component!)[0].id).not.toBe(blocks[0].id);
  const page = {
    title: "Home",
    slug: "",
    kind: "page" as const,
    document: doc.parse({ schema: 1, blocks, description: "", noindex: false }),
  };
  const registry = { version: 2, items: [{ enabled: true, manifest: m }] };
  expect(publicationIssues(registry, page)[0].blocking).toBe(true);
  registry.items[0].enabled = false;
  expect(publicationIssues(registry, page)).toEqual([]);
  expect(manifest.safeParse({ ...m, publish: undefined }).success).toBe(false);
  expect(
    manifest.safeParse({
      ...m,
      component: {
        ...m.component,
        children: [{ tag: "script", text: "alert()" }],
      },
    }).success,
  ).toBe(false);
});
it("pins choice options in the collection schema across item writes and imports", () => {
  const options = ["Gold", "Silver"];
  const field = { label: "Plan", type: "choice", required: true, options };
  const schema = fields.parse([field]);
  expect(parseItem(schema, ["Gold"])).toEqual(["Gold"]);
  expect(() => parseItem(schema, ["Other"])).toThrow();
  expect(readRecords("Plan\nSilver", schema)).toEqual([["Silver"]]);
  expect(() => readRecords("Plan\nCopper", schema)).toThrow();
  expect(
    fields.safeParse([{ ...field, options: ["Gold", "Gold"] }]).success,
  ).toBe(false);
  expect(fields.safeParse([{ ...field, type: "number" }]).success).toBe(false);
});

it("validates calendar minutes, colors, video links, structured text and slugs", () => {
  const schema = fields.parse(
    ["datetime-local", "color", "video", "json", "slug"].map((type) => ({
      type,
      label: type,
      required: true,
    })),
  );
  const valid = [
    "2028-02-29T22:30",
    "#ABCdef",
    "https://example.org/demo.mp4",
    '{"value":1}',
    "my-story",
  ];
  expect(parseItem(schema, valid)).toEqual(valid);
  for (const [i, bad] of [
    "2027-02-29T22:30",
    "#ccc",
    "javascript:void(0)",
    "{",
    "../page",
  ].entries()) {
    const row = [...valid];
    row[i] = bad;
    expect(() => parseItem(schema, row)).toThrow();
  }
  expect(() =>
    parseItem(schema, ["2028-02-29T22:30Z", ...valid.slice(1)]),
  ).toThrow();
});
it("keeps optional multi-select cells distinct from missing or invalid choices", () => {
  const schema = fields.parse([
    {
      label: "Teams",
      type: "multiple",
      options: ["Red", "Blue"],
      required: false,
    },
  ]);
  expect(parseItem(schema, [null])).toEqual([null]);
  const [row] = readRecords('Teams\n"[""Red"",""Blue""]"', schema);
  expect(parseItem(schema, row)).toEqual(['["Red","Blue"]']);
  for (const bad of ["[]", '["Red","Red"]', '["Green"]', "bad", "1"])
    expect(() => parseItem(schema, [bad])).toThrow();
});

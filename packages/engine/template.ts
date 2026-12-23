import { z } from "zod";
import { name } from "../core";
import { block, doc } from "./index";
import { instantiate } from "./design";

const portable = z.strictObject({
  format: z.literal("flow-layout"),
  schema: z.literal(1),
  title: name,
  revision: z.number().int().min(1).max(999999),
  blocks: z.array(block).min(1).max(150),
});
export function layout(input: unknown) {
  const result = portable.safeParse(input);
  if (!result.success)
    throw Error(
      "Choose a Flow layout file with a title, revision and editable blocks.",
    );
  const { blocks } = result.data;
  if (
    !doc.safeParse({ schema: 1, blocks, description: "", noindex: false })
      .success
  )
    throw Error("The layout contains an invalid element tree.");
  if (
    blocks.some(
      (b) =>
        b.fontFile ||
        b.download ||
        b.clip ||
        b.instance ||
        b.classes?.length ||
        b.image ||
        b.binding ||
        b.tag === "collection",
    )
  )
    throw Error(
      "Remove site-specific images, classes, components and collections before sharing a layout.",
    );
  if (new TextEncoder().encode(JSON.stringify(result.data)).length > 200000)
    throw Error("Keep layouts below 200 KB.");
  return result.data;
}
export function copyLayout(input: unknown) {
  return instantiate(layout(input).blocks, null);
}

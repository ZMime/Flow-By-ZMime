import { it, expect } from "vitest";
import { checkWave } from "../../apps/worker/clips";
import { wave } from "../wave";
import { draft, element } from "../../packages/engine";
import { render } from "../../packages/engine/render";
it("requires complete PCM headers, aligned samples and consistent rates", () => {
  expect(() => checkWave(wave())).not.toThrow();
  for (const offset of [0, 4, 8, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40]) {
    const bytes = wave();
    bytes[offset] = 255;
    expect(() => checkWave(bytes)).toThrow();
  }
  expect(() => checkWave(wave().subarray(0, 42))).toThrow();
});
it("keeps typed media and rectangular data in their own elements", () => {
  const page = (...blocks: ReturnType<typeof element>[]) => ({
    title: "Prices",
    kind: "page",
    slug: "rates",
    document: { schema: 1, description: "", noindex: false, blocks },
  });
  const table = element("table", "Rates <2027>");
  const audio = {
    ...element("audio", "Recording"),
    clip: "a".repeat(64) + ".wav",
  };
  for (const b of [
    { ...table, cells: [["One"], ["a", "b"]] },
    { ...table, cells: [["One"]] },
    { ...table, tag: "p" },
    { ...audio, tag: "video" },
    { ...audio, clip: "a".repeat(64) + ".mp4" },
  ]) {
    expect(draft.safeParse(page(b as typeof table)).success).toBe(false);
  }
  const html = render(
    draft.parse(
      page(
        audio,
        table,
        element("ol", "Learn\n\n<Review>"),
        element("ul", "Note"),
      ),
    ),
    "en",
    "/",
    "/",
    [],
  );
  expect(html).toContain("<audio controls");
  expect(html).toContain("<caption>Rates &lt;2027&gt;</caption>");
  expect(html).toContain("<li>Learn</li><li>&lt;Review&gt;</li></ol>");
  expect(html).toContain("<li>Note</li></ul>");
});

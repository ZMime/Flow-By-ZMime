import { z } from "zod";
import type { Block } from "./index";
export const triggers = ["load", "hover", "view", "scroll"] as const;
export const effects = [
  "rise",
  "fade",
  "slide",
  "zoom",
  "tilt",
  "lift",
] as const;
export const point = z.strictObject({
  at: z.number().int().min(1).max(99),
  x: z.number().int().min(-200).max(200),
  y: z.number().int().min(-200).max(200),
  scale: z.number().int().min(50).max(150),
  rotate: z.number().int().min(-90).max(90),
  opacity: z.number().int().min(25).max(100),
});
export type Point = z.infer<typeof point>;
export const motion = z
  .strictObject({
    trigger: z.enum(triggers),
    points: z
      .array(point)
      .max(5)
      .refine((points) => points.every((p, i) => !i || p.at > points[i - 1].at))
      .optional(),
    effect: z.enum(effects),
    duration: z.number().int().min(100).max(3000),
    delay: z.number().int().min(0).max(3000),
    easing: z.enum(["linear", "ease", "ease-in", "ease-out", "ease-in-out"]),
    start: z.number().int().min(0).max(90),
    end: z.number().int().min(10).max(100),
  })
  .refine((x) => x.end > x.start);
export type Motion = z.infer<typeof motion>;
export const defaultMotion: Motion = {
  trigger: "load",
  effect: "rise",
  duration: 500,
  delay: 0,
  easing: "ease-out",
  start: 0,
  end: 40,
};
const poses = {
  rise: "translateY(24px)",
  fade: "none",
  slide: "translateX(-24px)",
  zoom: "scale(.9)",
  tilt: "rotate(-4deg)",
  lift: "translateY(-6px)",
};
export function motionCSS(blocks: Block[]) {
  const frames = new Set<string>();
  const rules =
    blocks
      .filter((b) => b.tag === "a" && b.motion)
      .map((b) => ":where(#b" + b.id + "){display:inline-block}")
      .join("") +
    blocks
      .map((b) => {
        const m = b.motion;
        if (!m) return "";
        const { effect, trigger, duration, delay, easing, start, end } = m;
        const target = "#b" + b.id,
          pose = poses[effect];
        const steps =
          m.points
            ?.map(
              (p) =>
                p.at +
                "%{transform:translate(" +
                p.x +
                "px," +
                p.y +
                "px) scale(" +
                p.scale / 100 +
                ") rotate(" +
                p.rotate +
                "deg);opacity:" +
                p.opacity / 100 +
                "}",
            )
            .join("") ?? "";
        const name =
          "flow-" + trigger + "-" + effect + (steps ? "-" + b.id : "");
        if (trigger === "hover") {
          const transform = effect === "zoom" ? "scale(1.05)" : pose;
          if (steps) {
            frames.add(
              "@keyframes " +
                name +
                "{from{transform:none;opacity:1}" +
                steps +
                "to{transform:" +
                transform +
                ";opacity:" +
                (effect === "fade" ? ".78" : "1") +
                "}}",
            );
            return (
              target +
              ":is(:hover,:focus-visible,:focus-within){animation:" +
              name +
              " " +
              duration +
              "ms " +
              easing +
              " " +
              delay +
              "ms both}"
            );
          }
          const transition = duration + "ms " + easing + " " + delay + "ms";
          return (
            target +
            "{transition:transform " +
            transition +
            ",opacity " +
            transition +
            "}" +
            target +
            ":is(:hover,:focus-visible,:focus-within){transform:" +
            transform +
            ";opacity:" +
            (effect === "fade" ? ".78" : "1") +
            "}"
          );
        }

        frames.add(
          "@keyframes " +
            name +
            "{from{transform:" +
            pose +
            ";opacity:" +
            (trigger === "scroll" ? ".82" : effect === "fade" ? "0" : ".45") +
            "}" +
            steps +
            "to{transform:none;opacity:1}}",
        );
        if (trigger === "load")
          return (
            target +
            "{animation:" +
            name +
            " " +
            duration +
            "ms " +
            easing +
            " " +
            delay +
            "ms backwards}"
          );
        const timeline = trigger === "view" ? "view()" : "scroll(root)";
        const range = trigger === "view" ? "entry " : "";
        return (
          "@supports (animation-timeline:" +
          timeline +
          ") and (animation-range:entry 0% entry 40%){" +
          target +
          "{animation:" +
          name +
          " auto " +
          easing +
          " both;animation-timeline:" +
          timeline +
          ";animation-range:" +
          range +
          start +
          "% " +
          range +
          end +
          "%}}"
        );
      })
      .join("");
  return rules
    ? "@media(prefers-reduced-motion:no-preference){" +
        Array.from(frames).join("") +
        rules +
        "}"
    : "";
}

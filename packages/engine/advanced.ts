import { z } from "zod";
const scalar = String.raw`(?:0|[1-9]\d{0,3})(?:\.\d{1,3})?`;
const unit = scalar + "(?:px|rem|em|%|vw|vh|dvh|ch)";
const simple = new RegExp("^" + unit + "$");
const expression = new RegExp(
  "^(?:calc\\(" +
    unit +
    " [+-] " +
    unit +
    "\\)|clamp\\(" +
    unit +
    ", ?" +
    unit +
    ", ?" +
    unit +
    "\\))$",
);
const property = "--flow-[a-z][a-z0-9-]{0,31}";
const reference = new RegExp("^var\\(" + property + "(?:, ?" + unit + ")?\\)$");
export const dimension = z.union([
  z.string().max(90).regex(reference),
  z.enum(["auto", "min-content", "max-content", "fit-content"]),
  z.string().max(80).regex(simple),
  z.string().max(80).regex(expression),
]);
export const states = [
  "first-child",
  "last-child",
  "visited",
  "hover",
  "focus",
  "focus-visible",
  "active",
  "disabled",
  "before",
  "after",
] as const;
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const decoration = z.enum(["none", "underline", "overline", "line-through"]);
const paint = z
  .strictObject({
    color,
    backgroundColor: color,
    borderColor: color,
    textDecoration: decoration,
  })
  .partial();
export type Paint = z.infer<typeof paint>;
export const dimensions = [
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxHeight",
] as const;
export const enums = {
  position: ["static", "relative", "absolute", "sticky", "fixed"],
  overflow: ["visible", "hidden", "clip", "scroll", "auto"],
  flexWrap: ["nowrap", "wrap", "wrap-reverse"],
  borderStyle: ["none", "solid", "dashed", "dotted", "double"],
  aspectRatio: ["auto", "1 / 1", "4 / 3", "3 / 2", "16 / 9", "9 / 16", "2 / 3"],
  objectFit: ["contain", "cover", "fill", "none", "scale-down"],
  textDecoration: decoration.options,
  containerType: ["normal", "inline-size"],
} as const;
export const numeric = {
  top: [-2400, 2400],
  right: [-2400, 2400],
  bottom: [-2400, 2400],
  left: [-2400, 2400],
  zIndex: [-10, 999],
  borderWidth: [0, 32],
  letterSpacing: [-5, 32, 0.1],
  lineHeight: [0.8, 4, 0.05],
  opacity: [0, 1, 0.01],
  rotation: [-180, 180],
  scalePercent: [25, 300],
  blur: [0, 20],
  transitionMs: [0, 3000],
  compactAt: [120, 2000],
} as const;
const range = (k: keyof typeof numeric) => {
  const [min, max, step] = numeric[k];
  const n = z.number().min(min).max(max);
  return step ? n : n.int();
};
export const properties = z
  .record(
    z.string().regex(new RegExp("^" + property + "$")),
    z.string().max(80).regex(simple),
  )
  .refine((map) => Object.keys(map).length <= 12);
export const advanced = {
  properties,
  width: dimension,
  height: dimension,
  minWidth: dimension,
  minHeight: dimension,
  maxHeight: dimension,
  top: range("top"),
  right: range("right"),
  bottom: range("bottom"),
  left: range("left"),
  zIndex: range("zIndex"),
  borderWidth: range("borderWidth"),
  borderColor: color,
  borderStyle: z.enum(enums.borderStyle),
  position: z.enum(enums.position),
  flexWrap: z.enum(enums.flexWrap),
  overflow: z.enum(enums.overflow),
  textDecoration: decoration,
  objectFit: z.enum(enums.objectFit),
  aspectRatio: z.enum(enums.aspectRatio),
  containerType: z.enum(enums.containerType),
  compactAt: range("compactAt"),
  letterSpacing: range("letterSpacing"),
  lineHeight: range("lineHeight"),
  opacity: range("opacity"),
  rotation: range("rotation"),
  scalePercent: range("scalePercent"),
  blur: range("blur"),
  transitionMs: range("transitionMs"),
  gradient: z
    .string()
    .regex(
      /^linear-gradient\((?:0|45|90|135|180|225|270|315)deg, ?#[a-fA-F0-9]{6}, ?#[a-fA-F0-9]{6}\)$/,
    ),
  states: z.partialRecord(z.enum(states), paint),
};

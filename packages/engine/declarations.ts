import { style, type Style } from "./index";
import { dimensions, enums } from "./advanced";

const pixels = new Set([
  "padding",
  "margin",
  "fontSize",
  "gap",
  "borderRadius",
  "borderWidth",
  "letterSpacing",
  "left",
  "right",
  "top",
  "bottom",
]);
const scalar = new Set(["opacity", "lineHeight", "zIndex"]);
const strings = new Set([
  ...dimensions,
  ...Object.keys(enums),
  "color",
  "backgroundColor",
  "borderColor",
  "display",
  "fontFamily",
  "fontWeight",
  "textAlign",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "gridTemplateColumns",
  "maxWidth",
]);
type Result = { rows: [string, string][]; error?: string; value?: Style };

// Convert to ordinary style data. Never send the source text to the canvas.
export function declarations(source: string): Result {
  const rows: [string, string][] = [];
  if (source.length > 4096)
    return { rows, error: "Use at most 4096 characters." };
  const changes: Record<string, string | number> = {};
  for (const part of source.split(";")) {
    if (!part.trim()) continue;
    const match = /^([a-z]+(?:-[a-z]+)*)\s*:\s*([^:;{}]+)$/i.exec(part.trim());
    if (!match)
      return {
        rows,
        error: "Enter property: value pairs separated by semicolons.",
      };
    const name = match[1].toLowerCase(),
      raw = match[2].trim();
    const key = name.replace(/-([a-z])/g, (_, letter: string) =>
      letter.toUpperCase(),
    );
    if (Object.hasOwn(changes, key))
      return { rows, error: "Repeated property: " + name };
    let value: string | number = raw;
    if (pixels.has(key)) {
      if (!/^(?:0|-?\d+(?:\.\d+)?px)$/.test(raw))
        return { rows, error: "Use pixels for " + name + "." };
      value = parseFloat(raw);
    } else if (scalar.has(key)) {
      if (!/^-?(?:\d+|\d*\.\d+)$/.test(raw))
        return { rows, error: "Use a number for " + name + "." };
      value = Number(raw);
    } else if (!strings.has(key))
      return { rows, error: "Unsupported property: " + name };
    if (!style.safeParse({ [key]: value }).success)
      return { rows, error: "Invalid value for " + name + "." };
    changes[key] = value;
    rows.push([name, raw]);
  }
  return rows.length ? { rows, value: style.parse(changes) } : { rows };
}

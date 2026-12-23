import { useState } from "react";
import { style, type Style } from "../../packages/engine";
import {
  dimensions,
  properties,
  enums,
  numeric,
  states,
  type Paint,
} from "../../packages/engine/advanced";

type Props = {
  value: Style;
  patch: (key: keyof Style, v: Style[keyof Style]) => void;
};
const label = (s: string) => s.replace(/[A-Z]/g, (c) => " " + c.toLowerCase());
export function AdvancedStyles({ value, patch }: Props) {
  const [current, select] = useState<(typeof states)[number]>("hover");
  const [error, warn] = useState("");
  const paint = value.states?.[current] ?? {};
  function change(k: keyof Paint, v?: string) {
    const next = { ...value.states };
    const modified = { ...paint, [k]: v };
    if (!v) delete modified[k];
    if (Object.keys(modified).length) next[current] = modified;
    else delete next[current];
    patch("states", Object.keys(next).length ? next : undefined);
  }
  function color(
    title: string,
    v: string | undefined,
    save: (v?: string) => void,
  ) {
    return (
      <label key={title}>
        {title}
        <input
          type="color"
          value={v ?? "#444444"}
          onChange={(e) => save(e.target.value)}
        />
        {v && (
          <button type="button" onClick={() => save()}>
            Clear
          </button>
        )}
      </label>
    );
  }
  function input(
    k: keyof Style,
    placeholder: string,
    range?: readonly number[],
  ) {
    const existing = value[k];
    return (
      <label key={k}>
        {label(k)}
        <input
          type={range ? "number" : "text"}
          key={k + String(existing)}
          defaultValue={typeof existing === "object" ? "" : existing}
          min={range?.[0]}
          max={range?.[1]}
          step={range?.[2] ?? 1}
          placeholder={placeholder}
          onBlur={(e) => {
            const raw = e.target.value.trim();
            const v =
              raw === ""
                ? undefined
                : range || (k === "maxWidth" && /^\d+$/.test(raw))
                  ? Number(raw)
                  : raw;
            if (
              e.target.validity.badInput ||
              !style.safeParse({ [k]: v }).success
            ) {
              warn(
                "Check " +
                  label(k) +
                  " · " +
                  (range ? range.slice(0, 2).join(" to ") : placeholder),
              );
              e.target.value = existing === undefined ? "" : String(existing);
              return;
            }
            warn("");
            patch(k, v);
          }}
        />
      </label>
    );
  }
  return (
    <>
      <details>
        <summary>Size and positioning</summary>
        <label>
          CSS custom properties
          <textarea
            key={JSON.stringify(value.properties)}
            rows={3}
            placeholder="--flow-card: 24rem"
            defaultValue={Object.entries(value.properties ?? {})
              .map(([key, v]) => key + ": " + v)
              .join("\n")}
            onBlur={(event) => {
              const lines = event.currentTarget.value
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean);
              const pairs = lines.map((line) =>
                line.split(":").map((s) => s.trim()),
              );
              const result = properties.safeParse(Object.fromEntries(pairs));
              if (
                !result.success ||
                pairs.some((pair) => pair.length !== 2) ||
                Object.keys(result.data).length !== pairs.length
              ) {
                warn(
                  "Use up to 12 unique names starting with --flow- and a dimension on each line.",
                );
                return;
              }
              warn("");
              patch("properties", pairs.length ? result.data : undefined);
            }}
          />
        </label>
        <small>
          One dimension per line, such as --flow-card: 24rem. Use
          var(--flow-card, 80%) in a size on this element or its children. Clear
          a line to remove it.
        </small>
        <p>
          Use 60%, 24rem, 80dvh, 36ch, auto, fit-content, calc(100% - 2rem) or
          clamp(12rem, 50vw, 40rem). Max width also accepts pixels as a number.
        </p>
        <div className="pair">
          {dimensions.map((k) => input(k, "e.g. 80%"))}
          {input("maxWidth", "e.g. 960 or 60rem")}
          {Object.entries(enums).map(([key, choices]) => (
            <label key={key}>
              {label(key)}
              <select
                value={String(value[key as keyof Style] ?? "")}
                onChange={(e) =>
                  patch(key as keyof Style, e.target.value || undefined)
                }
              >
                <option value="">Inherit</option>
                {choices.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p>
          Set container type to inline-size on a parent. Set compact at on a
          child grid or flex layout to stack it below that parent width in
          pixels.
        </p>
      </details>
      <details>
        <summary>Borders, type and effects</summary>
        <div className="pair">
          {(Object.keys(numeric) as (keyof typeof numeric)[]).map((k) =>
            input(k, "Inherit", numeric[k]),
          )}
          {color("Border color", value.borderColor, (v) =>
            patch("borderColor", v),
          )}
        </div>
        {input("gradient", "linear-gradient(90deg, #ffffff, #eae4ff)")}
        <p>
          Gradients use two hex colors and angles in 45° steps. Transitions
          respect reduced motion.
        </p>
      </details>
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Interaction states</summary>
        <label>
          Style state
          <select
            value={current}
            onChange={(e) => select(e.target.value as typeof current)}
          >
            {states.map((k) => (
              <option key={k} value={k}>
                {k}
                {value.states?.[k] ? " · styled" : ""}
              </option>
            ))}
          </select>
        </label>
        <div className="pair">
          {(["color", "backgroundColor", "borderColor"] as const).map((k) =>
            color("State " + label(k), paint[k], (v) => change(k, v)),
          )}
          <label>
            State decoration
            <select
              value={paint.textDecoration ?? ""}
              onChange={(e) => change("textDecoration", e.target.value)}
            >
              <option value="">Inherit</option>
              {enums.textDecoration.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <p>
          Use before and after to add a decorative rule. Visited colors apply to
          links. Test keyboard focus in preview.
        </p>
      </details>
    </>
  );
}

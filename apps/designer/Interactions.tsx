import type { Block } from "../../packages/engine";
import {
  defaultMotion,
  effects,
  triggers,
  type Motion,
} from "../../packages/engine/motion";
export function Interactions({
  block,
  update,
}: {
  block: Block;
  update: (v: Partial<Block>) => void;
}) {
  const m = block.motion;
  const set = (next: Partial<Motion>) =>
    update({ motion: { ...defaultMotion, ...m, ...next } });
  const range = m?.trigger === "view" || m?.trigger === "scroll";
  const slider = (
    label: string,
    key: "duration" | "delay" | "start" | "end",
    min: number,
    max: number,
  ) => (
    <label>
      {label} · {m![key]}
      {range ? "%" : " ms"}
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={range ? 1 : 50}
        value={m![key]}
        onChange={(e) => set({ [key]: Number(e.target.value) })}
      />
    </label>
  );
  return (
    <details>
      <summary>Interactions</summary>
      {block.tag === "details" && (
        <label>
          <input
            type="checkbox"
            checked={!!block.expanded}
            onChange={(e) => update({ expanded: e.target.checked })}
          />{" "}
          Open at first visit
        </label>
      )}
      <label>
        Trigger
        <select
          value={m?.trigger ?? ""}
          onChange={(e) =>
            e.target.value
              ? set({ trigger: e.target.value as Motion["trigger"] })
              : update({ motion: undefined })
          }
        >
          <option value="">None</option>
          {triggers.map((t, i) => (
            <option key={t} value={t}>
              {
                [
                  "Page load",
                  "Hover or focus",
                  "Enter viewport",
                  "Page scroll",
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
      {m && (
        <>
          <label>
            Effect
            <select
              value={m.effect}
              onChange={(e) =>
                set({ effect: e.target.value as Motion["effect"] })
              }
            >
              {effects.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </label>
          <label>
            Easing
            <select
              value={m.easing}
              onChange={(e) =>
                set({ easing: e.target.value as Motion["easing"] })
              }
            >
              {["linear", "ease", "ease-in", "ease-out", "ease-in-out"].map(
                (v) => (
                  <option key={v}>{v}</option>
                ),
              )}
            </select>
          </label>
          {range ? (
            <>
              {slider("Start", "start", 0, Math.min(90, m.end - 1))}
              {slider("End", "end", Math.max(10, m.start + 1), 100)}
            </>
          ) : (
            <>
              {slider("Duration", "duration", 100, 3000)}
              {slider("Delay", "delay", 0, 3000)}
            </>
          )}
          <small>Open Preview to play. Reduced motion disables effects.</small>
        </>
      )}
    </details>
  );
}

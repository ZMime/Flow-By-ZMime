import type { Block } from "../../packages/engine";
import {
  defaultMotion,
  effects,
  triggers,
  type Motion,
  type Point,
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
  const points = m?.points ?? [];
  const breaks = [0, ...points.map((p) => p.at), 100];
  const gaps = breaks.slice(1).map((n, i) => n - breaks[i]);
  const largest = gaps.indexOf(Math.max(...gaps));
  function add() {
    const next = points.slice();
    next.splice(largest, 0, {
      at: breaks[largest] + Math.floor(gaps[largest] / 2),
      x: 0,
      y: -8,
      scale: 100,
      rotate: 0,
      opacity: 100,
    });
    set({ points: next });
  }
  function adjust(
    i: number,
    key: keyof Point,
    name: string,
    min: number,
    max: number,
    unit: string,
  ) {
    const current = points[i][key];
    return (
      <label>
        {name} · {current}
        {unit}
        <input
          type="range"
          aria-label={name + " " + (i + 1)}
          min={min}
          max={max}
          value={current}
          onChange={(e) =>
            set({
              points: points.map((p, j) =>
                j === i ? { ...p, [key]: Number(e.target.value) } : p,
              ),
            })
          }
        />
      </label>
    );
  }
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
          <div className="motion-track" aria-label="Timeline">
            {breaks.map((n) => (
              <i key={n} style={{ left: n + "%" }} />
            ))}
          </div>
          {points.map((p, i) => (
            <details key={i} className="motion-point" open>
              <summary>
                Keyframe {i + 1} · {p.at}%
              </summary>
              {adjust(
                i,
                "at",
                "Position",
                breaks[i] + 1,
                breaks[i + 2] - 1,
                "%",
              )}
              {adjust(i, "x", "Horizontal", -200, 200, "px")}
              {adjust(i, "y", "Vertical", -200, 200, "px")}
              {adjust(i, "scale", "Scale", 50, 150, "%")}
              {adjust(i, "rotate", "Rotation", -90, 90, "°")}
              {adjust(i, "opacity", "Opacity", 25, 100, "%")}
              <button
                onClick={() =>
                  set({ points: points.filter((_, j) => i !== j) })
                }
              >
                Remove keyframe
              </button>
            </details>
          ))}
          <button onClick={add} disabled={points.length >= 5}>
            Add keyframe
          </button>
          <small>Open Preview to play. Reduced motion disables effects.</small>
        </>
      )}
    </details>
  );
}

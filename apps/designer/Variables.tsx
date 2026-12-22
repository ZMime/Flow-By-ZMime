import { useState } from "react";
import {
  variableKinds,
  type Variable,
  type Library,
} from "../../packages/engine/design";
import { Modal, Submit, useTask } from "../admin/ui";
export function Variables({
  library,
  save,
}: {
  library: Library;
  save: (lib: Library) => Promise<void>;
}) {
  const [current, edit] = useState<Variable>(),
    [kind, change] = useState<Variable["kind"]>("spacing");
  const { busy, error, run } = useTask();
  const items = library.variables ?? [];
  const start = (item: Variable) => {
    edit(item);
    change(item.kind);
  };
  return (
    <details>
      <summary>Design variables ({items.length})</summary>
      <p>Set values once and reference them from shared styles.</p>
      {items.map((v) => (
        <button type="button" key={v.id} onClick={() => start(v)}>
          {v.name} · {v.kind} · {v.value}px
        </button>
      ))}
      <button
        type="button"
        disabled={items.length >= 100}
        onClick={() =>
          start({
            name: "",
            id: crypto.randomUUID(),
            value: 16,
            kind: "spacing",
          })
        }
      >
        New variable
      </button>
      {current && (
        <Modal
          title={current.name ? "Edit variable" : "New variable"}
          close={() => edit(undefined)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const next: Variable = {
                id: current.id,
                name: String(form.get("label")).trim(),
                kind,
                value: Number(form.get("value")),
              };
              if (kind === "typography") {
                next.fontFamily = (form.get("family") ||
                  undefined) as Variable["fontFamily"];
                next.fontWeight = (form.get("weight") ||
                  undefined) as Variable["fontWeight"];
              }
              void run(async () => {
                await save({
                  ...library,
                  variables: current.name
                    ? items.map((v) => (v.id === next.id ? next : v))
                    : [...items, next],
                });
                edit(undefined);
              });
            }}
          >
            <label>
              Variable name
              <input
                name="label"
                required
                maxLength={80}
                defaultValue={current.name}
              />
            </label>
            <label>
              Variable type
              <select
                value={kind}
                disabled={!!current.name}
                onChange={(e) => change(e.target.value as Variable["kind"])}
              >
                {variableKinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <label>
              {kind === "typography"
                ? "Font size"
                : kind === "shadow"
                  ? "Shadow depth"
                  : "Distance"}{" "}
              in pixels
              <input
                name="value"
                required
                type="number"
                defaultValue={current.value}
                min={kind === "typography" ? 10 : 0}
                max={kind === "shadow" ? 48 : 240}
              />
            </label>
            {kind === "typography" && (
              <>
                <label>
                  Font family
                  <select name="family" defaultValue={current.fontFamily || ""}>
                    <option value="">Inherit</option>
                    {["system-ui", "Georgia", "serif", "monospace"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Font weight
                  <select name="weight" defaultValue={current.fontWeight || ""}>
                    <option value="">Inherit</option>
                    {[400, 500, 600, 700, 800].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {error}
            <Submit busy={busy}>Save variable</Submit>
          </form>
        </Modal>
      )}
    </details>
  );
}

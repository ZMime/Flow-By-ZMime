import { useState } from "react";
import { Modal, api, useTask, Submit } from "../admin/ui";
import {
  componentTree,
  editableText,
  instance,
  type Design,
  type Library,
} from "../../packages/engine/design";
import type { Block } from "../../packages/engine";
type Template = Library["components"][number];
const label = (block: Block, i: number) =>
  (block.tag === "img" ? "Alternate text" : block.tag) + " · " + (i + 1);
export function Linked({
  block,
  lib,
  update,
  detach,
}: {
  block: Block;
  lib: Library;
  update: (patch: Partial<Block>) => void;
  detach: () => void;
}) {
  const ref = block.instance!;
  const def = lib.components.find((c) => c.id === ref.component);
  if (!def)
    return <p role="alert">The component is unavailable. Check the library.</p>;
  const overrides = ref.overrides ?? {};
  const fields = def.blocks.filter(editableText);
  return (
    <>
      <h3>{def.name}</h3>
      <p>
        Linked to the site library. Changes here apply only to this instance.
      </p>
      {!!def.variants?.length && (
        <label>
          Component variant
          <select
            value={ref.variant ?? ""}
            onChange={(e) =>
              update({
                instance: { ...ref, variant: e.target.value || undefined },
              })
            }
          >
            <option value="">Default</option>
            {def.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {Object.entries(def.slots ?? {}).map(([id, name]) => (
        <label key={id}>
          {name}
          <select
            value={ref.slots?.[id] ?? ""}
            onChange={(e) => {
              const slots = { ...ref.slots };
              if (e.target.value) slots[id] = e.target.value;
              else delete slots[id];
              update({ instance: { ...ref, slots } });
            }}
          >
            <option value="">Original content</option>
            {lib.components
              .filter((c) => c.id !== def.id)
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
      ))}
      {fields.map((item, i) =>
        def.slots?.[item.id] && ref.slots?.[item.id] ? null : (
          <label key={item.id}>
            {def.properties?.[item.id] ?? label(item, i)}
            <textarea
              aria-label={
                "Override " + (def.properties?.[item.id] ?? label(item, i))
              }
              maxLength={20000}
              value={overrides[item.id] ?? item.text}
              onChange={(e) =>
                update({
                  instance: {
                    ...ref,
                    overrides: { ...overrides, [item.id]: e.target.value },
                  },
                })
              }
            />
          </label>
        ),
      )}
      {!!Object.keys(overrides).length && (
        <button
          onClick={() => update({ instance: { ...ref, overrides: undefined } })}
        >
          Reset text overrides
        </button>
      )}
      <button onClick={detach}>Detach instance</button>
    </>
  );
}
export function Components({
  base,
  design,
  block,
  blocks,
  insert,
  set,
}: {
  base: string;
  design: Design;
  block?: Block;
  blocks: Block[];
  insert: (list: Block[]) => void;
  set: (d: Design) => void;
}) {
  const [search, filter] = useState("");
  const [editing, E] = useState<Template>(),
    [versions, V] = useState<{ version: number; updated: number }[]>([]),
    [revision, R] = useState<number>(),
    [replace, P] = useState(false);
  const { busy, error, run } = useTask();
  const lib = design.data;
  const open = (t: Template) => {
    E(t);
    V([]);
    R(undefined);
    P(false);
  };
  return (
    <>
      {lib.components.length > 1 && (
        <label>
          Search components
          <input
            type="search"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
        </label>
      )}
      {lib.components
        .filter((t) =>
          t.name.toLowerCase().includes(search.trim().toLowerCase()),
        )
        .map((t) => (
          <div className="component-row" key={t.id}>
            <strong>{t.name}</strong>
            <div className="row">
              <button
                aria-label={"Link " + t.name}
                onClick={() => insert([instance(t.id)])}
              >
                Link
              </button>
              <button
                aria-label={"Insert " + t.name}
                onClick={() => insert(t.blocks)}
              >
                Copy
              </button>
              <button
                aria-label={"Edit component " + t.name}
                onClick={() => open(t)}
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      {editing && (
        <Modal title="Edit shared component" close={() => E(undefined)}>
          <form
            key={editing.id + ":" + revision + ":" + replace}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const next = {
                ...editing,
                ...(!replace
                  ? {
                      properties: Object.fromEntries(
                        editing.blocks
                          .filter((b) => f.get("property" + b.id))
                          .map((b) => [b.id, String(f.get("property" + b.id))]),
                      ),
                      slots: Object.fromEntries(
                        editing.blocks
                          .filter((b) => f.get("slot" + b.id))
                          .map((b) => [b.id, String(f.get("slot" + b.id))]),
                      ),
                      variants: (editing.variants ?? [])
                        .filter((v) => !f.has("remove" + v.id))
                        .concat(
                          f.get("variant")
                            ? [
                                {
                                  id: crypto.randomUUID(),
                                  name: String(f.get("variant")),
                                  style: {
                                    color: String(f.get("foreground")),
                                    backgroundColor: String(
                                      f.get("background"),
                                    ),
                                    padding: Number(f.get("padding")),
                                  },
                                },
                              ]
                            : [],
                        ),
                    }
                  : { properties: undefined, slots: undefined }),
                name: String(f.get("name")).trim(),
                blocks:
                  replace && block
                    ? componentTree(blocks, block)
                    : editing.blocks.map((b) =>
                        f.has(b.id) ? { ...b, text: String(f.get(b.id)) } : b,
                      ),
              };
              void run(async () => {
                const saved = await api<Design>(base + "design", {
                  version: design.version,
                  data: {
                    ...lib,
                    components: lib.components.map((t) =>
                      t.id === next.id ? next : t,
                    ),
                  },
                });
                set(saved);
                E(undefined);
              });
            }}
          >
            <p>
              Saving updates every linked draft. Publish separately after
              reviewing the changes.
            </p>
            <label>
              Component name
              <input
                required
                maxLength={80}
                name="name"
                defaultValue={editing.name}
              />
            </label>
            {!replace &&
              editing.blocks.filter(editableText).map((item, i) => (
                <label key={item.id}>
                  {"Default " + label(item, i)}
                  <textarea
                    name={item.id}
                    defaultValue={item.text}
                    maxLength={20000}
                  />
                </label>
              ))}
            {!replace && (
              <details>
                <summary>Properties, slots and variants</summary>
                <p>
                  Name an override or let an instance replace a leaf with
                  another linked component. Blank names disable these settings.
                </p>
                {editing.blocks.filter(editableText).map((b, i) => (
                  <fieldset key={b.id}>
                    <legend>{label(b, i)}</legend>
                    <label>
                      Property name
                      <input
                        name={"property" + b.id}
                        maxLength={80}
                        defaultValue={editing.properties?.[b.id]}
                      />
                    </label>
                    {b.parent &&
                      !editing.blocks.some((x) => x.parent === b.id) && (
                        <label>
                          Slot name
                          <input
                            name={"slot" + b.id}
                            maxLength={80}
                            defaultValue={editing.slots?.[b.id]}
                          />
                        </label>
                      )}
                  </fieldset>
                ))}
                {editing.variants?.map((v) => (
                  <label key={v.id}>
                    <input type="checkbox" name={"remove" + v.id} />
                    Remove {v.name} and revert instances to default
                  </label>
                ))}
                {(editing.variants?.length ?? 0) < 8 && (
                  <fieldset>
                    <legend>Add a variant</legend>
                    <label>
                      Variant name
                      <input name="variant" maxLength={80} />
                    </label>
                    <label>
                      Text color
                      <input
                        type="color"
                        name="foreground"
                        defaultValue="#ffffff"
                      />
                    </label>
                    <label>
                      Background color
                      <input
                        type="color"
                        name="background"
                        defaultValue="#241857"
                      />
                    </label>
                    <label>
                      Padding in pixels
                      <input
                        type="number"
                        name="padding"
                        min={0}
                        max={240}
                        defaultValue={32}
                      />
                    </label>
                  </fieldset>
                )}
              </details>
            )}
            {block && !block.instance && (
              <label>
                <input
                  type="checkbox"
                  checked={replace}
                  onChange={(e) => P(e.target.checked)}
                />{" "}
                Replace layout with selected subtree
              </label>
            )}
            {replace && (
              <p>
                Text overrides follow the original element IDs. Replacing the
                layout can hide overrides.
              </p>
            )}
            {revision && (
              <p>
                Reviewing library v{revision}. Save to restore only this
                component.
              </p>
            )}
            <button
              type="button"
              onClick={() =>
                run(async () => V(await api(base + "design/versions")))
              }
            >
              Library history
            </button>
            {versions.map((v) => (
              <button
                type="button"
                key={v.version}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const old = await api<Design>(
                      base + "design/versions/" + v.version,
                    );
                    const found = old.data.components.find(
                      (x) => x.id === editing.id,
                    );
                    if (!found)
                      throw Error(
                        "This component did not exist in that revision.",
                      );
                    E(found);
                    R(v.version);
                    P(false);
                  })
                }
              >
                Load library v{v.version} ·{" "}
                {new Date(v.updated).toLocaleString()}
              </button>
            ))}
            {error}
            <Submit busy={busy}>Save component</Submit>
          </form>
        </Modal>
      )}
    </>
  );
}

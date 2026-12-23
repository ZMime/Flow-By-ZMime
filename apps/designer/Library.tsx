import { Variables } from "./Variables";
import { variableSlots } from "../../packages/engine/design";
import { LibraryTransfer } from "./LibraryTransfer";
import { Components } from "./Components";
import { useState } from "react";
import { Modal, api, useTask, Submit } from "../admin/ui";
import type { Block } from "../../packages/engine";
import {
  componentTree,
  type Library,
  type Design,
  type Collection,
} from "../../packages/engine/design";

export function Binding({
  block,
  options,
  patch,
}: {
  block: Block;
  options: Collection[];
  patch: (b: Partial<Block>) => void;
}) {
  const [language, choose] = useState("");
  const value = block.binding;
  const source = options.find((c) => c.id === value?.collection);
  return (
    <>
      <label>
        Collection
        <select
          value={value?.collection ?? ""}
          onChange={(e) =>
            patch({
              binding: e.target.value
                ? { collection: e.target.value, fields: [0], limit: 5 }
                : undefined,
            })
          }
        >
          <option value="">Select collection</option>
          {options.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {!options.length && (
        <p>Create a collection in the website dashboard first.</p>
      )}
      {value && source && (
        <>
          <fieldset>
            <legend>Public fields</legend>
            {source.fields.map((field, n) => {
              const checked = value.fields.includes(n);
              return (
                <label key={n}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={
                      checked
                        ? value.fields.length === 1
                        : value.fields.length >= 6
                    }
                    onChange={() =>
                      patch({
                        binding: {
                          ...value,
                          translations: checked
                            ? value.translations?.filter((t) => t.field !== n)
                            : value.translations,
                          fields: checked
                            ? value.fields.filter((i) => i !== n)
                            : [...value.fields, n],
                        },
                      })
                    }
                  />
                  {field.label}
                </label>
              );
            })}
          </fieldset>
          {source.fields.length > 1 && (
            <details>
              <summary>
                Translate public fields ({value.translations?.length || 0})
              </summary>
              <p>
                Use a language code such as fr or fr-CA. Missing values fall
                back to the base language and then the default field. All mapped
                fields can become public.
              </p>
              <label>
                Collection language
                <input
                  value={language}
                  placeholder="fr-CA"
                  maxLength={5}
                  onChange={(e) => choose(e.target.value.trim())}
                />
              </label>
              {!!language && !/^[a-z]{2}(-[A-Z]{2})?$/.test(language) && (
                <p>
                  Use two lowercase letters and an optional uppercase region.
                </p>
              )}
              {[...new Set(value.translations?.map((t) => t.language))].map(
                (code) => (
                  <button key={code} type="button" onClick={() => choose(code)}>
                    {code}
                  </button>
                ),
              )}
              {/^[a-z]{2}(-[A-Z]{2})?$/.test(language) &&
                value.fields.map((field) => {
                  const other = (value.translations || []).filter(
                    (t) => t.field !== field || t.language !== language,
                  );
                  const current = value.translations?.find(
                    (t) => t.field === field && t.language === language,
                  );
                  return (
                    <label key={field}>
                      {source.fields[field]?.label} · {language}
                      <select
                        disabled={other.length >= 60}
                        value={current?.translated ?? ""}
                        onChange={(e) => {
                          const translations =
                            e.target.value === ""
                              ? other
                              : [
                                  ...other,
                                  {
                                    language,
                                    field,
                                    translated: Number(e.target.value),
                                  },
                                ];
                          patch({ binding: { ...value, translations } });
                        }}
                      >
                        <option value="">Use fallback</option>
                        {source.fields.map((f, i) =>
                          i === field ? null : (
                            <option key={i} value={i}>
                              {f.label}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  );
                })}
            </details>
          )}
          <label>
            Latest entries
            <select
              value={value.limit}
              onChange={(e) =>
                patch({ binding: { ...value, limit: Number(e.target.value) } })
              }
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <p>
            Only selected fields will appear on the published website. Check
            that they are safe to share.
          </p>
        </>
      )}
    </>
  );
}

type Props = {
  manager: boolean;
  base: string;
  design: Design;
  set: (d: Design) => void;
  block?: Block;
  blocks: Block[];
  insert: (blocks: Block[]) => void;
  patch: (b: Partial<Block>) => void;
};
export function LibraryPanel({
  manager,
  base,
  design,
  set,
  block,
  blocks,
  insert,
  patch,
}: Props) {
  const { run, busy, error } = useTask();
  const [dialog, show] = useState<
    "Color token" | "Shared style" | "Component"
  >();
  const [id, select] = useState("");
  const [usage, report] = useState<Record<string, number>>();
  const [copy, duplicate] = useState<Library["classes"][number]>();
  const lib = design.data;
  const token = lib.tokens.find((t) => t.id === id),
    style = lib.classes.find((s) => s.id === id);
  function open(key: typeof dialog, current = "") {
    select(current);
    show(key);
  }
  async function save(data: Library) {
    const result = await api<Design>(base + "design", {
      version: design.version,
      data,
    });
    set(result);
    show(undefined);
    duplicate(undefined);
    report(undefined);
  }
  return (
    <details className="library" open>
      <summary>Site library</summary>
      <p>
        Changes to the library are saved separately. Publish to update the live
        website.
      </p>
      <details>
        <summary>Global header and footer</summary>
        <p>
          Save a header or footer element as a component, then choose it here.
          Preview shows it on every authored page and post. Publish a full
          release to update visitors.
        </p>
        {(["header", "footer"] as const).map((key) => (
          <label key={key}>
            Global {key}
            <select
              disabled={busy}
              value={lib[key] ?? ""}
              onChange={(e) => {
                const chosen = e.target.value || undefined;
                void run(() => save({ ...lib, [key]: chosen }));
              }}
            >
              <option value="">None</option>
              {lib.components
                .filter((item) => item.blocks[0]?.tag === key)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </details>
      <h3>Colors</h3>
      {lib.tokens.map((t) => (
        <button key={t.id} onClick={() => open("Color token", t.id)}>
          <i style={{ background: t.color }} />
          {t.name}
        </button>
      ))}
      <button onClick={() => open("Color token")}>+ New color</button>
      <Variables library={lib} save={save} />
      <h3>Shared styles</h3>
      {lib.classes.length > 0 && (
        <button
          disabled={busy}
          onClick={() =>
            run(async () => report(await api(base + "design/style-usage")))
          }
        >
          Check style usage
        </button>
      )}
      {usage && (
        <p>
          Counts include saved pages, archived drafts and component definitions.
          Hiding unused styles keeps their definitions available to older
          versions.
        </p>
      )}
      {!dialog && !copy && error}
      {copy && (
        <Modal title="Duplicate style" close={() => duplicate(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              void run(() =>
                save({
                  ...lib,
                  classes: [
                    ...lib.classes,
                    {
                      ...copy,
                      id: crypto.randomUUID(),
                      retired: undefined,
                      name,
                    },
                  ],
                }),
              );
            }}
          >
            <label>
              Copy name
              <input
                name="name"
                required
                maxLength={80}
                defaultValue={copy.name.slice(0, 75) + " copy"}
              />
            </label>
            {error}
            <Submit busy={busy}>Duplicate style</Submit>
          </form>
        </Modal>
      )}
      {block && !!block.classes?.length && block.classes.length > 1 && (
        <details>
          <summary>Class order</summary>
          <p>Later styles override earlier ones.</p>
          {block.classes.map((id, i) => (
            <div className="row" key={id}>
              {lib.classes.find((c) => c.id === id)?.name}
              <button
                disabled={i === 0}
                onClick={() => {
                  const order = [...block.classes!];
                  order.splice(i, 1);
                  order.splice(i - 1, 0, id);
                  patch({ classes: order });
                }}
              >
                Move earlier
              </button>
            </div>
          ))}
        </details>
      )}
      {lib.classes.map((t) => {
        const applied = block?.classes?.includes(t.id);
        const count = usage
          ? (usage[t.id] ?? 0) +
            lib.components.reduce(
              (n, c) =>
                n + c.blocks.filter((b) => b.classes?.includes(t.id)).length,
              0,
            )
          : undefined;
        const toggle = () =>
          run(() =>
            save({
              ...lib,
              classes: lib.classes.map((c) =>
                c.id === t.id ? { ...c, retired: !c.retired } : c,
              ),
            }),
          );
        if (t.retired && !applied) return null;
        return (
          <div className="row" key={t.id}>
            <button
              aria-pressed={!!applied}
              disabled={
                !block || (!applied && (block.classes?.length ?? 0) >= 5)
              }
              onClick={() =>
                patch({
                  classes: applied
                    ? block?.classes?.filter((v) => v !== t.id)
                    : [...(block?.classes ?? []), t.id],
                })
              }
            >
              {t.name}
            </button>
            <button onClick={() => open("Shared style", t.id)}>Edit</button>
            <button
              disabled={busy || lib.classes.length >= 60}
              onClick={() => duplicate(t)}
            >
              Duplicate {t.name}
            </button>
            {count !== undefined && <small>{count} saved uses</small>}
            {count === 0 && !blocks.some((b) => b.classes?.includes(t.id)) && (
              <button disabled={busy} onClick={toggle}>
                Hide unused {t.name}
              </button>
            )}
          </div>
        );
      })}
      {lib.classes.some((c) => c.retired) && (
        <details>
          <summary>Hidden styles</summary>
          {lib.classes
            .filter((c) => c.retired)
            .map((t) => (
              <button
                key={t.id}
                disabled={busy}
                onClick={() =>
                  run(() =>
                    save({
                      ...lib,
                      classes: lib.classes.map((c) =>
                        c.id === t.id ? { ...c, retired: undefined } : c,
                      ),
                    }),
                  )
                }
              >
                Restore {t.name}
              </button>
            ))}
        </details>
      )}
      {block && (
        <>
          <button
            disabled={
              (block.classes?.length ?? 0) >= 5 || lib.classes.length >= 60
            }
            onClick={() => open("Shared style")}
          >
            + Save style
          </button>
          {!!block.classes?.length && (
            <button
              onClick={() =>
                patch({
                  style: {},
                  tablet: {},
                  landscape: undefined,
                  mobile: {},
                })
              }
            >
              Clear local overrides
            </button>
          )}
        </>
      )}
      <h3>Components</h3>
      <LibraryTransfer {...{ base, design, set, manager }} />
      <Components {...{ base, design, block, blocks, insert, set }} />
      {block && !block.instance && (
        <button onClick={() => open("Component")}>+ Save selection</button>
      )}
      {dialog && (
        <Modal title={dialog} close={() => show(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const name = String(f.get("name")).trim(),
                key = id || crypto.randomUUID();
              void run(async () => {
                if (dialog === "Color token") {
                  const value = {
                    id: key,
                    name,
                    color: String(f.get("color")),
                    darkColor: f.has("adaptive")
                      ? String(f.get("darkColor"))
                      : undefined,
                  };
                  await save({
                    ...lib,
                    tokens: token
                      ? lib.tokens.map((t) => (t.id === id ? value : t))
                      : [...lib.tokens, value],
                  });
                } else if (dialog === "Shared style") {
                  const source = style && !f.has("capture") ? style : block;
                  if (!source) return;
                  const value = {
                    id: key,
                    name,
                    style: source.style,
                    variables: Object.fromEntries(
                      Object.keys(variableSlots).flatMap((k) => {
                        const value = f.get(k);
                        return value ? [[k, String(value)]] : [];
                      }),
                    ),
                    tablet: source.tablet,
                    landscape: source.landscape,
                    mobile: source.mobile,
                    colorToken: String(f.get("colorToken")) || undefined,
                    backgroundToken:
                      String(f.get("backgroundToken")) || undefined,
                  };
                  await save({
                    ...lib,
                    classes: style
                      ? lib.classes.map((t) => (t.id === id ? value : t))
                      : [...lib.classes, value],
                  });
                  if (!style && block)
                    patch({
                      classes: [...(block.classes ?? []), key],
                      style: {},
                      tablet: {},
                      landscape: undefined,
                      mobile: {},
                    });
                } else if (block) {
                  await save({
                    ...lib,
                    components: [
                      ...lib.components,
                      { id: key, name, blocks: componentTree(blocks, block) },
                    ],
                  });
                }
              });
            }}
          >
            <label>
              Library name
              <input
                required
                maxLength={80}
                name="name"
                defaultValue={token?.name ?? style?.name}
              />
            </label>
            {dialog === "Color token" && (
              <>
                <label>
                  Color value
                  <input
                    type="color"
                    name="color"
                    defaultValue={token?.color ?? "#6038db"}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="adaptive"
                    defaultChecked={!!token?.darkColor}
                  />
                  Use a dark theme variant
                </label>
                <label>
                  Dark color
                  <input
                    type="color"
                    name="darkColor"
                    defaultValue={token?.darkColor ?? token?.color ?? "#b39afa"}
                  />
                </label>
              </>
            )}
            {dialog === "Component" && (
              <p>
                Save this element and its children. Link instances to share
                changes, or copy the layout for independent editing.
              </p>
            )}
            {dialog === "Shared style" && (
              <>
                <p>
                  {style
                    ? "Edits affect all elements using this style."
                    : "Convert the selection’s local styles into a shared style. Later local edits override it."}
                </p>
                {style && block && (
                  <label>
                    <input type="checkbox" name="capture" />
                    Replace style with selected element’s local settings
                  </label>
                )}
                {(
                  Object.keys(variableSlots) as (keyof typeof variableSlots)[]
                ).map((key) => {
                  const variables = lib.variables?.filter(
                    (v) => v.kind === variableSlots[key],
                  );
                  if (!variables?.length) return null;
                  return (
                    <label key={key}>
                      {key} variable
                      <select
                        name={key}
                        defaultValue={style?.variables?.[key] ?? ""}
                      >
                        <option value="">Use style value</option>
                        {variables.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} · {v.value}px
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
                {(["colorToken", "backgroundToken"] as const).map((k) => (
                  <label key={k}>
                    {k === "colorToken"
                      ? "Text color token"
                      : "Background token"}
                    <select name={k} defaultValue={style?.[k] ?? ""}>
                      <option value="">Use style color</option>
                      {lib.tokens.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </>
            )}
            {error}
            <Submit busy={busy}>Save to library</Submit>
          </form>
        </Modal>
      )}
    </details>
  );
}

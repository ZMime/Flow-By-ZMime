import { useState } from "react";
import {
  containers,
  element,
  tree,
  type Block,
  type Draft,
} from "../../packages/engine";
import { instantiate } from "../../packages/engine/design";

export function Selection({
  blocks,
  active,
  select,
  edit,
}: {
  blocks: Block[];
  active?: Block;
  select: (id: string) => void;
  edit: (fn: (d: Draft) => void) => boolean;
}) {
  const [clipboard, copy] = useState<Block[]>([]);
  const [extra, setExtra] = useState<{ owner: string; ids: string[] }>({
    owner: "",
    ids: [],
  });
  const marked = extra.owner === active?.id ? extra.ids : [];
  const siblings = active
    ? blocks.filter((x) => x.parent === active.parent)
    : [];
  const roots = siblings.filter((x) => x === active || marked.includes(x.id));
  const ancestors: Block[] = [];
  for (
    let node = active;
    node;
    node = blocks.find((x) => x.id === node?.parent)
  )
    ancestors.unshift(node);
  const parent =
    active && containers.includes(active.tag)
      ? active.id
      : (active?.parent ?? null);
  function capture(cut: boolean) {
    const items = roots.flatMap((x) => [
      { ...x, parent: null },
      ...tree(blocks, x.id),
    ]);
    copy(items);
    if (cut) {
      const ids = new Set(items.map((x) => x.id));
      if (
        edit((d) => {
          d.document.blocks = d.document.blocks.filter((x) => !ids.has(x.id));
        })
      )
        select(active?.parent ?? "");
    }
  }
  function group() {
    const box = element("div", "", {}, active?.parent ?? null);
    if (
      edit((d) => {
        const list = d.document.blocks;
        const ids = new Set(roots.map((x) => x.id));
        list.splice(
          list.findIndex((x) => ids.has(x.id)),
          0,
          box,
        );
        for (const node of list) if (ids.has(node.id)) node.parent = box.id;
        d.document.blocks = tree(list);
      })
    )
      select(box.id);
  }
  function paste() {
    const copies = instantiate(clipboard, parent);
    if (
      edit((d) => {
        d.document.blocks.push(...copies);
      })
    )
      select(copies[0].id);
  }
  return (
    <details>
      <summary>Selection tools</summary>
      <nav aria-label="Element path" className="row">
        {ancestors.map((x, i) => (
          <button
            key={x.id}
            aria-current={x === active ? "step" : undefined}
            onClick={() => select(x.id)}
          >
            {i ? "› " : ""}
            {x.tag}
          </button>
        ))}
      </nav>
      <div className="row">
        <button disabled={!active} onClick={() => capture(false)}>
          Copy selection
        </button>
        <button disabled={!active} onClick={() => capture(true)}>
          Cut selection
        </button>
        <button disabled={!clipboard.length} onClick={paste}>
          Paste into {blocks.find((x) => x.id === parent)?.tag ?? "page"}
        </button>
        <button disabled={roots.length < 2} onClick={group}>
          Group selection
        </button>
      </div>
      <small>
        Include siblings in document order. Groups move to the first selected
        position. Copies stay in this editor.
      </small>
      {siblings.map((x, i) => (
        <label key={x.id}>
          <input
            type="checkbox"
            disabled={x === active}
            checked={roots.includes(x)}
            onChange={(e) =>
              setExtra({
                owner: active!.id,
                ids: e.target.checked
                  ? [...marked, x.id]
                  : marked.filter((id) => id !== x.id),
              })
            }
          />
          {i + 1}. {x.tag} {x.text.slice(0, 24)}
        </label>
      ))}
    </details>
  );
}

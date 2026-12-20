import { createStore } from "zustand/vanilla";
import { produce } from "immer";
import { draft, type Draft, type Page, tree } from "../../packages/engine";
type History = { past: Draft[]; present: Draft; future: Draft[] };
export function history(page: Page) {
  const { title, slug, kind, document } = page;
  return createStore<History>(() => ({
    past: [],
    present: { title, slug, kind, document },
    future: [],
  }));
}
export function change(state: History, fn: (d: Draft) => void): History {
  const next = produce(state.present, fn);
  draft.parse(next);
  return {
    past: [...state.past.slice(-49), state.present],
    present: next,
    future: [],
  };
}
export function move(d: Draft, source: string, target: string) {
  const list = d.document.blocks;
  const a = list.find((b) => b.id === source),
    b = list.find((b) => b.id === target);
  if (!a || !b || a.parent !== b.parent) return;
  const from = list.indexOf(a),
    to = list.indexOf(b);
  list.splice(from, 1);
  list.splice(to, 0, a);
  d.document.blocks = tree(list);
}

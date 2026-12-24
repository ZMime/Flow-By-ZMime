import type { Block, Draft } from "./index";
type Revision = Pick<Draft, "title" | "slug" | "document">;

// Ignore object insertion order, but retain array order for public fields and lists.
function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, normalize(v)]),
    );
  return value;
}
function differences<T extends object>(before: T, after: T) {
  const keys = new Set([
    ...Object.keys(before),
    ...Object.keys(after),
  ] as (keyof T & string)[]);
  return [...keys].filter(
    (k) =>
      JSON.stringify(normalize(before[k])) !==
      JSON.stringify(normalize(after[k])),
  );
}
function previous(blocks: Block[], shared: Set<string>) {
  const last = new Map<string | null, string>();
  const result = new Map<string, string | undefined>();
  for (const b of blocks) {
    if (!shared.has(b.id)) continue;
    result.set(b.id, last.get(b.parent));
    last.set(b.parent, b.id);
  }
  return result;
}
export function compareRevisions(before: Revision, after: Revision) {
  const { blocks: old, ...from } = before.document;
  const { blocks: current, ...to } = after.document;
  const settings = differences(
    { title: before.title, slug: before.slug, ...from },
    { title: after.title, slug: after.slug, ...to },
  );
  const a = new Map(old.map((b) => [b.id, b])),
    b = new Map(current.map((b) => [b.id, b]));
  const shared = new Set(
    old.filter((x) => b.get(x.id)?.parent === x.parent).map((x) => x.id),
  );
  const start = previous(old, shared),
    end = previous(current, shared);
  const layers: { id: string; name: string; changes: string[] }[] = [];
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id),
      y = b.get(id),
      block = y ?? x!;
    const changes = !x
      ? ["added"]
      : !y
        ? ["removed"]
        : differences(x, y).map((k) => (k === "parent" ? "changed parent" : k));
    if (start.get(id) !== end.get(id)) changes.push("sibling order");
    if (changes.length)
      layers.push({
        id,
        name: block.label || block.text.slice(0, 60) || block.tag,
        changes,
      });
  }
  return { settings, layers };
}

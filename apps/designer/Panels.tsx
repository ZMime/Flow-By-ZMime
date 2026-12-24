import { useEffect, useState, useRef } from "react";
import { api, useTask } from "../admin/ui";
import type { Page, Block } from "../../packages/engine";
import type { Collection } from "../../packages/engine/design";

export function PagePanel({
  base,
  id,
  dirty,
  switchPage,
}: {
  base: string;
  id: string;
  dirty: boolean;
  switchPage: (page: Page) => void;
}) {
  const [pages, set] =
    useState<
      Pick<Page, "id" | "kind" | "title" | "slug" | "version" | "archived">[]
    >();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [term, search] = useState("");
  const { busy, error, run } = useTask();
  const refresh = () => run(async () => set(await api(base + "pages")));
  useEffect(() => {
    void refresh();
  }, [base]);
  const matches = pages?.filter(
    (p) =>
      !p.archived &&
      [p.title, p.kind, p.slug].some((x) =>
        x.toLowerCase().includes(term.trim().toLowerCase()),
      ),
  );
  return (
    <>
      <label>
        Find pages and posts
        <input
          type="search"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {dirty && (
        <p role="status">Save or undo your changes before switching drafts.</p>
      )}
      {busy && <p role="status">Loading drafts…</p>}
      {error}
      {error && (
        <button onClick={refresh} disabled={busy}>
          Retry
        </button>
      )}
      {matches?.length === 0 && <p>No active drafts match your search.</p>}
      {matches?.map((p) => (
        <button
          key={p.id}
          className="listing"
          disabled={busy || dirty || p.id === id}
          aria-current={p.id === id ? "page" : undefined}
          onClick={() =>
            run(async () => {
              const next = await api<Page>(base + "pages/" + p.id);
              if (next.archived)
                throw Error(
                  "This draft has been archived. Choose another page.",
                );
              if (mounted.current) switchPage(next);
            })
          }
        >
          <strong>{p.title}</strong>
          <span>/{p.slug}</span>
          <small>
            {p.kind} · v{p.version}
            {p.id === id ? " · Current" : ""}
          </small>
        </button>
      ))}
    </>
  );
}

export function CollectionPanel({
  options,
  insert,
}: {
  options: Collection[];
  insert: (binding: NonNullable<Block["binding"]>) => boolean;
}) {
  const [source, choose] = useState(options[0]?.id ?? "");
  const [fields, select] = useState<number[]>([]);
  const [limit, count] = useState(5);
  const [failed, fail] = useState(false);
  const collection = options.find((c) => c.id === source);
  if (!collection)
    return <p>Create a collection in the website dashboard first.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (fields.length) fail(!insert({ collection: source, fields, limit }));
      }}
    >
      <label>
        CMS source
        <select
          value={source}
          onChange={(e) => {
            choose(e.target.value);
            select([]);
            fail(false);
          }}
        >
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Fields to display</legend>
        <p>
          Choose up to six fields. Published lists expose these values to
          visitors.
        </p>
        {collection.fields.map((field, i) => (
          <label key={i}>
            <input
              type="checkbox"
              checked={fields.includes(i)}
              disabled={fields.length >= 6 && !fields.includes(i)}
              onChange={(e) =>
                select(
                  e.target.checked
                    ? [...fields, i]
                    : fields.filter((x) => x !== i),
                )
              }
            />
            {field.label}
          </label>
        ))}
      </fieldset>
      <label>
        Maximum records
        <select value={limit} onChange={(e) => count(Number(e.target.value))}>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i}>{i + 1}</option>
          ))}
        </select>
      </label>
      {failed && (
        <p role="alert">
          Cannot insert this list here. Check layer locks, nesting and the
          four-list page limit.
        </p>
      )}
      <button className="primary" disabled={!fields.length}>
        Insert collection list
      </button>
    </form>
  );
}

import { draft, type Draft } from "../../packages/engine";
import { compareRevisions } from "../../packages/engine/revisions";
export function RevisionPanel({
  versions,
  current,
  path,
  restore,
}: {
  versions: { version: number; title: string; slug: string; created: number }[];
  current: Draft;
  path: string;
  restore: (revision: Draft) => boolean;
}) {
  const [comparison, show] = useState<{
    version: number;
    diff: ReturnType<typeof compareRevisions>;
  }>();
  const { busy, error, run } = useTask();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function read(version: number, load: boolean) {
    void run(async () => {
      const value = await api<Pick<Draft, "slug" | "title" | "document">>(
        path + "/versions/" + version,
      );
      if (!mounted.current) return;
      const revision = draft.safeParse({ ...value, kind: current.kind });
      if (!revision.success)
        throw Error(
          "This revision cannot be opened with the current document format. Your draft is unchanged.",
        );
      if (load) {
        if (!restore(revision.data))
          throw Error(
            "Could not load this revision. Check locked layers before restoring.",
          );
      } else show({ version, diff: compareRevisions(revision.data, current) });
    });
  }
  return (
    <>
      <p>
        Compare a saved revision with your current draft. Load it to review
        changes before saving a new version.
      </p>
      {busy && <p role="status">Reading revision…</p>}
      {error}
      {versions.map((v) => (
        <div key={v.version}>
          <div className="spread">
            <button disabled={busy} onClick={() => read(v.version, true)}>
              Load v{v.version} · {v.title} · /{v.slug} ·{" "}
              {new Date(v.created).toLocaleString()}
            </button>
            <button disabled={busy} onClick={() => read(v.version, false)}>
              Compare v{v.version}
            </button>
          </div>
          {comparison?.version === v.version && (
            <section className="guide-group" aria-label="Revision changes">
              <h3>Changes since v{v.version}</h3>
              <p role="status">
                {comparison.diff.layers.length} changed layers ·{" "}
                {comparison.diff.settings.length} changed settings
              </p>
              {comparison.diff.settings.length > 0 && (
                <p>{comparison.diff.settings.join(", ")}</p>
              )}
              <ol>
                {comparison.diff.layers.map((l) => (
                  <li key={l.id}>
                    <strong>{l.name}</strong> · {l.changes.join(", ")}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      ))}
    </>
  );
}

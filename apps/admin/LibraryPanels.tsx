import { useEffect, useState } from "react";
import { can, templates, type Site } from "../../packages/core";
import { starter, type Page, type Summary } from "../../packages/engine";
import type { Design } from "../../packages/engine/design";
import { translationStatus } from "../../packages/engine/coverage";
import { api, Submit, useTask } from "./ui";

export type LayoutChoice = { id: string; title: string; revision: number };
type Props = { site: Site; base: string };
export function Templates({
  site,
  base,
  choose,
}: Props & {
  choose: (id: string, layouts: LayoutChoice[]) => void;
}) {
  const [layouts, set] = useState<LayoutChoice[]>([]);
  const { run, error, busy } = useTask();
  const manager = can(site.role, "manage");
  useEffect(() => {
    if (manager) void run(async () => set(await api(base + "layouts")));
  }, [base, manager]);
  const options = [
    ...templates.map((template) => {
      const blocks = starter({ ...site, template }).document.blocks;
      return {
        id: template,
        name: template,
        description:
          blocks.length +
          " elements · " +
          blocks
            .slice(0, 5)
            .map((b) => b.tag)
            .join(", ") +
          (blocks.length > 5 ? "…" : ""),
      };
    }),
    ...layouts.map((layout) => ({
      id: layout.id,
      name: layout.title,
      description: "Workspace layout · revision " + layout.revision,
    })),
  ];
  return (
    <section>
      <h2>Templates</h2>
      <p>
        Start a new page with a copy of a layout. Existing pages stay unchanged.
      </p>
      {busy && <p role="status">Loading workspace layouts…</p>}
      {error}
      {options.map(({ id, name, description }) => (
        <div className="listing" key={id}>
          <strong>{name}</strong>
          <small>{description}</small>
          {can(site.role, "edit") && (
            <button disabled={busy} onClick={() => choose(id, layouts)}>
              Use {name}
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

export function Components({ base, site }: Props) {
  const [design, set] = useState<Design>();
  const [message, notify] = useState("");
  const { run, busy, error } = useTask();
  const load = () =>
    run(async () => {
      notify("");
      set(await api(base + "design"));
    });
  useEffect(() => {
    void load();
  }, [base]);
  return (
    <section>
      <div className="spread">
        <h2>Components</h2>
        <button disabled={busy} onClick={load}>
          Refresh components
        </button>
      </div>
      <p>
        Open a page in the designer to create a component or change its blocks.
        Renaming keeps linked instances connected.
      </p>
      {busy && <p role="status">Updating component list…</p>}
      {error}
      {message && <p role="status">{message}</p>}
      {design && (
        <>
          <small>Design version {design.version}</small>
          {!design.data.components.length && (
            <p>No components saved for this website.</p>
          )}
          {design.data.components.map((item) => (
            <details key={item.id + design.version}>
              <summary>
                {item.name}
                {item.id === design.data.header && " · Header"}
                {item.id === design.data.footer && " · Footer"}
              </summary>
              <p>
                {item.blocks.length} elements · {item.variants?.length ?? 0}{" "}
                variants
              </p>
              <p>
                Properties ·{" "}
                {Object.values(item.properties ?? {}).join(", ") || "None"}
              </p>
              <p>
                Slots · {Object.values(item.slots ?? {}).join(", ") || "None"}
              </p>
              {can(site.role, "edit") && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = String(
                      new FormData(e.currentTarget).get("name"),
                    ).trim();
                    notify("");
                    void run(async () => {
                      if (
                        !name ||
                        name === item.name ||
                        design.data.components.some((c) => c.name === name)
                      )
                        throw Error("Choose a new, unique component name.");
                      const components = design.data.components.map((c) =>
                        c.id === item.id ? { ...c, name } : c,
                      );
                      set(
                        await api(base + "design", {
                          version: design.version,
                          data: { ...design.data, components },
                        }),
                      );
                      notify("Renamed " + item.name + " to " + name + ".");
                    });
                  }}
                >
                  <label>
                    Component name
                    <input
                      required
                      name="name"
                      defaultValue={item.name}
                      maxLength={80}
                    />
                  </label>
                  <Submit busy={busy}>Rename component</Submit>
                </form>
              )}
            </details>
          ))}
        </>
      )}
    </section>
  );
}

type LocalPage = Summary & {
  language: string | null;
  translationKey: string | null;
};
export function Localization({
  site,
  base,
  pages,
  refresh,
  open,
}: Props & {
  pages: LocalPage[];
  refresh: () => Promise<void>;
  open: (id: string) => Promise<void>;
}) {
  const [filter, set] = useState("");
  const [message, notify] = useState("");
  const { run, busy, error } = useTask();
  const available = pages.filter((p) => !p.archived);
  const locales = [
    ...new Set([
      site.locale,
      ...available.map((p) => p.language ?? site.locale),
    ]),
  ];
  const rows = available.filter(
    (p) => !filter || (p.language ?? site.locale) === filter,
  );
  return (
    <section>
      <div className="spread">
        <h2>Localization</h2>
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              notify("");
              await refresh();
            })
          }
        >
          Refresh languages
        </button>
      </div>
      <p>
        Default language · {site.locale}. Give translations the same group and a
        distinct language. Coverage includes active pages and posts, grouped
        separately by type.
      </p>
      <label>
        Filter by language
        <select value={filter} onChange={(e) => set(e.currentTarget.value)}>
          <option value="">All languages</option>
          {locales.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      {error}
      {message && <p role="status">{message}</p>}
      {!rows.length && <p>No active drafts match this language.</p>}
      {rows.map((p) => (
        <details key={p.id + p.version}>
          <summary>
            {p.title} · /{p.slug} · {translationStatus(p, pages, site.locale)}
          </summary>
          <button disabled={busy} onClick={() => run(() => open(p.id))}>
            Open {p.title}
          </button>
          {can(site.role, "edit") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const language =
                  String(data.get("language")).trim() || undefined;
                const translationKey =
                  String(data.get("translationKey")).trim() || undefined;
                notify("");
                void run(async () => {
                  if (
                    translationKey &&
                    available.some(
                      (other) =>
                        other.id !== p.id &&
                        p.kind === other.kind &&
                        other.translationKey === translationKey &&
                        (other.language ?? site.locale) ===
                          (language ?? site.locale),
                    )
                  )
                    throw Error(
                      "That group already has a draft in this language.",
                    );
                  const path = base + "pages/" + p.id;
                  const current = await api<Page>(path);
                  if (current.version !== p.version || current.archived)
                    throw Error(
                      "This draft changed. Refresh languages and review it before saving.",
                    );
                  const { title, slug, kind, version, document } = current;
                  await api(path, {
                    title,
                    slug,
                    kind,
                    version,
                    archived: false,
                    document: { ...document, language, translationKey },
                  });
                  notify(
                    "Saved language settings for " + title + " in the draft.",
                  );
                  set("");
                  await refresh();
                });
              }}
            >
              <label>
                Draft language
                <input
                  name="language"
                  defaultValue={p.language ?? ""}
                  maxLength={5}
                  placeholder={site.locale}
                  pattern="[a-z]{2}(-[A-Z]{2})?"
                  title="Use a code like en or fr-CA. Leave blank for the site default."
                />
              </label>
              <label>
                Translation group
                <input
                  name="translationKey"
                  defaultValue={p.translationKey ?? ""}
                  maxLength={64}
                  pattern="[a-z0-9\-]{1,64}"
                  title="Use lowercase letters, digits and hyphens. Leave blank for a standalone page."
                />
              </label>
              <Submit busy={busy}>Save language settings</Submit>
            </form>
          )}
        </details>
      ))}
    </section>
  );
}

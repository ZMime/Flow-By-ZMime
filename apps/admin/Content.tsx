import Themes from "./Themes";
import { PageTools } from "./Delegation";
import type { Destination } from "../../packages/core/navigation";
import { pathPattern, suggestPath } from "../../packages/engine/paths";
import { copyLayout } from "../../packages/engine/template";
import { materialize, DraftImport, type Imported } from "./DraftImport";
import { translationStatus } from "../../packages/engine/coverage";
import { uploadImage, convertImage } from "./imageTools";
import { Files, saveResource } from "./Files";
import { useEffect, useState, lazy, Suspense } from "react";
import {
  Palette,
  LayoutTemplate,
  Languages,
  Component,
  Copy,
  FileText,
  Image,
  Newspaper,
  Database,
  Plus,
  ChevronRight,
} from "lucide-react";
import { can, templates, type Site } from "../../packages/core";
import {
  element,
  starter,
  type Summary,
  type Page,
  type Asset,
} from "../../packages/engine";
import { Modal, api, useTask, Submit } from "./ui";
import {
  Components,
  Localization,
  Templates,
  type LayoutChoice,
} from "./LibraryPanels";
const Collections = lazy(() => import("./Collections"));
const Designer = lazy(() => import("../designer/Designer"));
export default function Content({
  site,
  jump,
}: {
  site: Site;
  jump?: Destination;
}) {
  const [savedFile, setSavedFile] = useState("");
  const [policy, setPolicy] = useState<{
    id: string;
    title: string;
    accessVersion: number;
    locked: number;
  }>();
  const [layouts, setLayouts] = useState<LayoutChoice[]>([]);
  const [templateChoice, pickTemplate] = useState("");
  async function draftDocument(form: FormData, title: string) {
    const pick = form.get("template");
    if (!imported && typeof pick === "string" && pick) {
      const template = templates.find((t) => t === pick);
      if (template) return starter({ ...site, name: title, template }).document;
      const blocks = copyLayout(await api(base + "layouts/" + pick));
      return { schema: 1, blocks, description: "", noindex: false };
    }
    return {
      schema: 1,
      noindex: false,
      ...(await materialize(
        base,
        title,
        (post ? "blog/" : "") + form.get("slug"),
        imported,
      )),
    };
  }
  const [downloading, download] = useState(false);
  const [imported, source] = useState<Imported | null>();
  const [duplicate, setDuplicate] = useState<Summary>();
  const [tab, T] = useState(
      jump?.kind === "themes"
        ? "Themes"
        : jump?.kind === "components"
          ? "Components"
          : jump?.kind === "localization"
            ? "Localization"
            : jump?.kind === "templates"
              ? "Templates"
              : jump?.kind === "post" || jump?.kind === "blog"
                ? "Blog"
                : jump?.kind === "collection" || jump?.kind === "collections"
                  ? "Collections"
                  : jump?.kind === "file" ||
                      jump?.kind === "image" ||
                      jump?.kind === "media"
                    ? "Media"
                    : "Pages",
    ),
    [pages, P] = useState<
      (Summary & {
        accessVersion: number;
        locked: number;
        language: string | null;
        translationKey: string | null;
      })[]
    >([]),
    [modal, M] = useState(false),
    [editing, E] = useState<Page>();
  const base = "sites/" + site.id + "/",
    edit = can(site.role, "edit"),
    post = tab === "Blog";
  const { run, busy, error } = useTask();
  async function refresh() {
    P(await api(base + "pages"));
  }
  useEffect(() => {
    void run(async () => {
      await refresh();
      if (jump?.kind === "page" || jump?.kind === "post") await open(jump.id);
    });
  }, [site.id]);
  async function open(id: string) {
    E(await api<Page>(base + "pages/" + id));
  }
  const sections = [
    "Pages",
    "Blog",
    "Media",
    "Collections",
    "Components",
    "Localization",
    "Templates",
    "Themes",
  ];
  if (editing)
    return (
      <Suspense fallback={<p role="status">Opening designer…</p>}>
        <Designer
          key={editing.id}
          switchPage={(next) => {
            T(next.kind === "post" ? "Blog" : "Pages");
            E(next);
          }}
          site={site}
          page={editing}
          close={() => {
            E(undefined);
            void run(refresh);
          }}
        />
      </Suspense>
    );
  return (
    <section>
      <div className="tabs" role="tablist" aria-label="Website content">
        {[
          FileText,
          Newspaper,
          Image,
          Database,
          Component,
          Languages,
          LayoutTemplate,
          Palette,
        ].map((Icon, i) => {
          const name = sections[i];
          return (
            <button
              key={name}
              role="tab"
              id={"content-tab-" + name}
              aria-controls={"content-panel-" + name}
              aria-selected={tab === name}
              tabIndex={tab === name ? 0 : -1}
              onKeyDown={(e) => {
                const next = (
                  {
                    Home: 0,
                    End: sections.length - 1,
                    ArrowRight: (i + 1) % sections.length,
                    ArrowLeft: (i + sections.length - 1) % sections.length,
                  } as Record<string, number>
                )[e.key];
                if (typeof next !== "number") return;
                e.preventDefault();
                const button = document.getElementById(
                  "content-tab-" + sections[next],
                );
                button?.focus();
                button?.click();
              }}
              onClick={() => {
                T(name);
                if (
                  name === "Pages" ||
                  name === "Blog" ||
                  name === "Localization"
                )
                  void run(refresh);
              }}
            >
              <Icon />
              {name}
            </button>
          );
        })}
      </div>
      {sections
        .filter((s) => s !== tab)
        .map((s) => (
          <div
            key={s}
            role="tabpanel"
            aria-labelledby={"content-tab-" + s}
            id={"content-panel-" + s}
            hidden
          />
        ))}
      <div
        role="tabpanel"
        id={"content-panel-" + tab}
        aria-labelledby={"content-tab-" + tab}
        tabIndex={0}
      >
        {tab === "Themes" ? (
          <Themes base={base} site={site} />
        ) : tab === "Components" ? (
          <Components base={base} site={site} />
        ) : tab === "Localization" ? (
          <Localization
            base={base}
            site={site}
            pages={pages}
            refresh={refresh}
            open={open}
          />
        ) : tab === "Templates" ? (
          <Templates
            base={base}
            site={site}
            choose={(id, options) => {
              setLayouts(options);
              pickTemplate(id);
              source(undefined);
              setDuplicate(undefined);
              T("Pages");
              M(true);
            }}
          />
        ) : tab === "Media" ? (
          <>
            <Files
              key={savedFile}
              base={base}
              edit={edit}
              focus={savedFile || (jump?.kind === "file" ? jump.id : undefined)}
            />
            <Media
              onFile={setSavedFile}
              base={base}
              edit={edit}
              initial={jump?.kind === "image" ? jump.label : undefined}
            />
          </>
        ) : tab === "Collections" ? (
          <Suspense fallback={<p role="status">Loading collections…</p>}>
            <Collections
              base={base}
              pages={edit}
              edit={can(site.role, "records")}
              initial={jump?.kind === "collection" ? jump.id : undefined}
            />
          </Suspense>
        ) : (
          <>
            <div className="spread">
              <h2>{post ? "Blog posts" : "Website pages"}</h2>
              {edit && (
                <button
                  className="primary"
                  onClick={() => {
                    pickTemplate("");
                    source(undefined);
                    setDuplicate(undefined);
                    if (can(site.role, "manage"))
                      void run(async () =>
                        setLayouts(await api(base + "layouts")),
                      );
                    M(true);
                  }}
                >
                  <Plus />
                  New {post ? "post" : "page"}
                </button>
              )}
            </div>
            {pages
              .filter((p) => p.kind === (post ? "post" : "page"))
              .map((p) => (
                <div className="page-row" key={p.id}>
                  <button
                    className="listing"
                    onClick={() => run(() => open(p.id))}
                  >
                    <FileText />
                    <strong>{p.title}</strong>
                    <span>/{p.slug}</span>
                    <small>
                      {translationStatus(p, pages, site.locale)} · v{p.version}
                    </small>
                    <ChevronRight />
                  </button>
                  {!p.archived && (
                    <a
                      href={"/api/v1/" + base + "preview/" + p.slug}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={"Team preview " + p.title}
                    >
                      Preview
                    </a>
                  )}
                  {!p.archived && (
                    <PageTools
                      role={site.role}
                      path={base + "pages/" + p.id}
                      refresh={refresh}
                    />
                  )}
                  {!p.archived && can(site.role, "manage") && (
                    <button
                      aria-label={"Page access " + p.title}
                      onClick={() => setPolicy(p)}
                    >
                      {p.locked ? "Protected" : "Access"}
                    </button>
                  )}
                  {edit && (
                    <a
                      aria-label={"Export JSON " + p.title}
                      href={
                        "/api/v1/" + base + "pages/" + p.id + "?format=json"
                      }
                      download
                    >
                      JSON
                    </a>
                  )}
                  {edit && (
                    <button
                      aria-label={"Duplicate " + p.title}
                      onClick={() => {
                        source(undefined);
                        setDuplicate(p);
                        M(true);
                      }}
                    >
                      <Copy />
                    </button>
                  )}
                </div>
              ))}
            {busy && !modal && (
              <p role="status">Loading {post ? "posts" : "pages"}…</p>
            )}
            {!busy &&
              !error &&
              !pages.some((p) => p.kind === (post ? "post" : "page")) && (
                <p>No {post ? "posts" : "pages"} yet.</p>
              )}
            {policy && (
              <Modal
                title={"Access · " + policy.title}
                close={() => setPolicy(undefined)}
              >
                <p>
                  Protect this page or post with a separate password. It applies
                  to the next full release. Previously public copies stay public
                  until replaced. Rotating the password also changes access to
                  an existing protected release.
                </p>
                <p>
                  Use text and layout only. Remove images, fonts, downloads and
                  forms before publishing. Signed-in site members can still read
                  drafts and previews.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const password = new FormData(e.currentTarget).get(
                      "password",
                    );
                    void run(async () => {
                      await api(base + "pages/" + policy.id + "/access", {
                        version: policy.accessVersion,
                        enabled: true,
                        password,
                      });
                      await refresh();
                      setPolicy(undefined);
                    });
                  }}
                >
                  <label>
                    New page password
                    <input
                      type="password"
                      name="password"
                      autoComplete="new-password"
                      required
                      minLength={12}
                      maxLength={256}
                    />
                  </label>
                  <Submit busy={busy}>
                    {policy.locked
                      ? "Change page password"
                      : "Require password"}
                  </Submit>
                </form>
                {!!policy.locked && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Remove the password requirement for the next full release? The current password stops working immediately.",
                        )
                      )
                        void run(async () => {
                          await api(base + "pages/" + policy.id + "/access", {
                            version: policy.accessVersion,
                            enabled: false,
                            confirm: true,
                          });
                          await refresh();
                          setPolicy(undefined);
                        });
                    }}
                  >
                    Remove protection
                  </button>
                )}
                {error}
              </Modal>
            )}
            {modal && (
              <Modal
                close={() => M(false)}
                title={
                  duplicate
                    ? "Duplicate draft"
                    : post
                      ? "New blog post"
                      : "New page"
                }
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget),
                      title = String(f.get("title"));
                    void run(async () => {
                      const result = duplicate
                        ? await api<{ id: string }>(
                            base + "pages/" + duplicate.id + "/duplicate",
                            {
                              version: duplicate.version,
                              title,
                              slug: (post ? "blog/" : "") + f.get("slug"),
                            },
                          )
                        : await api<{ id: string }>(base + "pages", {
                            title,
                            slug: (post ? "blog/" : "") + f.get("slug"),
                            kind: post ? "post" : "page",
                            document: await draftDocument(f, title),
                          });
                      await open(result.id);
                      M(false);
                    });
                  }}
                >
                  {!duplicate && (
                    <DraftImport
                      download={download}
                      post={post}
                      change={source}
                    />
                  )}
                  {!duplicate && imported === undefined && (
                    <label>
                      Page template
                      <select name="template" defaultValue={templateChoice}>
                        <option value="">Heading and rich text</option>
                        <optgroup label="Starter layouts">
                          {templates.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </optgroup>
                        {layouts.length > 0 && (
                          <optgroup label="Workspace layouts">
                            {layouts.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.title} · revision {l.revision}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </label>
                  )}
                  <div key={imported?.blocks[0]?.id}>
                    <label>
                      Title
                      <input
                        name="title"
                        required
                        maxLength={80}
                        defaultValue={
                          duplicate
                            ? duplicate.title.slice(0, 73) + " (copy)"
                            : imported?.title || ""
                        }
                      />
                    </label>
                    <label>
                      Address after {post ? "/blog/" : "/"}
                      <input
                        name="slug"
                        required
                        defaultValue={imported?.slug}
                        placeholder="my-story"
                        pattern={pathPattern}
                        maxLength={post ? 155 : 160}
                        onChange={(e) => {
                          e.currentTarget.value = e.currentTarget.value
                            .toLowerCase()
                            .normalize("NFC");
                        }}
                        title="Use letters, numbers and hyphens, with / between levels."
                      />
                    </label>
                  </div>
                  {["Use title", "Use title with Latin transliteration"].map(
                    (label, i) => (
                      <button
                        key={label}
                        type="button"
                        onClick={(e) => {
                          const form = e.currentTarget.form!;
                          const input = form.elements.namedItem(
                            "slug",
                          ) as HTMLInputElement;
                          input.value = suggestPath(
                            String(new FormData(form).get("title") || ""),
                            i === 1,
                          );
                        }}
                      >
                        {label}
                      </button>
                    ),
                  )}
                  {error}
                  <Submit busy={busy || downloading || imported === null}>
                    Create draft
                  </Submit>
                </form>
              </Modal>
            )}
          </>
        )}
        {!modal && error}
      </div>
    </section>
  );
}
export function Media({
  base,
  edit,
  pick,
  onFile,
  initial,
}: {
  initial?: string;
  onFile?: (id: string) => void;
  base: string;
  edit: boolean;
  pick?: (asset: Asset) => void;
}) {
  type Photo = Asset & {
    version: number;
    folder: string;
    drafts: number;
    components: number;
    records: number;
    created: number;
  };
  const [selected, select] = useState<Photo[]>([]),
    [destination, setDestination] = useState("");
  const [items, I] = useState<Photo[]>([]),
    [q, Q] = useState(initial ?? ""),
    [folder, F] = useState(""),
    [shape, S] = useState(""),
    [crop, C] = useState<Photo>(),
    [aspect, A] = useState(1),
    [x, X] = useState(50),
    [y, Y] = useState(50),
    [zoom, Z] = useState(1);
  const { run, error, busy } = useTask();
  const url = (i: Asset) => "/api/v1/" + base + "media/" + i.id;
  const refresh = async () => {
    select([]);
    I(await api(base + "media"));
  };
  useEffect(() => {
    void run(refresh);
  }, [base]);
  function upload(file: Blob, name: string, trim = false) {
    return uploadImage(
      base,
      file,
      name,
      trim ? { aspect, zoom, x, y } : undefined,
    );
  }
  function files(list: File[]) {
    void run(async () => {
      if (list.length > 12) throw Error("Upload up to 12 images together.");
      try {
        for (const f of list) await upload(f, f.name);
      } finally {
        F("");
        Q("");
        S("");
        await refresh();
      }
    });
  }
  return (
    <>
      <div className="spread">
        <h2>Media library</h2>
        {edit && (
          <label
            className="listing"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!busy) files(Array.from(e.dataTransfer.files));
            }}
          >
            Drop images here or choose files
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
              disabled={busy}
              onChange={(e) => {
                files(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <div className="row">
        <select
          aria-label="Media folder"
          value={folder}
          onChange={(e) => F(e.target.value)}
        >
          <option value="">All folders</option>
          {Array.from(new Set(items.map((i) => i.folder)))
            .sort()
            .map((f) => (
              <option key={f} value={"_" + f}>
                {f || "Unfiled"}
              </option>
            ))}
        </select>
        <select
          aria-label="Image shape"
          value={shape}
          onChange={(e) => S(e.target.value)}
        >
          <option value="">All shapes</option>
          <option>Portrait</option>
          <option>Landscape</option>
          <option>Square</option>
        </select>
      </div>
      {crop && edit && (
        <section className="listing">
          <h3>Crop a copy</h3>
          <div
            style={{
              overflow: "hidden",
              width: "min(100%,320px)",
              aspectRatio: aspect,
            }}
          >
            <img
              src={url(crop)}
              alt="Crop preview"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: x + "% " + y + "%",
                transform: "scale(" + zoom + ")",
                transformOrigin: x + "% " + y + "%",
              }}
            />
          </div>
          <label>
            Aspect ratio
            <select value={aspect} onChange={(e) => A(Number(e.target.value))}>
              <option value={1}>Square</option>
              <option value={16 / 9}>Landscape 16:9</option>
              <option value={4 / 5}>Portrait 4:5</option>
            </select>
          </label>
          <label>
            Horizontal focus
            <input
              type="range"
              value={x}
              onChange={(e) => X(Number(e.target.value))}
            />
          </label>
          <label>
            Vertical focus
            <input
              type="range"
              value={y}
              onChange={(e) => Y(Number(e.target.value))}
            />
          </label>
          <label>
            Zoom
            <input
              type="range"
              min="1"
              max="4"
              step=".1"
              value={zoom}
              onChange={(e) => Z(Number(e.target.value))}
            />
          </label>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await upload(
                  await (await fetch(url(crop))).blob(),
                  "Crop " + crop.name,
                  true,
                );
                C(undefined);
                Q("");
                F("");
                S("");
                await refresh();
              })
            }
          >
            Save crop
          </button>
          <button onClick={() => C(undefined)}>Cancel crop</button>
        </section>
      )}
      {error}
      <input
        aria-label="Filter images"
        placeholder="Filter images"
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      {!items.length && (
        <p>
          No images yet. Uploaded images are resized to fit the publication
          budget.
        </p>
      )}
      {edit && !pick && selected.length > 0 && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              try {
                await api(base + "media/move", {
                  folder: destination,
                  items: selected.map(({ id, version }) => ({ id, version })),
                });
                F("");
                Q("");
                S("");
                setDestination("");
              } finally {
                await refresh();
              }
            });
          }}
        >
          <label>
            Destination folder
            <input
              maxLength={64}
              placeholder="Unfiled"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </label>
          <button disabled={busy}>Move {selected.length} selected</button>
          <button type="button" disabled={busy} onClick={() => select([])}>
            Clear selection
          </button>
        </form>
      )}
      <div className="cards">
        {items
          .filter(
            (i) =>
              (!folder || folder === "_" + i.folder) &&
              (!shape ||
                shape ===
                  (i.width === i.height
                    ? "Square"
                    : i.width > i.height
                      ? "Landscape"
                      : "Portrait")) &&
              [i.name, i.folder, i.alt]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
          )
          .map((i) => (
            <figure key={i.id}>
              {edit && !pick && (
                <label>
                  <input
                    type="checkbox"
                    checked={selected.includes(i)}
                    disabled={
                      busy || (!selected.includes(i) && selected.length >= 50)
                    }
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...selected, i]
                          : selected.filter((row) => row !== i),
                      )
                    }
                  />
                  Select {i.name}
                </label>
              )}
              <img
                src={"/api/v1/" + base + "media/" + i.id}
                alt={i.alt || i.name}
              />
              <figcaption>
                {i.name} · {i.width} × {i.height}
              </figcaption>
              <small>
                {i.bytes.toLocaleString()} bytes ·{" "}
                {new Date(i.created).toLocaleDateString()} · Direct references
                in {i.drafts} drafts, {i.components} components and {i.records}{" "}
                records
              </small>
              {edit && (
                <details>
                  <summary>Image details</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const values = new FormData(e.currentTarget);
                      void run(async () => {
                        const output = String(values.get("format")),
                          format = output.replace("save-", ""),
                          width = Number(values.get("width"));
                        const blob = await convertImage(
                          url(i),
                          width,
                          format,
                          Number(values.get("quality")) / 100,
                        );
                        const filename =
                          width +
                          "w-" +
                          i.name.replace(/\.[^.]+$/, "").slice(0, 62) +
                          "." +
                          format;
                        if (format === "png") {
                          if (width >= i.width)
                            throw Error(
                              "Choose a width smaller than the original.",
                            );
                          await upload(blob, filename);
                          await refresh();
                        } else if (onFile && output.startsWith("save-")) {
                          const saved = await saveResource(
                            base + "files",
                            new File([blob], filename, { type: blob.type }),
                          );
                          onFile(saved.id);
                        } else {
                          const download = document.createElement("a");
                          download.href = URL.createObjectURL(blob);
                          download.download = filename;
                          download.click();
                          setTimeout(
                            () => URL.revokeObjectURL(download.href),
                            30000,
                          );
                        }
                      });
                    }}
                  >
                    <label>
                      Output width
                      <input
                        type="number"
                        required
                        min={1}
                        max={i.width}
                        defaultValue={Math.max(1, Math.floor(i.width / 2))}
                        name="width"
                      />
                    </label>
                    <label>
                      Output format
                      <select name="format">
                        <option value="png">Save smaller PNG in library</option>
                        {onFile && (
                          <>
                            <option value="save-webp">
                              Save WebP in Files
                            </option>
                            <option value="save-avif">
                              Save AVIF in Files
                            </option>
                          </>
                        )}
                        <option value="webp">Download WebP</option>
                        <option value="avif">Download AVIF</option>
                      </select>
                    </label>
                    <label>
                      Conversion quality (%)
                      <input
                        required
                        type="number"
                        min={1}
                        max={100}
                        defaultValue={82}
                        name="quality"
                      />
                    </label>
                    <button disabled={busy}>Convert image</button>
                  </form>
                  <form
                    key={i.version}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      void run(async () => {
                        await api(base + "media/" + i.id + "/details", {
                          version: i.version,
                          folder: data.get("folder"),
                          alt: data.get("alt"),
                        });
                        await refresh();
                      });
                    }}
                  >
                    <label>
                      Folder
                      <input
                        name="folder"
                        defaultValue={i.folder}
                        maxLength={64}
                      />
                    </label>
                    <label>
                      Default alt text
                      <input name="alt" defaultValue={i.alt} maxLength={300} />
                    </label>
                    <button disabled={busy}>Save details</button>
                  </form>
                  <button
                    onClick={() => {
                      C(i);
                      X(50);
                      Y(50);
                      Z(1);
                      A(1);
                    }}
                  >
                    Crop image
                  </button>
                </details>
              )}
              {pick && <button onClick={() => pick(i)}>Select image</button>}
            </figure>
          ))}
      </div>
    </>
  );
}

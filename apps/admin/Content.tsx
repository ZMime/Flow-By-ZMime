import type { Registry } from "../../packages/sdk/extensions";
import { materialize, DraftImport, type Imported } from "./DraftImport";
import { translationStatus } from "../../packages/engine/coverage";
import { uploadImage, convertImage } from "./imageTools";
import { readRecords } from "../../packages/core/records";
import { Files } from "./Files";
import { useEffect, useState, lazy, Suspense } from "react";
import {
  Copy,
  FileText,
  Image,
  Newspaper,
  Database,
  Plus,
  ChevronRight,
} from "lucide-react";
import { can, type Site } from "../../packages/core";
import {
  element,
  type Summary,
  type Page,
  type Asset,
} from "../../packages/engine";
import { Modal, api, useTask, Submit } from "./ui";
const Designer = lazy(() => import("../designer/Designer"));
export default function Content({ site }: { site: Site }) {
  const [downloading, download] = useState(false);
  const [imported, source] = useState<Imported | null>();
  const [duplicate, setDuplicate] = useState<Summary>();
  const [tab, T] = useState("Pages"),
    [pages, P] = useState<
      (Summary & { language: string | null; translationKey: string | null })[]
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
    void run(refresh);
  }, [site.id]);
  async function open(id: string) {
    E(await api<Page>(base + "pages/" + id));
  }
  if (editing)
    return (
      <Suspense fallback={<p>Opening designer…</p>}>
        <Designer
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
      <div className="tabs">
        {[FileText, Newspaper, Image, Database].map((Icon, i) => {
          const name = ["Pages", "Blog", "Media", "Collections"][i];
          return (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => T(name)}
            >
              <Icon />
              {name}
            </button>
          );
        })}
      </div>
      {tab === "Media" ? (
        <>
          <Files base={base} edit={edit} />
          <Media base={base} edit={edit} />
        </>
      ) : tab === "Collections" ? (
        <Collections base={base} edit={edit} />
      ) : (
        <>
          <div className="spread">
            <h2>{post ? "Blog posts" : "Website pages"}</h2>
            {edit && (
              <button
                className="primary"
                onClick={() => {
                  source(undefined);
                  setDuplicate(undefined);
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
                {edit && (
                  <a
                    aria-label={"Export JSON " + p.title}
                    href={"/api/v1/" + base + "pages/" + p.id + "?format=json"}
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
          {!pages.some((p) => p.kind === (post ? "post" : "page")) && (
            <p>No {post ? "posts" : "pages"} yet.</p>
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
                          document: {
                            schema: 1,
                            noindex: false,
                            ...(await materialize(
                              base,
                              title,
                              (post ? "blog/" : "") + f.get("slug"),
                              imported,
                            )),
                          },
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
                      pattern="[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*"
                    />
                  </label>
                </div>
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
    </section>
  );
}
export function Media({
  base,
  edit,
  pick,
}: {
  base: string;
  edit: boolean;
  pick?: (asset: Asset) => void;
}) {
  type Photo = Asset & {
    version: number;
    folder: string;
    drafts: number;
    components: number;
    created: number;
  };
  const [selected, select] = useState<Photo[]>([]),
    [destination, setDestination] = useState("");
  const [items, I] = useState<Photo[]>([]),
    [q, Q] = useState(""),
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
                in {i.drafts} drafts and {i.components} components
              </small>
              {edit && (
                <details>
                  <summary>Image details</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const values = new FormData(e.currentTarget);
                      void run(async () => {
                        const format = String(values.get("format")),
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
                        <option value="webp">Download WebP</option>
                        <option value="avif">Download AVIF</option>
                      </select>
                    </label>
                    <label>
                      Download quality (%)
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
type Field = {
  options?: string[];
  label: string;
  type: string;
  required: boolean;
};
type Collection = { name: string; id: string; fields: Field[] };
type Item = {
  id: string;
  data: (string | boolean | number | null)[];
  version: number;
};
function Collections({ base, edit }: { base: string; edit: boolean }) {
  const [registry, setRegistry] = useState<Registry>();
  const [preview, P] = useState<{ request: string; rows: Item["data"][] }>();
  const [notice, N] = useState("");
  const [list, L] = useState<Collection[]>([]),
    [current, C] = useState<Collection>(),
    [items, I] = useState<Item[]>([]),
    [offset, O] = useState(0),
    [modal, M] = useState(""),
    [fields, F] = useState<Field[]>([]),
    [item, A] = useState<Item>();
  const { run, busy, error } = useTask(),
    url = base + "collections";
  const refresh = async () => L(await api(url));
  useEffect(() => {
    void run(refresh);
  }, []);
  async function read(c: Collection, n = 0) {
    I(await api(url + "/" + c.id + "?offset=" + n));
    C(c);
    O(n);
  }
  function field() {
    F((f) => [...f, { label: "", type: "text", required: true }]);
  }
  return (
    <>
      <div className="spread">
        <h2>{current?.name || "Collections"}</h2>
        {edit && (
          <button
            className="primary"
            onClick={() => {
              F([]);
              field();
              if (!current)
                void run(async () =>
                  setRegistry(await api(base + "extensions")),
                );
              A(undefined);
              M(current ? "New item" : "New collection");
            }}
          >
            <Plus />
            {current ? "New item" : "New collection"}
          </button>
        )}
      </div>
      {!current ? (
        list.length ? (
          list.map((c) => (
            <button
              className="listing"
              key={c.id}
              onClick={() => run(() => read(c))}
            >
              {c.name}
              <small>{c.fields.length} fields</small>
            </button>
          ))
        ) : (
          <p>No collections yet.</p>
        )
      ) : (
        <>
          <button
            disabled={busy}
            onClick={() => {
              C(undefined);
              P(undefined);
              N("");
            }}
          >
            All collections
          </button>
          {edit && (
            <a
              href={"/api/v1/" + url + "/" + current.id + "?format=csv"}
              download
            >
              Export collection CSV
            </a>
          )}
          {edit && (
            <a
              href={"/api/v1/" + url + "/" + current.id + "?format=json"}
              download
            >
              Export collection JSON
            </a>
          )}
          {edit && (
            <details className="listing">
              <summary>Import records</summary>
              <p>
                Choose JSON arrays or CSV with matching column headers, up to 40
                records. Use true or false for checkboxes. Keep fields in this
                order.
              </p>
              <p>
                {current.fields
                  .map((f) => f.label + " (" + f.type + ")")
                  .join(" · ")}
              </p>
              <label>
                Records file
                <input
                  type="file"
                  accept=".json,.csv"
                  disabled={busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    P(undefined);
                    N("");
                    if (file)
                      void run(async () => {
                        if (file.size > 240000)
                          throw Error("Choose a file under 240 KB.");
                        const request = crypto.randomUUID();
                        const result = await api<{ rows: Item["data"][] }>(
                          url + "/" + current.id + "/import",
                          {
                            request,
                            rows: /\.csv$/i.test(file.name)
                              ? readRecords(await file.text(), current.fields)
                              : JSON.parse(await file.text()),
                            dryRun: true,
                          },
                        );
                        P({ request, rows: result.rows });
                      });
                  }}
                />
              </label>
              {preview && (
                <>
                  <h3>Review {preview.rows.length} records</h3>
                  <div style={{ maxHeight: 260, overflow: "auto" }}>
                    <table>
                      <thead>
                        <tr>
                          {current.fields.map((f) => (
                            <th key={f.label}>{f.label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preview.rows.map((r, i) => (
                          <tr key={i}>
                            {r.map((v, k) => (
                              <td key={k}>{String(v ?? "—")}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api(url + "/" + current.id + "/import", {
                          ...preview,
                          dryRun: false,
                        });
                        P(undefined);
                        N("Imported " + preview.rows.length + " records");
                        await read(current);
                      })
                    }
                  >
                    Append records
                  </button>
                  <button disabled={busy} onClick={() => P(undefined)}>
                    Cancel import
                  </button>
                </>
              )}
              {notice && <p role="status">{notice}</p>}
            </details>
          )}
          {items.map((i) => (
            <div className="listing" key={i.id}>
              {current.fields.map((f, k) => (
                <span key={k}>
                  {f.label} ·{" "}
                  {f.type === "multiple"
                    ? JSON.parse(String(i.data[k] ?? "[]")).join(", ")
                    : String(i.data[k] ?? "")}
                </span>
              ))}
              {edit && (
                <button
                  onClick={() => {
                    A(i);
                    M("Edit item");
                  }}
                >
                  Edit
                </button>
              )}
            </div>
          ))}
          <div className="row">
            {offset > 0 && (
              <button onClick={() => run(() => read(current, offset - 25))}>
                Previous
              </button>
            )}
            {items.length === 25 && (
              <button onClick={() => run(() => read(current, offset + 25))}>
                Next
              </button>
            )}
          </div>
        </>
      )}
      {modal ? (
        <Modal title={modal} close={() => M("")}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(async () => {
                if (current) {
                  await api(url + "/" + current.id, {
                    item: item?.id,
                    version: item?.version,
                    data: current.fields.map(({ type }, i) => {
                      if (type === "multiple") {
                        const values = f.getAll(String(i));
                        return values.length ? JSON.stringify(values) : null;
                      }
                      const v = f.get(String(i));
                      return type === "boolean"
                        ? !!v
                        : !v
                          ? null
                          : type === "number"
                            ? Number(v)
                            : v;
                    }),
                  });
                  await read(current, item ? offset : 0);
                } else {
                  await api(url, { name: f.get("name"), fields });
                  await refresh();
                }
                M("");
              });
            }}
          >
            {current ? (
              current.fields.map(({ label, type, required, options }, i) =>
                type === "json" ? (
                  <label key={i}>
                    {label}
                    <textarea
                      name={String(i)}
                      required={required}
                      maxLength={3000}
                      defaultValue={String(item?.data[i] ?? "")}
                    />
                  </label>
                ) : type === "choice" || type === "multiple" ? (
                  <label key={i}>
                    {label}
                    <select
                      name={String(i)}
                      required={required}
                      multiple={type === "multiple"}
                      defaultValue={
                        type === "multiple"
                          ? JSON.parse(String(item?.data[i] ?? "[]"))
                          : String(item?.data[i] ?? "")
                      }
                    >
                      {type === "choice" && (
                        <option value="">Choose a value</option>
                      )}
                      {options?.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label key={i}>
                    {label}
                    <input
                      name={String(i)}
                      type={
                        type === "boolean"
                          ? "checkbox"
                          : type === "video"
                            ? "url"
                            : type === "color" || type === "slug"
                              ? "text"
                              : type
                      }
                      pattern={
                        type === "color"
                          ? "#[a-fA-F0-9]{6}"
                          : type === "slug"
                            ? "[a-z0-9]+(-[a-z0-9]+)*"
                            : type === "video"
                              ? "https://.*"
                              : undefined
                      }
                      placeholder={
                        type === "color"
                          ? "#336699"
                          : type === "slug"
                            ? "example-slug"
                            : type === "video"
                              ? "https://"
                              : undefined
                      }
                      defaultChecked={type === "boolean" && !!item?.data[i]}
                      defaultValue={
                        type !== "boolean"
                          ? String(item?.data[i] ?? "")
                          : undefined
                      }
                      required={required && type !== "boolean"}
                    />
                  </label>
                ),
              )
            ) : (
              <>
                <label>
                  Collection name
                  <input name="name" required />
                </label>
                {fields.map((f, i) => {
                  const patch = (v: Partial<Field>) =>
                    F(fields.map((a, k) => (k === i ? { ...a, ...v } : a)));
                  return (
                    <div className="pair" key={i}>
                      <label>
                        Field name
                        <input
                          value={f.label}
                          onChange={(e) => patch({ label: e.target.value })}
                          required
                        />
                      </label>
                      <label>
                        Type
                        <select
                          value={f.type}
                          onChange={(e) =>
                            patch({ type: e.target.value, options: undefined })
                          }
                        >
                          <option value="choice">Select</option>
                          <option value="multiple">Multi-select</option>
                          <option value="datetime-local">Date and time</option>
                          {[
                            "text",
                            "number",
                            "boolean",
                            "email",
                            "url",
                            "color",
                            "video",
                            "json",
                            "slug",
                          ].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </label>
                      {(f.type === "choice" || f.type === "multiple") && (
                        <label>
                          Options, one per line
                          <textarea
                            required
                            value={f.options?.join("\n") ?? ""}
                            onChange={(e) =>
                              patch({ options: e.target.value.split("\n") })
                            }
                          />
                          <small>Enter 2 to 20 distinct options.</small>
                        </label>
                      )}
                      <label>
                        Required
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={(e) =>
                            patch({ required: e.target.checked })
                          }
                        />
                      </label>
                    </div>
                  );
                })}
                {fields.length < 20 &&
                  registry?.items.map(
                    ({ manifest: m, enabled }) =>
                      enabled &&
                      m.choice && (
                        <button
                          type="button"
                          key={m.id}
                          onClick={() =>
                            F((list) => [
                              ...list,
                              {
                                type: "choice",
                                label: m.choice!.label,
                                options: m.choice!.options,
                                required: true,
                              },
                            ])
                          }
                        >
                          Add {m.choice.label} · {m.name}
                        </button>
                      ),
                  )}
                {fields.length < 20 && (
                  <button type="button" onClick={field}>
                    Add field
                  </button>
                )}
              </>
            )}
            {error}
            <Submit busy={busy}>Save</Submit>
          </form>
        </Modal>
      ) : (
        error
      )}
    </>
  );
}

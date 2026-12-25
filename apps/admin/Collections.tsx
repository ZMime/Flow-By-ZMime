import { segmentPattern } from "../../packages/engine/paths";
import type { Registry } from "../../packages/sdk/extensions";
import { readRecords } from "../../packages/core/records";
import { useEffect, useState, lazy, Suspense } from "react";
import { Plus } from "lucide-react";
import { Modal, api, useTask, Submit } from "./ui";
import { element, type Block } from "../../packages/engine";
const Rich = lazy(() => import("../designer/Rich"));
function RichCell({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: unknown;
}) {
  const [doc, setDoc] = useState<Block["rich"]>(() =>
    typeof value === "string" ? JSON.parse(value) : undefined,
  );
  const filled = doc?.content.some((p) =>
    p.content?.some((t) => t.text.trim()),
  );
  return (
    <fieldset>
      <legend>{label}</legend>
      <input
        type="hidden"
        name={name}
        value={filled ? JSON.stringify(doc) : ""}
      />
      <Suspense fallback={<p>Loading editor…</p>}>
        <Rich
          block={{ ...element("rich"), rich: doc }}
          update={(change) => setDoc(change.rich)}
        />
      </Suspense>
    </fieldset>
  );
}
type LibraryItem = { id: string; name: string; alt?: string };
type Field = {
  initial?: string | boolean | number;
  whenChecked?: number;
  target?: { collection: string; field: number };
  options?: string[];
  label: string;
  type: string;
  required: boolean;
};
type Collection = { name: string; id: string; fields: Field[] };
type Item = {
  display?: unknown[];
  id: string;
  data: (string | boolean | number | null)[];
  version: number;
};
function RecordPicker({
  url,
  target,
  label,
  value,
  many,
  name,
  required,
}: {
  url: string;
  target: NonNullable<Field["target"]>;
  label: string;
  value: Item["data"][number] | undefined;
  many: boolean;
  name: string;
  required: boolean;
}) {
  const [chosen, setChosen] = useState<string[]>(() =>
    value ? (many ? JSON.parse(String(value)) : [String(value)]) : [],
  );
  const [rows, setRows] = useState<Item[]>([]);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void api<Item[]>(
        url +
          "/" +
          target.collection +
          "?offset=" +
          offset +
          "&column=" +
          target.field +
          "&search=" +
          encodeURIComponent(search),
      )
        .then((result) => {
          if (!active) return;
          setError(false);
          setRows(result);
          setNames((prev) => ({
            ...prev,
            ...Object.fromEntries(
              result.map((r) => [r.id, String(r.data[target.field] ?? "")]),
            ),
          }));
        })
        .catch(() => {
          if (active) setError(true);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [url, target, offset, search]);
  return (
    <fieldset>
      <legend>
        {label}
        {required ? " (required)" : ""}
      </legend>
      {chosen.map((id) => (
        <span key={id}>
          <input type="hidden" name={name} value={id} />
          <button
            type="button"
            onClick={() => setChosen(chosen.filter((x) => x !== id))}
          >
            Remove {names[id] || id}
          </button>
        </span>
      ))}
      <label>
        Search linked records
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setOffset(0);
            setSearch(e.target.value);
          }}
        />
      </label>
      {error && <p role="alert">Could not load linked records.</p>}
      <div style={{ maxHeight: 180, overflowY: "auto" }}>
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            disabled={chosen.includes(r.id) || (many && chosen.length >= 20)}
            onClick={() => setChosen(many ? [...chosen, r.id] : [r.id])}
          >
            {names[r.id] || "Empty"} · {r.id.slice(0, 8)}
          </button>
        ))}
      </div>
      {offset > 0 && (
        <button type="button" onClick={() => setOffset(offset - 25)}>
          Previous records
        </button>
      )}
      {rows.length === 25 && (
        <button type="button" onClick={() => setOffset(offset + 25)}>
          More records
        </button>
      )}
    </fieldset>
  );
}
export default function Collections({
  base,
  initial,
  pages,
  edit,
}: {
  base: string;
  initial?: string;
  pages: boolean;
  edit: boolean;
}) {
  const [images, setImages] = useState<LibraryItem[]>([]);
  const [files, setFiles] = useState<LibraryItem[]>([]);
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
    void run(async () => {
      const all = await api<Collection[]>(url);
      L(all);
      const target = all.find((c) => c.id === initial);
      if (target) await read(target);
    });
  }, []);
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [marked, mark] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  async function read(c: Collection, n = 0, query = filter) {
    if (current?.id !== c.id) {
      if (c.fields.some((f) => f.type === "image" || f.type === "images"))
        setImages(await api(base + "media"));
      if (c.fields.some((f) => f.type === "file" || f.type === "clip"))
        setFiles(
          (await api<LibraryItem[]>(base + "files")).filter((x) =>
            /\.(pdf|txt|mp4)$/.test(x.id),
          ),
        );
    }
    I(await api(url + "/" + c.id + "?format=editor&offset=" + n + query));
    mark([]);
    setFilter(query);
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
              setChecked({});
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
              setFilter("");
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
            </details>
          )}
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const params = new URLSearchParams();
              new FormData(e.currentTarget).forEach((v, k) => {
                if (v) params.set(k, String(v));
              });
              if (
                !params.has("column") &&
                ["ascending", "descending"].includes(params.get("order") ?? "")
              )
                params.set("column", "0");
              void run(() => read(current, 0, "&" + params.toString()));
            }}
          >
            <label>
              Search records
              <input type="search" name="search" maxLength={100} />
            </label>
            <label>
              Field
              <select name="column">
                <option value="">All fields</option>
                {current.fields.map((f, i) => (
                  <option key={i} value={i}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sort
              <select name="order">
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="ascending">Field ascending</option>
                <option value="descending">Field descending</option>
              </select>
            </label>
            <label>
              <input name="exact" type="checkbox" value="true" />
              Exact match
            </label>
            <button disabled={busy}>Apply filters</button>
          </form>
          {notice && <p role="status">{notice}</p>}
          {items.length === 0 && <p>No matching records.</p>}
          {edit && items.length > 0 && (
            <div className="row">
              <button
                disabled={busy}
                onClick={() =>
                  mark(
                    marked.length === items.length
                      ? []
                      : items.map((i) => i.id),
                  )
                }
              >
                {marked.length === items.length
                  ? "Clear selection"
                  : "Select this page"}
              </button>
              <button
                disabled={!marked.length || busy}
                onClick={() => M("Edit selected records")}
              >
                Edit selected ({marked.length})
              </button>
              {pages && (
                <button
                  disabled={busy || !marked.length}
                  onClick={() => M("Create draft pages")}
                >
                  Create draft pages
                </button>
              )}
            </div>
          )}
          {items.map((i, index) => (
            <div className="listing" key={i.id}>
              {edit && (
                <label>
                  <input
                    type="checkbox"
                    checked={marked.includes(i.id)}
                    onChange={(e) =>
                      mark(
                        e.target.checked
                          ? [...marked, i.id]
                          : marked.filter((id) => id !== i.id),
                      )
                    }
                  />{" "}
                  Select record {offset + index + 1}
                </label>
              )}
              {edit && (
                <RecordHistory
                  key={i.id + i.version}
                  url={url + "/" + current.id + "/items/" + i.id + "/versions"}
                  item={i}
                  fields={current.fields}
                  saved={() => read(current, offset)}
                />
              )}
              {current.fields.map((f, k) => (
                <span key={k}>
                  {f.label} · {String(i.display?.[k] ?? i.data[k] ?? "")}
                </span>
              ))}
              {edit && (
                <button
                  onClick={() => {
                    setChecked({});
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
      {modal === "Create draft pages" && current ? (
        <RecordPages
          current={current}
          items={items.filter((i) => marked.includes(i.id))}
          url={url + "/" + current.id + "/pages"}
          close={() => M("")}
          saved={() => {
            M("");
            mark([]);
            N("Drafts created. Review them in Pages.");
          }}
        />
      ) : modal === "Edit selected records" && current ? (
        <BulkRecords
          collection={current}
          url={url + "/" + current.id + "/bulk"}
          items={items.filter((i) => marked.includes(i.id))}
          close={() => M("")}
          saved={async () => {
            await read(current, offset);
            M("");
          }}
        />
      ) : modal ? (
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
                    data: current.fields.map(({ type, whenChecked }, i) => {
                      if (
                        whenChecked !== undefined &&
                        !f.has(String(whenChecked))
                      )
                        return null;
                      if (
                        type === "multiple" ||
                        type === "references" ||
                        type === "images"
                      ) {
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
              current.fields.map(
                (
                  {
                    label,
                    type,
                    required,
                    options,
                    target,
                    initial,
                    whenChecked,
                  },
                  i,
                ) =>
                  whenChecked !== undefined &&
                  !(
                    checked[whenChecked] ??
                    item?.data[whenChecked] ??
                    current.fields[whenChecked].initial
                  ) ? null : type === "rich" ? (
                    <RichCell
                      key={i}
                      label={label}
                      name={String(i)}
                      value={item?.data[i]}
                    />
                  ) : ["image", "images", "file", "clip"].includes(type) ? (
                    <label key={i}>
                      {label}
                      <select
                        name={String(i)}
                        required={required}
                        multiple={type === "images"}
                        defaultValue={
                          type === "images"
                            ? JSON.parse(String(item?.data[i] ?? "[]"))
                            : String(item?.data[i] ?? "")
                        }
                      >
                        {type !== "images" && (
                          <option value="">
                            Choose{" "}
                            {type === "clip"
                              ? "a video"
                              : type === "file"
                                ? "a document"
                                : "an image"}
                          </option>
                        )}
                        {(type === "clip"
                          ? files.filter((x) => x.id.endsWith(".mp4"))
                          : type === "file"
                            ? files.filter((x) => !x.id.endsWith(".mp4"))
                            : images
                        ).map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name} · {x.id.slice(0, 8)}
                          </option>
                        ))}
                      </select>
                      <small>
                        {type === "clip"
                          ? "Upload MP4 clips in Media."
                          : type === "file"
                            ? "Upload PDF or text documents in Media."
                            : "Set image descriptions in Media."}
                        {type === "images" ? " Select up to 12 images." : ""}
                      </small>
                    </label>
                  ) : target ? (
                    <RecordPicker
                      key={i}
                      url={url}
                      target={target}
                      label={label}
                      value={item?.data[i]}
                      many={type === "references"}
                      name={String(i)}
                      required={required}
                    />
                  ) : type === "json" ? (
                    <label key={i}>
                      {label}
                      <textarea
                        name={String(i)}
                        required={required}
                        maxLength={3000}
                        defaultValue={String(item?.data[i] ?? initial ?? "")}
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
                            : String(item?.data[i] ?? initial ?? "")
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
                              ? segmentPattern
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
                        onChange={
                          type === "boolean"
                            ? (e) =>
                                setChecked({
                                  ...checked,
                                  [i]: e.target.checked,
                                })
                            : undefined
                        }
                        defaultChecked={
                          type === "boolean" && !!(item?.data[i] ?? initial)
                        }
                        defaultValue={
                          type !== "boolean"
                            ? String(item?.data[i] ?? initial ?? "")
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
                    F(
                      fields.map((a, k) =>
                        k === i
                          ? { ...a, ...v }
                          : a.whenChecked === i &&
                              ((v.type !== undefined && v.type !== "boolean") ||
                                v.whenChecked !== undefined)
                            ? { ...a, whenChecked: undefined }
                            : a,
                      ),
                    );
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
                            patch({
                              type: e.target.value,
                              options: undefined,
                              target: undefined,
                              initial: undefined,
                            })
                          }
                        >
                          <option value="rich">Rich text</option>
                          <option value="image">Image</option>
                          <option value="images">Image gallery</option>
                          <option value="file">Document</option>
                          <option value="clip">Hosted video (MP4)</option>
                          <option value="reference">Reference</option>
                          <option value="references">Multi-reference</option>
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
                      {(f.type === "reference" || f.type === "references") && (
                        <label>
                          Linked collection and display field
                          <select
                            required
                            value={
                              f.target
                                ? f.target.collection + "/" + f.target.field
                                : ""
                            }
                            onChange={(e) => {
                              const [collection, field] =
                                e.target.value.split("/");
                              patch({
                                target: collection
                                  ? { collection, field: Number(field) }
                                  : undefined,
                              });
                            }}
                          >
                            <option value="">Choose a display field</option>
                            {list.flatMap((c) =>
                              c.fields.map(
                                (col, k) =>
                                  !col.target &&
                                  ![
                                    "json",
                                    "multiple",
                                    "file",
                                    "clip",
                                    "image",
                                    "images",
                                    "rich",
                                  ].includes(col.type) && (
                                    <option
                                      key={c.id + k}
                                      value={c.id + "/" + k}
                                    >
                                      {c.name} · {col.label}
                                    </option>
                                  ),
                              ),
                            )}
                          </select>
                          <small>
                            Publishing this field shows the selected value from
                            each linked record.
                          </small>
                        </label>
                      )}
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
                      {fields
                        .slice(0, i)
                        .some(
                          (other) =>
                            other.type === "boolean" &&
                            other.whenChecked === undefined,
                        ) && (
                        <label>
                          Show field
                          <select
                            value={f.whenChecked ?? ""}
                            onChange={(e) =>
                              patch({
                                whenChecked:
                                  e.target.value === ""
                                    ? undefined
                                    : Number(e.target.value),
                              })
                            }
                          >
                            <option value="">Always</option>
                            {fields.slice(0, i).map(
                              (other, index) =>
                                other.type === "boolean" &&
                                other.whenChecked === undefined && (
                                  <option key={index} value={index}>
                                    When {other.label || "field " + (index + 1)}{" "}
                                    is checked
                                  </option>
                                ),
                            )}
                          </select>
                        </label>
                      )}
                      {f.type === "boolean" ? (
                        <label>
                          Default value
                          <select
                            value={String(f.initial ?? "")}
                            onChange={(e) =>
                              patch({
                                initial:
                                  e.target.value === ""
                                    ? undefined
                                    : e.target.value === "true",
                              })
                            }
                          >
                            <option value="">No default</option>
                            <option value="true">Checked</option>
                            <option value="false">Unchecked</option>
                          </select>
                        </label>
                      ) : (
                        ![
                          "multiple",
                          "reference",
                          "references",
                          "file",
                          "clip",
                          "image",
                          "images",
                          "rich",
                        ].includes(f.type) && (
                          <label>
                            Default value
                            <input
                              type={f.type === "number" ? "number" : "text"}
                              step="any"
                              maxLength={3000}
                              value={String(f.initial ?? "")}
                              onChange={(e) =>
                                patch({
                                  initial:
                                    e.target.value === ""
                                      ? undefined
                                      : f.type === "number"
                                        ? Number(e.target.value)
                                        : e.target.value,
                                })
                              }
                            />
                          </label>
                        )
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

function BulkRecords({
  collection,
  items,
  url,
  close,
  saved,
}: {
  collection: Collection;
  items: Item[];
  url: string;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const { busy, run, error } = useTask();
  const [column, setColumn] = useState(0);
  const field = collection.fields[column];
  const [review, setReview] = useState<{
    value: Item["data"][number];
    changes: { id: string; prior: Item["data"]; data: Item["data"] }[];
  }>();
  const payload = {
    items: items.map(({ id, version }) => ({ id, version })),
    column,
  };
  return (
    <Modal title="Edit selected records" close={close}>
      {review ? (
        <>
          <p>Review {items.length} records. Hidden fields will be cleared.</p>
          {review.changes.map((row, i) => (
            <div className="listing" key={row.id}>
              <strong>
                Record {i + 1} · {row.id.slice(0, 8)}
              </strong>
              {row.data.map((next, k) =>
                row.prior[k] === next ? null : (
                  <p key={k}>
                    {collection.fields[k].label} ·{" "}
                    {String(row.prior[k] ?? "Empty")} →{" "}
                    {String(next ?? "Empty")}
                  </p>
                ),
              )}
            </div>
          ))}
          <button disabled={busy} onClick={() => setReview(undefined)}>
            Back to edit
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api(url, {
                  ...payload,
                  value: review.value,
                  preview: false,
                });
                await saved();
              })
            }
          >
            Apply to {items.length} records
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const raw = String(
              new FormData(e.currentTarget).get("value") ?? "",
            );
            const value =
              raw === ""
                ? null
                : field.type === "boolean"
                  ? raw === "true"
                  : field.type === "number"
                    ? Number(raw)
                    : raw;
            void run(async () => {
              const result = await api<{
                changes: NonNullable<typeof review>["changes"];
              }>(url, { ...payload, value });
              setReview({ value, changes: result.changes });
            });
          }}
        >
          <label>
            Field to update
            <select
              value={column}
              onChange={(e) => setColumn(Number(e.target.value))}
            >
              {collection.fields.map((f, i) => (
                <option key={i} value={i}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Replacement value
            {field.type === "boolean" || field.type === "choice" ? (
              <select key={column} name="value">
                <option value="">Empty or default</option>
                {(field.options ?? ["true", "false"]).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <input
                key={column}
                name="value"
                type={field.type === "number" ? "number" : "text"}
                step="any"
              />
            )}
          </label>
          {field.type === "rich" && (
            <p>
              Enter a Flow rich text JSON document. Use Edit on an individual
              record for the visual editor.
            </p>
          )}
          {["image", "file", "clip"].includes(field.type) && (
            <p>Enter the library ID from the record export.</p>
          )}
          {field.type === "images" && (
            <p>Enter a JSON array of image IDs from the record export.</p>
          )}
          {field.type === "reference" && <p>Enter a record UUID.</p>}
          {["multiple", "references"].includes(field.type) && (
            <p>
              Enter a JSON array of{" "}
              {field.target ? "record UUIDs" : "option names"}.
            </p>
          )}
          <Submit busy={busy}>Review changes</Submit>
        </form>
      )}
      {error}
    </Modal>
  );
}

function RecordPages({
  current,
  items,
  url,
  close,
  saved,
}: {
  current: Collection;
  items: Item[];
  url: string;
  close: () => void;
  saved: () => void;
}) {
  const { run, busy, error } = useTask();
  const [review, setReview] = useState<{
    pages: { title: string; slug: string; details: string[] }[];
    input: object;
  }>();
  const choices = current.fields.flatMap((field, i) =>
    ["text", "slug", "number", "choice", "datetime-local"].includes(field.type)
      ? [{ ...field, i }]
      : [],
  );
  return (
    <Modal title="Create draft pages" close={close}>
      <p>
        Copy the selected records into independent drafts. Later record edits
        will leave these drafts unchanged. Only include fields intended for
        publication.
      </p>
      {review ? (
        <>
          <h3>Review drafts</h3>
          {review.pages.map((p) => (
            <section key={p.slug}>
              <strong>
                {p.title} · /{p.slug}
              </strong>
              {p.details.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </section>
          ))}
          <button disabled={busy} onClick={() => setReview(undefined)}>
            Change fields
          </button>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api(url, { ...review.input, preview: false });
                saved();
              })
            }
          >
            Create {items.length} drafts
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const input = {
              items: items.map(({ id, version }) => ({ id, version })),
              pattern: data.get("pattern"),
              title: Number(data.get("title")),
              slug: Number(data.get("slug")),
              body: data.getAll("body").map(Number),
            };
            void run(async () => {
              const { pages } = await api<{
                pages: { title: string; slug: string; details: string[] }[];
              }>(url, input);
              setReview({ input, pages });
            });
          }}
        >
          <label>
            Address pattern
            <input
              required
              name="pattern"
              maxLength={160}
              defaultValue="products/{slug}"
            />
          </label>
          <p>Include {"{slug}"} once. Leave off the leading slash.</p>
          {["title", "slug"].map((key) => (
            <label key={key}>
              {key === "title" ? "Page title field" : "Address field"}
              <select
                name={key}
                required
                defaultValue={
                  choices.find(
                    (f) => f.type === (key === "title" ? "text" : "slug"),
                  )?.i
                }
              >
                {choices.map((f) => (
                  <option key={f.i} value={f.i}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <fieldset>
            <legend>Include up to six details</legend>
            {choices.map((f) => (
              <label key={f.i}>
                <input type="checkbox" name="body" value={f.i} />
                {f.label}
              </label>
            ))}
          </fieldset>
          <Submit busy={busy}>Review drafts</Submit>
        </form>
      )}
      {error}
    </Modal>
  );
}

function RecordHistory({
  url,
  item,
  fields,
  saved,
}: {
  url: string;
  item: Item;
  fields: Field[];
  saved: () => Promise<void>;
}) {
  const [open, show] = useState(false),
    [selected, pick] = useState<Pick<Item, "version" | "data">>(),
    [history, set] = useState<{
      versions: { version: number; recorded: number | null }[];
      more: boolean;
    }>();
  const { busy, run, error } = useTask();
  function load(before?: number) {
    void run(async () => {
      const page = await api<NonNullable<typeof history>>(
        url + (before ? "?before=" + before : ""),
      );
      set({
        versions: [
          ...(before && history ? history.versions : []),
          ...page.versions,
        ],
        more: page.more,
      });
    });
  }
  return (
    <>
      <button
        onClick={() => {
          show(true);
          pick(undefined);
          load();
        }}
      >
        Record history
      </button>
      {open && (
        <Modal
          title="Record history"
          close={() => {
            if (!busy) show(false);
          }}
        >
          <p>
            Current revision {item.version}. Restoring creates a new draft
            revision. Published pages stay unchanged.
          </p>
          {error}
          {history?.versions.map(({ version, recorded }) => (
            <button
              key={version}
              disabled={busy}
              aria-pressed={version === selected?.version}
              onClick={() =>
                run(async () => pick(await api(url + "/" + version)))
              }
            >
              Revision {version} ·{" "}
              {recorded ? new Date(recorded).toLocaleString() : "At upgrade"}
            </button>
          ))}
          {history?.more && (
            <button
              disabled={busy}
              onClick={() => load(history.versions.at(-1)?.version)}
            >
              Older revisions
            </button>
          )}
          {selected && (
            <>
              <h3>Revision {selected.version}</h3>
              <dl>
                {fields.map((field, i) => (
                  <div key={i}>
                    <dt>{field.label}</dt>
                    <dd>{String(selected.data[i] ?? "—")}</dd>
                    {selected.data[i] !== item.data[i] && (
                      <dd>Current value · {String(item.data[i] ?? "—")}</dd>
                    )}
                  </div>
                ))}
              </dl>
              {selected.version < item.version && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm("Restore these values as a new record revision?")
                    )
                      void run(async () => {
                        await api(url + "/restore", {
                          version: item.version,
                          from: selected.version,
                          confirm: true,
                        });
                        await saved();
                        show(false);
                      });
                  }}
                >
                  Restore revision {selected.version}
                </button>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

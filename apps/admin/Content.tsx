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
  const [duplicate, setDuplicate] = useState<Summary>();
  const [tab, T] = useState("Pages"),
    [pages, P] = useState<Summary[]>([]),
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
        <Media base={base} edit={edit} />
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
                    {p.archived ? "Archived · " : ""}v{p.version}
                  </small>
                  <ChevronRight />
                </button>
                {edit && (
                  <button
                    aria-label={"Duplicate " + p.title}
                    onClick={() => {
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
                            description: "",
                            noindex: false,
                            blocks: [element("h1", title), element("rich")],
                          },
                        });
                    await open(result.id);
                    M(false);
                  });
                }}
              >
                <label>
                  Title
                  <input
                    name="title"
                    required
                    maxLength={80}
                    defaultValue={
                      duplicate ? duplicate.title.slice(0, 73) + " (copy)" : ""
                    }
                  />
                </label>
                <label>
                  Address after {post ? "/blog/" : "/"}
                  <input
                    name="slug"
                    required
                    placeholder="my-story"
                    pattern="[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)*"
                  />
                </label>
                {error}
                <Submit busy={busy}>Create draft</Submit>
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
  const [items, I] = useState<Asset[]>([]),
    [q, Q] = useState("");
  const { run, error, busy } = useTask();
  async function refresh() {
    I(await api(base + "media"));
  }
  useEffect(() => {
    void run(refresh);
  }, [base]);
  return (
    <>
      <div className="spread">
        <h2>Media library</h2>
        {edit && (
          <label>
            Upload a photo
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void run(async () => {
                  if (
                    file.size > 10000000 ||
                    !["image/png", "image/jpeg", "image/webp"].includes(
                      file.type,
                    )
                  )
                    throw Error("Choose a PNG, JPEG or WebP below 10 MB.");
                  const img = await createImageBitmap(file),
                    canvas = document.createElement("canvas");
                  let ratio = Math.min(
                      1,
                      1600 / Math.max(img.width, img.height),
                    ),
                    base64 = "";
                  do {
                    canvas.width = Math.max(1, Math.round(img.width * ratio));
                    canvas.height = Math.max(1, Math.round(img.height * ratio));
                    canvas
                      .getContext("2d")!
                      .drawImage(img, 0, 0, canvas.width, canvas.height);
                    base64 = canvas.toDataURL("image/png").split(",")[1];
                    ratio *= 0.82;
                  } while (base64.length > 230000);
                  img.close();
                  await api(base + "media", {
                    name: file.name.slice(0, 80),
                    base64,
                  });
                  await refresh();
                });
              }}
            />
          </label>
        )}
      </div>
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
      <div className="cards">
        {items
          .filter((i) => i.name.toLowerCase().includes(q.toLowerCase()))
          .map((i) => (
            <figure key={i.id}>
              <img src={"/api/v1/" + base + "media/" + i.id} alt={i.name} />
              <figcaption>
                {i.name} · {i.width} × {i.height}
              </figcaption>
              {pick && <button onClick={() => pick(i)}>Select image</button>}
            </figure>
          ))}
      </div>
    </>
  );
}
type Field = { label: string; type: string; required: boolean };
type Collection = { name: string; id: string; fields: Field[] };
type Item = {
  id: string;
  data: (string | boolean | number | null)[];
  version: number;
};
function Collections({ base, edit }: { base: string; edit: boolean }) {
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
          <button onClick={() => C(undefined)}>All collections</button>
          {items.map((i) => (
            <div className="listing" key={i.id}>
              {current.fields.map((f, k) => (
                <span key={k}>
                  {f.label} · {String(i.data[k] ?? "")}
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
              current.fields.map(({ label, type, required }, i) => (
                <label key={i}>
                  {label}
                  <input
                    name={String(i)}
                    type={type === "boolean" ? "checkbox" : type}
                    defaultChecked={type === "boolean" && !!item?.data[i]}
                    defaultValue={
                      type !== "boolean"
                        ? String(item?.data[i] ?? "")
                        : undefined
                    }
                    required={required && type !== "boolean"}
                  />
                </label>
              ))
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
                          onChange={(e) => patch({ type: e.target.value })}
                        >
                          {["text", "number", "boolean", "email", "url"].map(
                            (t) => (
                              <option key={t}>{t}</option>
                            ),
                          )}
                        </select>
                      </label>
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

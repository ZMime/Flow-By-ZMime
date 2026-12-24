import { useContext } from "react";
import { DesignerReview } from "../admin/Publish";
import { PagePanel, CollectionPanel, RevisionPanel } from "./Panels";
import { canvasDrag } from "./canvasDrag";
import { Selection } from "./Selection";
import { staticEmbed, embedTags } from "../../packages/engine/render";
import { TableEditor } from "./TableEditor";
import {
  pattern,
  patterns,
  type Pattern,
} from "../../packages/engine/patterns";
import { Declarations, HeadEditor } from "./Declarations";
import { AdvancedStyles } from "./AdvancedStyles";
import { Interactions } from "./Interactions";
import { Linked } from "./Components";
import { FormBuilder } from "./FormBuilder";
import { Templates } from "./Templates";
import { LibraryPanel, Binding } from "./Library";
import {
  initial,
  instantiate,
  resolveDocument,
  resolveSiteDocument,
  detach,
  type Design,
  type Collection,
  type RecordsByCollection,
} from "../../packages/engine/design";
import { PageOptions } from "./PageOptions";
import { contrastIssues } from "../../packages/engine/seo";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { useStore } from "zustand";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeft,
  Eye,
  Monitor,
  Tablet,
  Smartphone,
  GripVertical,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Plus,
  History,
} from "lucide-react";
import { can, type Site } from "../../packages/core";
import {
  element,
  doc,
  devices,
  defaultBreakpoints,
  breakpoints,
  tags,
  icons,
  containers,
  tree,
  audit,
  type Asset,
  type Page,
  type Block,
  type Draft,
  type Style,
} from "../../packages/engine";
import { render } from "../../packages/engine/render";
import { Modal, api, useTask } from "../admin/ui";
import {
  componentBlocks,
  presetBlocks,
  type Registry,
} from "../../packages/sdk/extensions";
import { Media } from "../admin/Content";
import { change, history, move } from "./store";
import "./designer.css";
function Commands({
  actions,
  close,
}: {
  actions: [string, () => void][];
  close: () => void;
}) {
  const [filter, search] = useState("");
  const matches = actions.filter(([name]) =>
    name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  function run(action: () => void) {
    close();
    action();
  }
  return (
    <div className="stack">
      <input
        autoFocus
        aria-label="Find a command or layer"
        placeholder="Search commands and layers"
        value={filter}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[0]) run(matches[0][1]);
        }}
      />
      {matches.length ? (
        matches.map(([name, action], i) => (
          <button key={i} onClick={() => run(action)}>
            {name}
          </button>
        ))
      ) : (
        <p>No matches</p>
      )}
    </div>
  );
}
function Layer({
  b,
  active,
  select,
  context,
  disabled,
}: {
  b: Block;
  active: boolean;
  select: () => void;
  context: () => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: b.id, disabled });
  return (
    <div
      className="layer"
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        paddingLeft: b.parent ? 14 : 0,
      }}
    >
      {!disabled && (
        <button aria-label={"Move " + b.tag} {...attributes} {...listeners}>
          <GripVertical />
        </button>
      )}
      <button
        aria-pressed={active}
        onContextMenu={(e) => {
          e.preventDefault();
          context();
        }}
        onClick={select}
      >
        {b.tag} {b.text.slice(0, 13)}
      </button>
    </div>
  );
}
const Rich = lazy(() => import("./Rich"));
function Styles({
  value,
  patch,
}: {
  value: Style;
  patch: (key: keyof Style, v: Style[keyof Style]) => void;
}) {
  const selects = {
    display: [
      "block",
      "inline",
      "inline-block",
      "inline-flex",
      "flex",
      "grid",
      "none",
    ],
    flexDirection: ["row", "column"],
    alignItems: ["center", "start", "end", "stretch"],
    justifyContent: ["center", "start", "end", "space-between"],
    gridTemplateColumns: ["1fr", "1fr 1fr", "1fr 1fr 1fr"],
    fontFamily: ["system-ui", "Georgia", "serif", "monospace"],
    fontWeight: ["400", "500", "600", "700", "800"],
    textAlign: ["left", "center", "right"],
  };
  return (
    <details open>
      <summary>Style</summary>
      <div className="pair">
        {(["color", "backgroundColor"] as const).map((k) => (
          <label key={k}>
            {k === "color" ? "Text color" : "Background"}
            <input
              type="color"
              value={value[k] ?? (k === "color" ? "#22212c" : "#ffffff")}
              onChange={(e) => patch(k, e.target.value)}
            />
            {value[k] && (
              <button onClick={() => patch(k, undefined)}>Clear</button>
            )}
          </label>
        ))}
        {(
          [
            "fontSize",
            "fluidMin",
            "padding",
            "margin",
            "shadow",
            "borderRadius",
            "gap",
          ] as const
        ).map((k) => (
          <label key={k}>
            {k.replace(/[A-Z]/g, (m) => " " + m.toLowerCase())}
            <input
              type="number"
              placeholder={k === "fluidMin" ? "Fixed" : "Auto"}
              key={k + String(value[k])}
              defaultValue={value[k]}
              min={k === "fontSize" || k === "fluidMin" ? 10 : 0}
              max={k === "shadow" ? 48 : 240}
              onBlur={(e) =>
                patch(k, e.target.value ? Number(e.target.value) : undefined)
              }
            />
          </label>
        ))}
        {Object.entries(selects).map(([k, vals]) => (
          <label key={k}>
            {k.replace(/[A-Z]/g, (m) => " " + m.toLowerCase())}
            <select
              value={String(value[k as keyof Style] ?? "")}
              onChange={(e) =>
                patch(k as keyof Style, e.target.value || undefined)
              }
            >
              <option value="">Inherit</option>
              {vals.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <AdvancedStyles value={value} patch={patch} />
    </details>
  );
}
export default function Designer({
  site,
  page,
  switchPage,
  close,
}: {
  site: Site;
  page: Page;
  switchPage: (page: Page) => void;
  close: () => void;
}) {
  const review = useContext(DesignerReview);
  const editor = useRef<HTMLDivElement>(null);
  const [only, scope] = useState(false);
  const [fullscreen, full] = useState(false);
  useEffect(() => {
    const update = () => full(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", update);
    update();
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const [design, setDesign] = useState<Design>(initial),
    [collections, setCollections] = useState<Collection[]>([]),
    [records, setRecords] = useState<RecordsByCollection>({});
  const [store] = useState(() => history(page));
  const state = useStore(store),
    d = state.present,
    blocks = d.document.blocks;
  const locks = useRef(new Set<string>());
  const [lockVersion, bumpLocks] = useState(0);
  const [saved, savePoint] = useState(d),
    [version, V] = useState(page.version),
    [selected, S] = useState(blocks[0]?.id || ""),
    [device, D] = useState<(typeof devices)[number]>("style"),
    [preset, setPreset] = useState<Pattern>("Hero"),
    [zoom, setZoom] = useState(100),
    [customWidth, setWidth] = useState(0),
    [preview, P] = useState(false),
    [modal, M] = useState(""),
    [assets, A] = useState<Asset[]>([]),
    [versions, H] = useState<
      { version: number; title: string; slug: string; created: number }[]
    >([]),
    [warning, W] = useState(""),
    [tag, T] = useState<Block["tag"]>("p");
  const { run, error, busy } = useTask();
  const editable = can(site.role, "edit"),
    view = preview || !editable,
    base = "sites/" + site.id + "/",
    path = base + "pages/" + page.id;
  const b = blocks.find((b) => b.id === selected),
    dirty = saved !== d;
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const [former, setFormer] = useState<{ slug: string }[]>([]);
  const [directory, setDirectory] = useState<{ slug: string; title: string }[]>(
    [],
  );
  const [resources, setResources] = useState<{ name: string; id: string }[]>(
    [],
  );
  const [extensions, setExtensions] = useState<Registry>();
  const refresh = async () => A(await api(base + "media"));
  useEffect(() => {
    void run(async () => {
      const [lib, options] = await Promise.all([
        api<Design>(base + "design"),
        api<Collection[]>(base + "collections"),
        api<
          { slug: string; title: string; locked: number; archived: number }[]
        >(base + "pages").then((list) =>
          setDirectory(list.filter((p) => !p.locked && !p.archived)),
        ),
        editable
          ? api<Registry>(base + "extensions").then(setExtensions)
          : undefined,
        refresh(),
        api<typeof resources>(base + "files").then(setResources),
        api<typeof former>(path + "/paths").then(setFormer),
      ]);
      setDesign(lib);
      setCollections(options);
    });
  }, []);
  useEffect(() => {
    const protect = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [dirty]);
  const expanded = (() => {
    try {
      return view
        ? resolveSiteDocument(d.document, design.data)
        : { ...resolveDocument(d.document, design.data), landmarks: undefined };
    } catch {
      return null;
    }
  })();
  const sources = Array.from(
    new Set(
      (expanded?.document.blocks ?? blocks).flatMap((b) =>
        b.binding ? [b.binding.collection] : [],
      ),
    ),
  ).join(",");
  useEffect(() => {
    let active = true;
    for (const id of sources.split(",").filter(Boolean)) {
      if (!records[id])
        void api<RecordsByCollection[string]>(
          base + "collections/" + id + "?format=display",
        )
          .then((items) => {
            if (active) setRecords((prev) => ({ ...prev, [id]: items }));
          })
          .catch(() => {
            if (active)
              W("Collection could not load. Reopen the draft to retry.");
          });
    }
    return () => {
      active = false;
    };
  }, [sources, base]);
  function permitted(next: Draft) {
    const current = store.getState().present.document.blocks;
    for (const id of locks.current) {
      const subtree = (list: Block[]) => [
        list.find((x) => x.id === id),
        ...tree(list, id),
      ];
      const before = subtree(current),
        after = subtree(next.document.blocks);
      if (
        before.length !== after.length ||
        before.some((node, index) => node !== after[index])
      ) {
        W("Unlock the protected layer before changing its contents.");
        return false;
      }
    }
    return true;
  }
  function edit(fn: (v: Draft) => void) {
    if (!editable) return false;
    try {
      const next = change(store.getState(), fn);
      if (!permitted(next.present)) return false;
      store.setState(next);
      W("");
      return true;
    } catch {
      W("Invalid change. Check the field limits or nesting depth.");
      return false;
    }
  }
  const update = (patch: Partial<Block>) =>
    edit((v) => {
      Object.assign(
        v.document.blocks.find((x) => x.id === selected)!,
        patch,
      );
    });
  function undo() {
    const { past, present, future } = store.getState();
    if (past.length && permitted(past.at(-1)!))
      store.setState({
        past: past.slice(0, -1),
        present: past.at(-1)!,
        future: [present, ...future],
      });
  }
  function redo() {
    const { past, present, future } = store.getState();
    if (future.length && permitted(future[0]))
      store.setState({
        past: [...past, present],
        present: future[0],
        future: future.slice(1),
      });
  }
  function save(archive = !!page.archived) {
    void run(async () => {
      const current = store.getState().present;
      const result = await api<{ version: number }>(path, {
        ...current,
        archived: archive,
        version,
      });
      V(result.version);
      savePoint(current);
      if (archive !== !!page.archived) close();
    });
  }
  function leave() {
    if (
      saved === store.getState().present ||
      confirm("Discard unsaved changes?")
    )
      close();
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === "k" && !modal && !view) {
          e.preventDefault();
          M("Designer commands");
        }
        if (e.key === "s") {
          e.preventDefault();
          if (editable && !busy) {
            if (document.activeElement instanceof HTMLInputElement)
              document.activeElement.blur();
            save();
          }
        }
        if (
          e.key === "z" &&
          !(e.target as HTMLElement).closest("input,textarea,[contenteditable]")
        ) {
          e.preventDefault();
          e.shiftKey ? redo() : undo();
        }
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });

  const commands: [string, () => void][] = [
    ["Browse pages and posts", () => M("Website drafts")],
    ["Review release", () => M("Release options")],
  ];
  if (editable)
    commands.push(["Insert CMS collection", () => M("CMS collections")]);
  if (b) {
    const locked = locks.current.has(b.id);
    commands.push([
      locked ? "Unlock layer" : "Lock layer",
      () => {
        if (locked) locks.current.delete(b.id);
        else locks.current.add(b.id);
        bumpLocks((n) => n + 1);
        W("");
      },
    ]);
    if (b.parent) commands.push(["Select parent", () => S(b.parent!)]);
    const visible = b[device]?.display !== "none";
    commands.push([
      visible ? "Hide at current breakpoint" : "Clear hidden display",
      () =>
        edit((v) => {
          const x = v.document.blocks.find((x) => x.id === b.id)!;
          const style = x[device] ?? (x[device] = {});
          if (visible) style.display = "none";
          else delete style.display;
        }),
    ]);
  }
  commands.push(
    ["Preview page", () => P(true)],
    [
      "Reset canvas size",
      () => {
        setWidth(0);
        setZoom(100);
      },
    ],
  );
  for (const [i, x] of tree(blocks).entries())
    commands.push([
      "Select " +
        (i + 1) +
        " · " +
        x.tag +
        " " +
        (x.label || x.text).slice(0, 70),
      () => S(x.id),
    ]);
  const limits = d.document.breakpoints ?? defaultBreakpoints;
  const previewWidth = {
    style: "100%",
    tablet: Math.min(limits.tablet, Math.max(768, limits.landscape + 1)),
    landscape: Math.min(limits.landscape, Math.max(667, limits.mobile + 1)),
    mobile: Math.min(limits.mobile, 390),
  }[device];
  const content = !expanded
    ? "<p>Check linked components, page size and nesting limits in the navigator.</p>"
    : render(
        { ...d, document: expanded.document },
        site.locale,
        location.origin + "/s/" + site.id + "/",
        location.origin + "/api/v1/" + base + "media/",
        assets,
        view ? undefined : selected,
        {
          library: design.data,
          records,
          directory,
          landmarks: expanded.landmarks,
        },
        undefined,
        [],
        undefined,
        location.origin + "/api/v1/" + base + "files/",
      );
  return (
    <div ref={editor} className="designer">
      <header>
        <div className="row">
          <button aria-label="Close designer" onClick={leave}>
            <ArrowLeft />
          </button>
          <strong>{d.title}</strong>
          <button disabled={busy} onClick={() => M("Website drafts")}>
            Browse drafts
          </button>
          <small>{dirty ? "Unsaved" : "v" + version}</small>
        </div>
        <div className="row">
          {[Monitor, Tablet, Smartphone, Smartphone].map((Icon, i) => {
            const mode = devices[i];
            return (
              <button
                key={mode}
                aria-label={
                  ["Desktop", "Tablet", "Phone landscape", "Phone"][i]
                }
                aria-pressed={device === mode}
                onClick={() => {
                  D(mode);
                  setWidth(0);
                }}
              >
                <Icon
                  style={
                    mode === "landscape"
                      ? { transform: "rotate(90deg)" }
                      : undefined
                  }
                />
              </button>
            );
          })}
        </div>
        <div className="row canvas-tools">
          <select
            aria-label="Canvas zoom"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          >
            {[50, 75, 90, 100, 125, 150].map((x) => (
              <option key={x} value={x}>
                {x}%
              </option>
            ))}
          </select>
          <label>
            {customWidth ? customWidth + " px" : "Auto"}{" "}
            <input
              aria-label="Canvas width"
              type="range"
              min={320}
              max={1920}
              step={10}
              value={
                customWidth ||
                (typeof previewWidth === "number" ? previewWidth : 1200)
              }
              onChange={(e) => setWidth(Number(e.target.value))}
            />
          </label>
          <button disabled={!customWidth} onClick={() => setWidth(0)}>
            Auto width
          </button>
          {!view && (
            <button onClick={() => M("Designer commands")}>Commands</button>
          )}
          {document.fullscreenEnabled && (
            <button
              aria-pressed={fullscreen}
              onClick={() => {
                const root = document.documentElement;
                void (
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : root.requestFullscreen()
                ).catch(() => W("Fullscreen is unavailable in this browser."));
              }}
            >
              Toggle fullscreen
            </button>
          )}
        </div>
        <div className="row">
          {editable && (
            <>
              <button
                disabled={!state.past.length}
                aria-label="Undo"
                onClick={undo}
              >
                <Undo2 />
              </button>
              <button
                disabled={!state.future.length}
                aria-label="Redo"
                onClick={redo}
              >
                <Redo2 />
              </button>
              <button
                aria-label="Preview"
                aria-pressed={preview}
                onClick={() => P(!preview)}
              >
                <Eye />
              </button>
              <button
                aria-label="Versions"
                onClick={() =>
                  run(async () => {
                    H(await api(path + "/versions"));
                    M("Revision history");
                  })
                }
              >
                <History />
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => save()}
              >
                Save draft
              </button>
            </>
          )}
          {review && !page.archived && (
            <button disabled={busy} onClick={() => M("Release options")}>
              Review release
            </button>
          )}
        </div>
      </header>
      {error}
      {warning && (
        <button role="alert" onClick={() => W("")}>
          {warning}
        </button>
      )}
      <div className={"editor-grid " + (view ? "preview" : "")}>
        {!view && (
          <aside>
            <h2>Navigator</h2>
            <button disabled={busy} onClick={() => M("CMS collections")}>
              CMS collections
            </button>
            <small>
              Drag a selected layer onto a sibling in the canvas to reorder it.
            </small>
            <Selection blocks={blocks} active={b} select={S} edit={edit} />
            <div className="row">
              <select
                aria-label="Element type"
                value={tag}
                onChange={(e) => T(e.target.value as Block["tag"])}
              >
                {tags
                  .filter((t) => t !== "instance")
                  .map((t) => (
                    <option value={t} key={t}>
                      {t === "ul"
                        ? "Bulleted list"
                        : t === "ol"
                          ? "Numbered list"
                          : t}
                    </option>
                  ))}
              </select>
              <button
                className="primary"
                aria-label="Add element"
                onClick={() => {
                  const el = element(
                    tag,
                    tag === "embed"
                      ? "<p>Custom <strong>HTML</strong></p>"
                      : tag === "button" || tag === "details"
                        ? "More information"
                        : containers.includes(tag) ||
                            [
                              "img",
                              "svg",
                              "video",
                              "audio",
                              "ul",
                              "ol",
                              "table",
                              "rich",
                              "collection",
                              "form",
                              "consent",
                            ].includes(tag)
                          ? ""
                          : "New text",
                    {},
                    b && containers.includes(b.tag)
                      ? b.id
                      : (b?.parent ?? null),
                  );
                  edit((v) => {
                    v.document.blocks.push(el);
                  });
                  S(el.id);
                }}
              >
                <Plus />
              </button>
            </div>
            <details>
              <summary>Section patterns</summary>
              <label>
                Pattern
                <select
                  aria-label="Pattern"
                  value={preset}
                  onChange={(e) => setPreset(e.target.value as Pattern)}
                >
                  {patterns.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <p>
                Append editable blocks. Replace sample text and links, choose
                images and test controls in preview.
              </p>
              <button
                onClick={() => {
                  const items = pattern(preset);
                  if (items.length + blocks.length > 150) {
                    W("This pattern exceeds the 150 element limit.");
                    return;
                  }
                  edit((v) => {
                    v.document.blocks.push(...items);
                  });
                  S(items[0].id);
                }}
              >
                Insert pattern
              </button>
            </details>
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={({ active, over }) => {
                if (over)
                  edit((v) => move(v, String(active.id), String(over.id)));
              }}
            >
              <SortableContext
                items={tree(blocks).map((b) => b.id)}
                strategy={verticalListSortingStrategy}
              >
                {tree(blocks).map((x) => (
                  <Layer
                    key={x.id}
                    b={x}
                    active={x === b}
                    select={() => S(x.id)}
                    context={() => {
                      S(x.id);
                      M("Designer commands");
                    }}
                    disabled={locks.current.has(x.id)}
                  />
                ))}
              </SortableContext>
            </DndContext>
            <p>
              Drag siblings to reorder. Select text and double-click to edit on
              the canvas.
            </p>
            {extensions?.items.map(
              ({ manifest: m, enabled }) =>
                enabled &&
                m.component && (
                  <button
                    key={"component-" + m.id}
                    onClick={() => {
                      const added = componentBlocks(m.component!);
                      edit((v) => {
                        v.document.blocks.push(...added);
                      });
                      S(added[0].id);
                    }}
                  >
                    Insert {m.name} component
                  </button>
                ),
            )}
            {extensions?.items.map(
              ({ manifest: m, enabled }) =>
                enabled &&
                m.preset && (
                  <button
                    key={m.id}
                    onClick={() => {
                      const added = presetBlocks(m.preset!);
                      edit((v) => {
                        v.document.blocks.push(...added);
                      });
                      S(added[0].id);
                    }}
                  >
                    Insert {m.name} preset
                  </button>
                ),
            )}
            <Templates
              workspacePath={
                can(site.role, "manage") ? base + "layouts" : undefined
              }
              title={d.title}
              blocks={blocks}
              replace={(next) => {
                edit((v) => {
                  v.document.blocks = next;
                });
                S(next[0].id);
              }}
            />
            <LibraryPanel
              manager={can(site.role, "manage")}
              base={base}
              design={design}
              set={setDesign}
              block={b}
              blocks={blocks}
              patch={update}
              insert={(items) => {
                const copies = instantiate(
                  items,
                  b && containers.includes(b.tag) ? b.id : (b?.parent ?? null),
                );
                edit((v) => {
                  v.document.blocks.push(...copies);
                });
                S(copies[0].id);
              }}
            />
          </aside>
        )}
        <div className="canvas">
          <iframe
            title="Page canvas"
            sandbox="allow-same-origin"
            style={{
              zoom: zoom / 100,
              width: customWidth || previewWidth,
              minWidth:
                customWidth ||
                (device === "style" ? limits.tablet + 1 : previewWidth),
              maxWidth: "none",
            }}
            key={lockVersion}
            srcDoc={content}
            onLoad={(e) => {
              const frame = e.currentTarget.contentDocument;
              if (frame && !view)
                canvasDrag(frame, blocks, selected, locks.current, (target) => {
                  if (frame.defaultView)
                    edit((draft) => move(draft, selected, target));
                });
              if (!view)
                frame?.addEventListener("contextmenu", (e) => {
                  const id = (e.target as HTMLElement)
                    .closest('[id^="b"]')
                    ?.id.slice(1);
                  if (!id) return;
                  e.preventDefault();
                  S(expanded?.owners.get(id) ?? id);
                  M("Designer commands");
                });
              if (!view)
                frame?.addEventListener("dblclick", (event) => {
                  const node = (
                    event.target as HTMLElement
                  ).closest<HTMLElement>("h1,h2,h3,p,a");
                  const block = blocks.find(
                    (item) => item.id === node?.id.slice(1),
                  );
                  if (
                    !node ||
                    !block ||
                    locks.current.has(block.id) ||
                    !["h1", "h2", "h3", "p", "a"].includes(block.tag)
                  )
                    return;
                  node.contentEditable = "plaintext-only";
                  node.focus();
                  const finish = () => {
                    node.contentEditable = "false";
                    const text = node.innerText;
                    if (text.length > 20000) {
                      node.textContent = block.text;
                      W("Use at most 20,000 characters.");
                      return;
                    }
                    if (
                      text !== block.text &&
                      !edit((d) => {
                        const target = d.document.blocks.find(
                          (item) => item.id === block.id,
                        );
                        if (target) target.text = text;
                      })
                    )
                      node.textContent = block.text;
                  };
                  node.onblur = () => {
                    node.onblur = null;
                    finish();
                  };
                  node.onkeydown = (key) => {
                    if (key.key === "Escape") {
                      node.textContent = block.text;
                      node.blur();
                    } else if (key.key === "Enter" && !key.shiftKey) {
                      key.preventDefault();
                      node.blur();
                    }
                  };
                });
              frame?.addEventListener("click", (e) => {
                if (
                  view &&
                  (e.target as HTMLElement).closest(
                    "summary,button[commandfor],button[popovertarget],.flow-tabs>label,.flow-steps a,.flow-compare>label,form select,form input,form textarea",
                  )
                )
                  return;
                e.preventDefault();
                const id = (e.target as HTMLElement).closest('[id^="b"]')?.id;
                if (id && !view)
                  S(expanded?.owners.get(id.slice(1)) ?? id.slice(1));
              });
            }}
          />
        </div>
        {!view && (
          <aside>
            {b && (
              <>
                <div className="spread">
                  <h2>{b.tag}</h2>
                  {locks.current.has(b.id) && (
                    <button onClick={() => M("Designer commands")}>
                      Locked
                    </button>
                  )}
                  <div className="row">
                    <button
                      aria-label="Duplicate element"
                      onClick={() => {
                        const map = new Map<string, string>();
                        const copies = [b, ...tree(blocks, b.id)].map((x) => {
                          const id = crypto.randomUUID();
                          map.set(x.id, id);
                          return {
                            ...x,
                            id,
                            parent: map.get(x.parent || "") ?? x.parent,
                          };
                        });
                        edit((v) => {
                          v.document.blocks.push(...copies);
                        });
                        S(copies[0].id);
                      }}
                    >
                      <Copy />
                    </button>
                    <button
                      aria-label="Delete element"
                      onClick={() => {
                        const ids = [b, ...tree(blocks, b.id)].map((x) => x.id);
                        if (
                          edit((v) => {
                            v.document.blocks = v.document.blocks.filter(
                              (x) => !ids.includes(x.id),
                            );
                          })
                        )
                          S("");
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                {b.instance ? (
                  <Linked
                    block={b}
                    lib={design.data}
                    update={update}
                    detach={() =>
                      edit((v) => {
                        v.document.blocks = detach(
                          d.document,
                          design.data,
                          b.id,
                        );
                      })
                    }
                  />
                ) : b.tag === "form" && b.form ? (
                  <FormBuilder
                    form={b.form}
                    change={(form) => update({ form })}
                  />
                ) : b.tag === "collection" ? (
                  <Binding block={b} options={collections} patch={update} />
                ) : b.tag === "rich" ? (
                  <Suspense
                    fallback={<p role="status">Loading text editor…</p>}
                  >
                    <Rich
                      key={b.id + ":" + version}
                      block={b}
                      update={update}
                    />
                  </Suspense>
                ) : (
                  <label>
                    {b.tag === "figure"
                      ? "Figure caption"
                      : b.tag === "svg"
                        ? "Accessible name (empty for decorative icons)"
                        : b.tag === "consent"
                          ? "Privacy notice (requires site-wide analytics opt-in when published)"
                          : b.tag === "details"
                            ? "Summary"
                            : b.tag === "table"
                              ? "Table caption"
                              : b.tag === "ol" || b.tag === "ul"
                                ? "List items (one per line)"
                                : b.tag === "audio"
                                  ? "Audio name"
                                  : b.tag === "video"
                                    ? "Video name"
                                    : b.tag === "img"
                                      ? "Alternative text"
                                      : "Text"}
                    <textarea
                      maxLength={20000}
                      value={b.text}
                      rows={3}
                      onChange={(e) => update({ text: e.target.value })}
                    />
                  </label>
                )}
                {b.tag === "button" && (
                  <small>
                    Add children to this button to show them in a popover. Use
                    Preview to try it.
                  </small>
                )}
                {b.tag === "embed" && (
                  <>
                    <pre
                      aria-label="HTML source"
                      style={{
                        overflowWrap: "anywhere",
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {b.text
                        .split(/(<\/?[a-z]+>)/g)
                        .map((part, i) =>
                          part.startsWith("<") ? (
                            <strong key={i}>{part}</strong>
                          ) : (
                            part
                          ),
                        )}
                    </pre>
                    <small
                      role={staticEmbed(b.text) === null ? "alert" : undefined}
                    >
                      {staticEmbed(b.text) === null ? "Check the markup. " : ""}
                      Use balanced lowercase HTML without attributes. Supported
                      tags include {embedTags.join(", ")}. Review readability
                      and page size. Scripts and external resources are blocked.
                    </small>
                  </>
                )}
                {b.tag === "svg" && (
                  <label>
                    Icon
                    <select
                      value={b.icon ?? "check"}
                      onChange={(e) =>
                        update({ icon: e.target.value as Block["icon"] })
                      }
                    >
                      {icons.map((icon) => (
                        <option key={icon}>{icon}</option>
                      ))}
                    </select>
                  </label>
                )}
                {b.cells && (
                  <TableEditor
                    rows={b.cells}
                    change={(cells) => update({ cells })}
                  />
                )}
                {(b.tag === "video" || b.tag === "audio") && (
                  <>
                    <label>
                      Hosted clip
                      <select
                        value={b.clip ?? ""}
                        onChange={(e) =>
                          update({ clip: e.target.value || undefined })
                        }
                      >
                        <option value="">
                          {b.tag === "audio" ? "Choose a WAV" : "Choose an MP4"}
                        </option>
                        {resources
                          .filter((r) =>
                            r.id.endsWith(b.tag === "audio" ? ".wav" : ".mp4"),
                          )
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} · {r.id.slice(0, 8)}
                            </option>
                          ))}
                      </select>
                    </label>
                    <small>
                      Upload a clip in Media. Provide a transcript for speech
                      and captions for video.
                    </small>
                    <label>
                      Transcript
                      <textarea
                        rows={5}
                        maxLength={20000}
                        value={b.transcript ?? ""}
                        onChange={(e) =>
                          update({ transcript: e.target.value || undefined })
                        }
                      />
                    </label>
                  </>
                )}
                {b.tag === "img" && (
                  <>
                    <button onClick={() => M("Choose image")}>
                      {b.image ? "Replace image" : "Choose image"}
                    </button>
                    {b.image && (
                      <>
                        <label>
                          <input
                            type="checkbox"
                            checked={!!b.priority}
                            onChange={(e) => {
                              const active = e.currentTarget.checked;
                              edit((v) => {
                                for (const item of v.document.blocks) {
                                  delete item.priority;
                                  if (active && item.id === selected)
                                    item.priority = true;
                                }
                              });
                            }}
                          />
                          Prioritize this image
                        </label>
                        <small>
                          Choose the main visible image. A post cover takes
                          precedence.
                        </small>
                        {!b.smallImage && (
                          <label>
                            Modern alternative
                            <select
                              value={b.modernImage ?? ""}
                              onChange={(e) =>
                                update({
                                  modernImage: e.target.value || undefined,
                                })
                              }
                            >
                              <option value="">PNG only</option>
                              {resources
                                .filter(
                                  (x) =>
                                    x.id.endsWith(".webp") ||
                                    x.id.endsWith(".avif"),
                                )
                                .map((x) => (
                                  <option key={x.id} value={x.id}>
                                    {x.name}
                                  </option>
                                ))}
                            </select>
                            <small>
                              Upload a matching WebP or AVIF in Files. Choosing
                              a small image replaces this alternative.
                            </small>
                          </label>
                        )}
                        <button onClick={() => M("Responsive image")}>
                          {b.smallImage
                            ? "Change small image"
                            : "Choose small image"}
                        </button>
                        <button onClick={() => M("Mobile crop")}>
                          {b.mobileCrop
                            ? "Replace mobile crop"
                            : "Choose mobile crop"}
                        </button>
                        <small>
                          {b.mobileCrop
                            ? "A separate crop replaces the image at the phone breakpoint."
                            : "Choose a smaller copy or a different crop for phones."}
                        </small>
                        {b.smallImage && (
                          <button
                            onClick={() =>
                              update({
                                smallImage: undefined,
                                mobileCrop: undefined,
                              })
                            }
                          >
                            Remove small image
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
                {resources.some((x) => x.id.endsWith(".woff2")) && (
                  <label>
                    Hosted font
                    <select
                      value={b.fontFile ?? ""}
                      onChange={(e) =>
                        update({ fontFile: e.target.value || undefined })
                      }
                    >
                      <option value="">Use style settings</option>
                      {resources
                        .filter((x) => x.id.endsWith(".woff2"))
                        .map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {b.tag === "a" && (
                  <label>
                    Download document
                    <select
                      value={b.download ?? ""}
                      onChange={(e) =>
                        update({
                          download: e.target.value || undefined,
                          href: undefined,
                        })
                      }
                    >
                      <option value="">Internal page</option>
                      {resources
                        .filter((x) => /\.(pdf|txt)$/.test(x.id))
                        .map((x) => (
                          <option value={x.id} key={x.id}>
                            {x.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                {b.tag === "a" && !b.download && (
                  <label>
                    Internal link path
                    <input
                      key={b.id}
                      defaultValue={b.href}
                      onBlur={(e) => update({ href: e.target.value })}
                    />
                  </label>
                )}
                <label>
                  Parent
                  <select
                    value={b.parent || ""}
                    onChange={(e) => {
                      const parent = e.target.value || null;
                      edit((v) => {
                        v.document.blocks.find((x) => x.id === b.id)!.parent =
                          parent;
                        v.document.blocks = tree(v.document.blocks);
                      });
                    }}
                  >
                    <option value="">Page</option>
                    {blocks
                      .filter(
                        (x) =>
                          containers.includes(x.tag) &&
                          x.id !== b.id &&
                          !tree(blocks, b.id).includes(x),
                      )
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.tag} {blocks.indexOf(x) + 1}
                        </option>
                      ))}
                  </select>
                </label>
                {["div", "section", "article", "nav"].includes(b.tag) && (
                  <label>
                    Accessible label
                    <input
                      maxLength={100}
                      value={b.label ?? ""}
                      onChange={(e) =>
                        update({ label: e.target.value || undefined })
                      }
                    />
                  </label>
                )}
                {["div", "section"].includes(b.tag) && (
                  <label>
                    Section behavior
                    <select
                      aria-label="Section behavior"
                      value={b.widget ?? ""}
                      onChange={(e) =>
                        update({
                          widget: (e.target.value ||
                            undefined) as Block["widget"],
                        })
                      }
                    >
                      <option value="">Standard</option>
                      {[
                        "accordion",
                        "tabs",
                        "carousel",
                        "slider",
                        "dialog",
                        "lightbox",
                      ].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                )}
                <Interactions block={b} update={update} />
                <Declarations
                  key={"css" + b.id + device}
                  apply={(changes) =>
                    update({ [device]: { ...b[device], ...changes } })
                  }
                />
                <Styles
                  key={b.id + device}
                  value={b[device] ?? {}}
                  patch={(key, value) => {
                    const style = { ...b[device], [key]: value };
                    if (value === undefined) delete style[key];
                    update({ [device]: style });
                  }}
                />
              </>
            )}
            <details>
              <summary>Responsive breakpoints</summary>
              <p>
                Maximum widths in pixels. Narrower layouts inherit wider
                layouts. Keep tablet wider than landscape, and landscape wider
                than phone.
              </p>
              {(["tablet", "landscape", "mobile"] as const).map((key) => (
                <label key={key}>
                  {key} width
                  <input
                    key={limits[key]}
                    type="number"
                    defaultValue={limits[key]}
                    onBlur={(e) => {
                      const next = breakpoints.safeParse({
                        ...limits,
                        [key]: e.currentTarget.valueAsNumber,
                      });
                      if (!next.success) {
                        e.currentTarget.value = String(limits[key]);
                        W(
                          "Use tablet 600–1600, landscape 420–1100 and mobile 320–800 in descending order.",
                        );
                        return;
                      }
                      if (next.data[key] !== limits[key])
                        edit((v) => {
                          v.document.breakpoints = next.data;
                        });
                    }}
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() =>
                  edit((v) => {
                    delete v.document.breakpoints;
                  })
                }
              >
                Reset breakpoints
              </button>
            </details>
            <details open>
              <summary>Page & SEO</summary>
              <label>
                Page language
                <input
                  key={d.document.language ?? ""}
                  defaultValue={d.document.language}
                  placeholder={site.locale}
                  maxLength={5}
                  onBlur={(e) => {
                    const code = e.target.value.trim();
                    edit((v) => {
                      v.document.language = code || undefined;
                    });
                  }}
                />
              </label>
              <small>
                Use a code like ar or fr-CA. Blank uses {site.locale}.
              </small>
              <label>
                Translation group
                <input
                  key={d.document.translationKey ?? ""}
                  defaultValue={d.document.translationKey}
                  placeholder="about"
                  maxLength={64}
                  onBlur={(e) => {
                    const key = e.target.value.trim().toLowerCase();
                    edit((v) => {
                      v.document.translationKey = key || undefined;
                    });
                  }}
                />
              </label>
              <small>
                Give each version the same group using lowercase letters,
                numbers or hyphens. Include a {site.locale} version.
              </small>
              <label>
                Title
                <input
                  key={d.title}
                  defaultValue={d.title}
                  maxLength={80}
                  onBlur={(e) =>
                    edit((v) => {
                      v.title = e.target.value.trim();
                    })
                  }
                />
              </label>
              {page.slug && (
                <label>
                  Path
                  <input
                    key={d.slug}
                    defaultValue={d.slug}
                    onBlur={(e) =>
                      edit((v) => {
                        v.slug = e.target.value.toLowerCase().normalize("NFC");
                      })
                    }
                  />
                </label>
              )}
              <label>
                Description
                <textarea
                  value={d.document.description}
                  maxLength={320}
                  onChange={(e) =>
                    edit((v) => {
                      v.document.description = e.target.value;
                    })
                  }
                />
              </label>
              <details>
                <summary>Search and sharing</summary>
                <label>
                  Canonical page
                  <select
                    value={
                      d.document.search?.canonical === undefined
                        ? ""
                        : "/" + d.document.search.canonical
                    }
                    onChange={(e) => {
                      const path = e.currentTarget.value;
                      edit((v) => {
                        v.document.search = {
                          ...v.document.search,
                          canonical: path ? path.slice(1) : undefined,
                        };
                      });
                    }}
                  >
                    <option value="">This page</option>
                    {directory
                      .filter((p) => p.slug !== d.slug && p.slug !== page.slug)
                      .map((p) => (
                        <option value={"/" + p.slug} key={p.slug}>
                          {p.title} · /{p.slug}
                        </option>
                      ))}
                    {d.document.search?.canonical !== undefined &&
                      (!directory.some(
                        (p) => p.slug === d.document.search?.canonical,
                      ) ||
                        [page.slug, d.slug].includes(
                          d.document.search.canonical,
                        )) && (
                        <option value={"/" + d.document.search.canonical}>
                          Review /{d.document.search.canonical}
                        </option>
                      )}
                  </select>
                </label>
                <small>
                  Choose another page only for duplicate content. Flow omits
                  duplicates from sitemaps and feeds.
                </small>
                {(["nofollow", "nosnippet", "noimageindex"] as const).map(
                  (key) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={!!d.document.search?.[key]}
                        onChange={(e) => {
                          const checked = e.currentTarget.checked;
                          edit((v) => {
                            v.document.search = {
                              ...v.document.search,
                              [key]: checked,
                            };
                          });
                        }}
                      />
                      {
                        {
                          nofollow: "Ask crawlers to skip links",
                          nosnippet: "Hide search snippets",
                          noimageindex: "Exclude images from search",
                        }[key]
                      }{" "}
                      ({key})
                    </label>
                  ),
                )}
                <HeadEditor
                  key={page.id + JSON.stringify(d.document.search?.head)}
                  value={d.document.search?.head}
                  apply={(head) =>
                    edit((v) => {
                      v.document.search = {
                        ...v.document.search,
                        head: Object.keys(head).length ? head : undefined,
                      };
                    })
                  }
                />
                {(["title", "socialTitle", "socialDescription"] as const).map(
                  (key) => (
                    <label key={key}>
                      {
                        {
                          title: "Search title",
                          socialTitle: "Social title",
                          socialDescription: "Social description",
                        }[key]
                      }
                      <input
                        key={d.document.search?.[key]}
                        defaultValue={d.document.search?.[key]}
                        placeholder={
                          key === "socialDescription"
                            ? d.document.description
                            : d.title
                        }
                        maxLength={key === "socialDescription" ? 320 : 120}
                        onBlur={(e) => {
                          const text = e.currentTarget.value.trim();
                          edit((v) => {
                            v.document.search = {
                              ...v.document.search,
                              [key]: text || undefined,
                            };
                          });
                        }}
                      />
                    </label>
                  ),
                )}
                {d.kind === "page" && (
                  <label>
                    Structured data type
                    <select
                      value={d.document.search?.schema ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        edit((v) => {
                          v.document.search = {
                            ...v.document.search,
                            schema: value
                              ? doc.shape.search
                                  .unwrap()
                                  .shape.schema.parse(value)
                              : undefined,
                          };
                        });
                      }}
                    >
                      <option value="">None</option>
                      {doc.shape.search
                        .unwrap()
                        .shape.schema.unwrap()
                        .options.map((option) => (
                          <option key={option}>{option}</option>
                        ))}
                    </select>
                    <small>
                      Choose a type that describes the visible content.
                    </small>
                  </label>
                )}
                {d.kind === "page" && d.document.search?.schema === "Event" && (
                  <>
                    <label>
                      Event date
                      <input
                        type="date"
                        value={d.document.search?.date ?? ""}
                        onChange={(e) =>
                          edit((v) => {
                            v.document.search = {
                              ...v.document.search,
                              date: e.target.value || undefined,
                            };
                          })
                        }
                      />
                    </label>
                    <label>
                      Venue
                      <input
                        key={d.document.search?.venue}
                        defaultValue={d.document.search?.venue}
                        maxLength={160}
                        onBlur={(e) => {
                          const venue = e.target.value.trim();
                          edit((v) => {
                            v.document.search = {
                              ...v.document.search,
                              venue: venue || undefined,
                            };
                          });
                        }}
                      />
                    </label>
                  </>
                )}
                {d.kind === "page" &&
                  d.document.search?.schema === "FAQPage" && (
                    <small>
                      Use FAQ sections with a question in each disclosure
                      summary and a paragraph answer.
                    </small>
                  )}
                <label>
                  Favicon
                  <select
                    value={d.document.search?.icon ?? ""}
                    onChange={(e) =>
                      edit((v) => {
                        v.document.search = {
                          ...v.document.search,
                          icon: e.target.value || undefined,
                        };
                      })
                    }
                  >
                    <option value="">None</option>
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                {d.slug && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!d.document.search?.breadcrumbs}
                      onChange={(e) =>
                        edit((v) => {
                          v.document.search = {
                            ...v.document.search,
                            breadcrumbs: e.target.checked,
                          };
                        })
                      }
                    />{" "}
                    Show breadcrumbs
                  </label>
                )}
                {d.slug && d.kind === "page" && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!d.document.notFound}
                      onChange={(e) =>
                        edit((v) => {
                          v.document.notFound = e.target.checked;
                        })
                      }
                    />{" "}
                    Use as the site’s 404 page
                    <small>
                      Choose one public page without forms. It will be excluded
                      from the sitemap.
                    </small>
                  </label>
                )}
              </details>
              <label>
                Hide from search
                <input
                  type="checkbox"
                  checked={d.document.noindex}
                  onChange={(e) =>
                    edit((v) => {
                      v.document.noindex = e.target.checked;
                    })
                  }
                />
              </label>
              {[
                ...audit({ ...d, document: expanded?.document ?? d.document }),
                ...contrastIssues(
                  { ...d, document: expanded?.document ?? d.document },
                  design.data,
                ),
              ].map((msg) => (
                <p key={msg}>{msg}</p>
              ))}
              {page.slug && (
                <button
                  onClick={() => {
                    if (confirm("Save and change archive status?"))
                      save(!page.archived);
                  }}
                >
                  {page.archived ? "Restore draft" : "Archive draft"}
                </button>
              )}
            </details>
            <PageOptions
              assets={assets}
              page={d}
              original={page.slug}
              former={former}
              edit={edit}
            />
          </aside>
        )}
      </div>
      {modal && (
        <Modal title={modal} close={() => M("")}>
          {modal === "Website drafts" ? (
            <PagePanel
              base={base}
              id={page.id}
              dirty={dirty}
              switchPage={switchPage}
            />
          ) : modal === "CMS collections" ? (
            <CollectionPanel
              options={collections}
              insert={(binding) => {
                const el = element(
                  "collection",
                  "",
                  {},
                  b && containers.includes(b.tag) ? b.id : (b?.parent ?? null),
                );
                el.binding = binding;
                if (
                  !edit((v) => {
                    v.document.blocks.push(el);
                  })
                )
                  return false;
                S(el.id);
                M("");
                return true;
              }}
            />
          ) : modal === "Release options" ? (
            <>
              <p>
                {dirty
                  ? "Save or undo changes before reviewing this release."
                  : "Review the saved version of this draft and check the release scope before confirming."}
              </p>
              {page.archived && <p>Restore this draft before reviewing it.</p>}
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => scope(e.target.checked)}
                />{" "}
                Only this draft
              </label>
              <p>
                {only
                  ? "Requires an existing live website. Other drafts keep their live versions."
                  : "The review includes all active drafts on this website."}
              </p>
              <button
                disabled={busy || dirty || !!page.archived || !review}
                className="primary"
                onClick={() => {
                  M("");
                  if (review)
                    void run(async () => {
                      await review(
                        page.id,
                        version,
                        only,
                        () =>
                          store.getState().present === saved &&
                          !!editor.current,
                      );
                    });
                }}
              >
                Open release review
              </button>
            </>
          ) : modal === "Designer commands" ? (
            <Commands actions={commands} close={() => M("")} />
          ) : modal === "Mobile crop" ||
            modal === "Choose image" ||
            modal === "Responsive image" ? (
            <Media
              base={base}
              edit={editable}
              pick={(a) => {
                if (modal === "Mobile crop") {
                  if (a.id === b?.image) {
                    window.alert(
                      "Choose a different image for the mobile crop.",
                    );
                    return;
                  }
                  update({
                    modernImage: undefined,
                    smallImage: a.id,
                    mobileCrop: true,
                  });
                } else if (modal === "Responsive image") {
                  const full = assets.find((x) => x.id === b?.image);
                  if (
                    !full ||
                    a.width >= full.width ||
                    Math.abs(a.height - (full.height * a.width) / full.width) >
                      1
                  ) {
                    window.alert(
                      "Choose a narrower copy with the same proportions.",
                    );
                    return;
                  }
                  update({
                    modernImage: undefined,
                    smallImage: a.id,
                    mobileCrop: undefined,
                  });
                } else
                  update({
                    modernImage: undefined,
                    image: a.id,
                    smallImage: undefined,
                    mobileCrop: undefined,
                    text: a.alt || b?.text || "",
                  });
                void run(refresh);
                M("");
              }}
            />
          ) : (
            <RevisionPanel
              current={d}
              versions={versions}
              path={path}
              restore={(revision) => {
                if (
                  !edit((value) => {
                    Object.assign(value, revision);
                  })
                )
                  return false;
                S("");
                M("");
                return true;
              }}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

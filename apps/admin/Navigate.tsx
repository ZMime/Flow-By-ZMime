import { useEffect, useState, useRef } from "react";
import { tasks, type Task } from "./tasks";
import { BookOpen, Bell, Search, ArrowUpRight } from "lucide-react";
import type { State, Site } from "../../packages/core";
import {
  noticeText,
  type Notice,
  type Destination,
} from "../../packages/core/navigation";
import { api, Modal, useTask } from "./ui";
type Section = { label: string; detail: string; open: () => void };
type Props = {
  state: State;
  current?: Site;
  go: (d: Destination) => void;
  workspace: (id: string, archived?: boolean) => void;
  action: (label: string) => void;
  tool: (target: string) => void;
};
type Results<T> = { items: T[]; more: boolean };
export default function Navigate(props: Props) {
  const { state, current, go, workspace, action } = props;
  const [mode, show] = useState(""),
    [text, set] = useState(""),
    [offset, page] = useState(0),
    [index, highlight] = useState(0);
  const [results, found] = useState<Results<Destination>>(),
    [alerts, received] = useState<Results<Notice> & { asOf: number }>(),
    [error, fail] = useState(false),
    [retry, refresh] = useState(0);
  const marking = useTask();
  const input = useRef<HTMLInputElement>(null);
  const term = text.trim();
  const guide = mode === "Task guide";
  const choices = tasks(
    !!state.installationOwner,
    !!state.workspaces.length,
    current?.role,
  );
  function follow({ target }: Task) {
    open("");
    if (target === "sites") workspace("");
    else if (target === "account") action("Account");
    else if (target === "website") action("New website");
    else if (target === "workspace") action("New workspace");
    else if (target === "people") action("Collaborators");
    else if (
      current &&
      (target === "pages" ||
        target === "blog" ||
        target === "collections" ||
        target === "media")
    )
      visit(current, target);
    else props.tool(target);
  }
  useEffect(() => {
    if (mode === "Find and open") input.current?.focus();
  }, [mode]);
  const search = mode === "Find and open";
  function open(mode: string) {
    show(mode);
    set("");
    page(0);
    highlight(0);
    found(undefined);
    received(undefined);
    fail(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !(e.metaKey || e.ctrlKey) ||
        e.key.toLowerCase() !== "k" ||
        e.altKey ||
        e.repeat ||
        document.querySelector('.designer,[role="dialog"]')
      )
        return;
      e.preventDefault();
      open("Find and open");
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!mode || mode === "Task guide") return;
    let live = true;
    fail(false);
    found(undefined);
    received(undefined);
    if (search && !term) return;
    const timer = setTimeout(
      () => {
        const load = search
          ? api<Results<Destination>>("search", { term, offset }).then((r) => {
              if (live) found(r);
            })
          : api<Results<Notice> & { asOf: number }>(
              "notifications?offset=" + offset,
            ).then((r) => {
              if (live) received(r);
            });
        void load.catch(() => {
          if (live) fail(true);
        });
      },
      search ? 240 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [mode, term, offset, retry]);
  const commands: Section[] = [];
  function add(label: string, detail: string, open: () => void) {
    if (
      !offset &&
      (label + " " + detail).toLowerCase().includes(term.toLowerCase())
    )
      commands.push({ label, detail, open });
  }
  const sites = new Map(
    state.sites.filter((s) => !s.archived).map((s) => [s.id, s]),
  );
  function visit(site: Site, kind: Destination["kind"] = "site") {
    go({ site: site.id, id: site.id, label: site.name, kind, detail: "" });
  }
  if (search) {
    if (current) {
      for (const [kind, label] of [
        ["pages", "Pages"],
        ["blog", "Blog"],
        ["collections", "Collections"],
        ["media", "Media"],
        ["components", "Components"],
        ["localization", "Localization"],
        ["templates", "Templates"],
        ["themes", "Themes"],
      ] as const)
        add(label, current.name, () => visit(current, kind));
      add("Activity", current.name, () => action("Activity"));
    }
    add("All websites", "Overview", () => workspace(""));
    add("Archived websites", "Overview", () => workspace("", true));
    add("Account", "Settings", () => action("Account"));
    if (state.installationOwner)
      add("Installation settings", "Announcements and new access", () =>
        props.tool("installation-settings"),
      );
    add("New workspace", "Create", () => action("New workspace"));
    if (!current && state.workspaces.length)
      add("New website", "Create", () => action("New website"));
    for (const task of choices)
      add(task.label, task.group + " · " + (current?.name ?? "Setup"), () =>
        follow(task),
      );
    for (const w of state.workspaces)
      add(w.name, "Workspace", () => workspace(w.id));
    for (const site of sites.values())
      add(
        site.name,
        "Website · " +
          (state.workspaces.find((w) => w.id === site.workspace)?.name ??
            site.role),
        () => visit(site),
      );
    for (const d of results?.items ?? []) {
      const site = sites.get(d.site);
      if (site)
        commands.push({
          label: d.label,
          detail: site.name + " · " + d.kind + " · " + d.detail,
          open: () => go(d),
        });
    }
  }
  const active = Math.min(index, Math.max(0, commands.length - 1));
  function choose(i: number) {
    if (!commands[i]) return;
    open("");
    commands[i].open();
  }
  function move(i: number) {
    if (!commands.length) return;
    const n = (i + commands.length) % commands.length;
    highlight(n);
    document.getElementById("jump-" + n)?.scrollIntoView({ block: "nearest" });
  }
  const loading = !guide && !error && (search ? !!term && !results : !alerts);
  return (
    <>
      <button
        className="jump-trigger"
        aria-label="Find and open"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={() => open("Find and open")}
      >
        <Search />
        <span>Find and open</span>
        <kbd aria-hidden="true"></kbd>
      </button>
      <button
        className="guide-trigger"
        aria-label="Task guide"
        title="Task guide"
        onClick={() => open("Task guide")}
      >
        <BookOpen />
        <span>Task guide</span>
      </button>
      {state.workspaces.length > 0 && (
        <button
          aria-label="Notifications"
          onClick={() => open("Notifications")}
        >
          <Bell />
        </button>
      )}
      {mode && (
        <Modal title={mode} close={() => open("")}>
          {guide ? (
            <>
              <p>
                {current
                  ? current.name + " · " + current.role
                  : "Start with your account and workspace. Open a website for its publishing guide."}
              </p>
              <label>
                Find a task
                <input
                  type="search"
                  value={text}
                  onChange={(e) => set(e.target.value)}
                  placeholder="Try a task or feature"
                />
              </label>
              {["Start", "Create", "Launch", "Maintain", "Advanced"].map(
                (group) => {
                  const items = choices.filter(
                    (t) =>
                      t.group === group &&
                      [t.label, ...t.steps]
                        .join(" ")
                        .toLowerCase()
                        .includes(term.toLowerCase()),
                  );
                  if (!items.length) return null;
                  return (
                    <section className="guide-group" key={group}>
                      <h3>{group}</h3>
                      {items.map((t) => (
                        <details key={t.label}>
                          <summary>{t.label}</summary>
                          <ol>
                            {t.steps.map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                          <button onClick={() => follow(t)}>
                            Open tool <ArrowUpRight />
                          </button>
                        </details>
                      ))}
                    </section>
                  );
                },
              )}
              {!choices.some((t) =>
                [t.label, ...t.steps]
                  .join(" ")
                  .toLowerCase()
                  .includes(term.toLowerCase()),
              ) && (
                <p role="status">
                  No matching tasks. Try a shorter phrase or open another
                  website.
                </p>
              )}
            </>
          ) : search ? (
            <>
              <input
                ref={input}
                autoFocus
                role="combobox"
                aria-label="Search all websites"
                aria-describedby="search-hint"
                aria-autocomplete="list"
                aria-expanded="true"
                aria-controls="jump-items"
                aria-activedescendant={
                  commands.length ? "jump-" + active : undefined
                }
                maxLength={100}
                placeholder="Page, website, collection or action"
                value={text}
                onChange={(e) => {
                  set(e.target.value);
                  page(0);
                  highlight(0);
                  if (e.target.value.trim() !== term) found(undefined);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    move(active + (e.key === "ArrowDown" ? 1 : -1));
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    choose(active);
                  }
                }}
              />
              <p id="search-hint" className="jump-hint">
                ↑ ↓ to browse · Enter to open · Esc to close
              </p>
              <div
                id="jump-items"
                aria-busy={loading}
                role="listbox"
                aria-label="Matches"
                className="jump-items"
              >
                {commands.map((r, i) => (
                  <div
                    key={i}
                    id={"jump-" + i}
                    role="option"
                    aria-selected={i === active}
                    onClick={() => choose(i)}
                    className="jump-item"
                  >
                    <span>
                      {r.label}
                      <small>{r.detail}</small>
                    </span>
                    <ArrowUpRight />
                  </div>
                ))}
              </div>
              <p
                role="status"
                aria-atomic="true"
                className={commands.length ? "sr-only" : undefined}
              >
                {!loading &&
                  !error &&
                  (commands.length
                    ? commands.length +
                      (commands.length === 1 ? " match" : " matches") +
                      (results?.more ? ". More results available." : ".")
                    : "No matches. Try a title or path.")}
              </p>
            </>
          ) : (
            <>
              <p>
                Recent activity and issues on websites you manage. Open a
                website to review its forms, backups or releases.
              </p>
              {alerts && (
                <small>Checked {new Date(alerts.asOf).toLocaleString()}</small>
              )}
              {!alerts?.items.length && alerts && (
                <p role="status">No current alerts or new forms.</p>
              )}
              {marking.error}
              {alerts?.items.map((n) => (
                <div key={n.kind + n.site} className="listing">
                  <button
                    className="jump-item"
                    onClick={() => {
                      const site = sites.get(n.site);
                      if (site) {
                        open("");
                        visit(site);
                      }
                    }}
                  >
                    <span>
                      {n.name} · {n.total}
                      <small>{noticeText[n.kind]}</small>
                    </span>
                    <ArrowUpRight />
                  </button>
                  {n.acknowledged ? (
                    <small>
                      Read · {new Date(n.acknowledged).toLocaleString()}
                    </small>
                  ) : (
                    <button
                      aria-label={
                        "Mark as read · " + n.name + " · " + noticeText[n.kind]
                      }
                      disabled={marking.busy}
                      onClick={() =>
                        void marking.run(async () => {
                          const { site, kind, stamp, total } = n;
                          await api("notifications/read", {
                            site,
                            kind,
                            stamp,
                            total,
                          });
                          refresh((v) => v + 1);
                        })
                      }
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
          {loading && <p role="status">Loading…</p>}
          {error && <p role="alert">Could not load results. Try again.</p>}
          <div className="row">
            {offset > 0 && (
              <button
                onClick={() => {
                  page(offset - 20);
                  highlight(0);
                  input.current?.focus();
                }}
              >
                Previous
              </button>
            )}
            {(results?.more || alerts?.more) && (
              <button
                onClick={() => {
                  page(offset + 20);
                  highlight(0);
                  input.current?.focus();
                }}
              >
                Next
              </button>
            )}
            {(!search || error) && (
              <button disabled={loading} onClick={() => refresh(retry + 1)}>
                Refresh
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

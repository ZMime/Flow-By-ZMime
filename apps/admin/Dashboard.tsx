import type { Destination } from "../../packages/core/navigation";
import Navigate from "./Navigate";
import { Ownership } from "./Ownership";
import { VerifyEmail } from "./AccountEmail";
import { Administrators } from "./Delegation";
import { templates, roleNames } from "../../packages/core";
import { supported, Passkeys } from "./Passkeys";
import { Domains } from "./Domains";
import { Extensions } from "./Extensions";
import { Keys } from "./Keys";
import { Portfolio } from "./Portfolio";
import { Analytics } from "./Analytics";
import { InstallationSettings } from "./Operations";
import { Infrastructure } from "./Infrastructure";
import { Updates } from "./Updates";
import Transfer from "./Transfer";
import { SiteCapacity } from "./Capacity";
import { Inbox } from "./Inbox";
import { Backups } from "./Backups";
import { Connections } from "./Connections";
import Publish from "./Publish";
import Content from "./Content";
import { useState, useEffect } from "react";
import {
  Plus,
  Globe,
  Search,
  ArrowLeft,
  LogOut,
  Layers,
  Archive,
  LayoutGrid,
  Users,
  Activity,
  RotateCcw,
  PanelLeft,
} from "lucide-react";
import { can, type Site, type State, type User } from "../../packages/core";
import {
  api,
  defaults,
  Logo,
  Modal,
  SiteFields,
  Submit,
  Tools,
  useTask,
} from "./ui";
export type Props = {
  state: State;
  load: () => Promise<void>;
  nextSteps?: { id: string; domain: boolean; mcp: boolean };
  dismiss: () => void;
};
export default function Dashboard({ state, load, nextSteps, dismiss }: Props) {
  const [jump, setJump] = useState<Destination>();
  const [sequence, bump] = useState(0);
  const [w, W] = useState(""),
    [id, I] = useState(nextSteps?.id ?? ""),
    [q, Q] = useState(""),
    [archive, A] = useState(false),
    [modal, M] = useState(""),
    [menu, toggle] = useState(false);
  const { run, error } = useTask();
  useEffect(() => {
    if (menu)
      document
        .querySelector<HTMLButtonElement>("#dashboard-navigation .mobile")
        ?.focus();
  }, [menu]);
  function openTool(target: string) {
    const trigger = document.querySelector<HTMLButtonElement>(
      '.dashboard button[data-tool="' + target + '"]',
    );
    if (trigger && !trigger.disabled) {
      trigger.focus();
      trigger.click();
    } else
      void run(async () => {
        throw Error(
          "This tool is busy or unavailable. Refresh your website and try again.",
        );
      });
  }
  async function openCopy(siteId: string) {
    await load();
    select("");
    I(siteId);
  }
  const current = state.sites.find((x) => x.id === id);
  const list = state.sites.filter(
    (x) =>
      (!w || w === x.workspace) &&
      !!x.archived === archive &&
      x.name.toLowerCase().includes(q.toLowerCase()),
  );
  function select(ws: string, a = false) {
    setJump(undefined);
    W(ws);
    I("");
    A(a);
    Q("");
    toggle(false);
    document.getElementById("dashboard-content")?.focus();
  }
  return (
    <div className={"dashboard " + (menu ? "menu" : "")}>
      <a className="dash-skip" href="#dashboard-content">
        Skip to dashboard
      </a>
      <aside
        id="dashboard-navigation"
        aria-label="Dashboard navigation"
        className="side"
        onKeyDown={(e) => {
          if (e.key === "Escape" && menu) {
            toggle(false);
            document.getElementById("open-navigation")?.focus();
          }
        }}
      >
        <button
          className="mobile"
          aria-label="Close navigation"
          onClick={() => {
            toggle(false);
            document.getElementById("open-navigation")?.focus();
          }}
        >
          Close navigation
        </button>
        <Logo />
        <nav aria-label="Workspaces and websites">
          <h3>Overview</h3>
          <button aria-pressed={!w && !archive} onClick={() => select("")}>
            <LayoutGrid />
            All websites
          </button>
          <button aria-pressed={archive} onClick={() => select("", true)}>
            <Archive />
            Archived
          </button>
          <h3>Workspaces</h3>
          {state.workspaces.map((space) => (
            <button
              aria-pressed={w === space.id}
              key={space.id}
              onClick={() => select(space.id)}
            >
              <Layers />
              {space.name}
            </button>
          ))}
          <button onClick={() => M("New workspace")}>
            <Plus />
            New workspace
          </button>
        </nav>
        {(state.installationOwner || state.superAdmin) && <Infrastructure />}
        {state.installationOwner && (
          <>
            <InstallationSettings reload={load} />
            <Administrators scope="installation" />
            <Updates />
          </>
        )}
        <button className="account" onClick={() => M("Account")}>
          <span>{state.user!.name[0]}</span>
          {state.user!.name}
        </button>
        <button
          onClick={() =>
            run(async () => {
              await api("logout", {});
              await load();
            })
          }
        >
          <LogOut />
          Sign out
        </button>
      </aside>
      <main
        className="desk"
        id="dashboard-content"
        aria-label="Website dashboard"
        tabIndex={-1}
      >
        <header>
          <button
            className="mobile"
            id="open-navigation"
            aria-controls="dashboard-navigation"
            aria-expanded={menu}
            aria-label="Navigation"
            onClick={() => toggle(!menu)}
          >
            <PanelLeft />
          </button>
          <Navigate
            state={state}
            current={current}
            workspace={select}
            action={M}
            tool={openTool}
            go={(target) => {
              select("");
              I(target.site);
              setJump(target);
              bump((n) => n + 1);
            }}
          />
          <Tools />
        </header>
        {state.account?.announcement && (
          <section
            className="listing"
            aria-label="Installation announcement"
            style={{ overflowWrap: "anywhere" }}
          >
            {state.account.announcement}
          </section>
        )}
        {error}
        {current ? (
          <>
            <button
              onClick={() => {
                setJump(undefined);
                I("");
              }}
            >
              <ArrowLeft />
              Websites
            </button>
            <div className="spread">
              <h1>{current.name}</h1>
              <div className="row">
                <button onClick={() => M("Activity")}>
                  <Activity />
                  Activity
                </button>
                <Ownership
                  key={"ownership" + current.id}
                  site={current}
                  load={load}
                />
                {current.role === "site_admin" && (
                  <button onClick={() => M("Collaborators")}>
                    <Users />
                    People
                  </button>
                )}
                {can(current.role, "manage") && (
                  <>
                    <Transfer
                      key={current.id}
                      workspace={current.workspace}
                      spaces={state.workspaces}
                      site={current}
                      done={openCopy}
                    />
                    <Analytics site={current.id} key={"stats" + current.id} />
                    <Inbox key={"inbox" + current.id} site={current.id} />
                    <SiteCapacity
                      site={current.id}
                      key={"usage" + current.id}
                    />
                    <Backups
                      site={current.id}
                      key={"backup" + current.id}
                      reload={load}
                    />
                    <Domains key={"domains" + current.id} site={current.id} />
                    <Extensions
                      key={"extensions" + current.id}
                      site={current.id}
                    />
                    <Keys key={"keys" + current.id} site={current.id} />
                    <Connections
                      key={current.id}
                      site={current.id}
                      load={load}
                    />
                    <button onClick={() => M("Collaborators")}>
                      <Users />
                      People
                    </button>
                    <button onClick={() => M("Archive website")}>
                      <Archive />
                      Archive
                    </button>
                  </>
                )}
              </div>
            </div>
            <p>
              {current.kind} · {current.template} · {current.locale} ·{" "}
              {current.timezone}
            </p>
            {current.id === nextSteps?.id && can(current.role, "manage") && (
              <section className="listing" aria-label="After setup">
                <h2>Continue setup</h2>
                <p>
                  Your first draft is private. You can return to these tools
                  from the task guide.
                </p>
                {nextSteps.domain && (
                  <button onClick={() => openTool("domains")}>
                    Plan a custom domain
                  </button>
                )}
                {nextSteps.mcp && (
                  <button onClick={() => openTool("mcp")}>
                    Connect an MCP client
                  </button>
                )}
                <button onClick={dismiss}>Dismiss steps</button>
              </section>
            )}
            <Publish site={current} key={"publish" + current.id}>
              <Content
                site={current}
                jump={jump?.site === current.id ? jump : undefined}
                key={current.id + sequence}
              />
            </Publish>
          </>
        ) : (
          <>
            <div className="spread">
              <h1>
                {archive
                  ? "Archived websites"
                  : state.workspaces.find((x) => x.id === w)?.name ||
                    "All websites"}
              </h1>
              {!archive && (
                <div className="row">
                  {state.workspaces.some(
                    (s) => s.id === w && s.role === "owner",
                  ) && <Administrators key={w} scope={w} />}
                  {w && list.length > 0 && (
                    <Portfolio
                      sites={list}
                      workspace={w}
                      manager={state.workspaces.some(
                        (s) => s.id === w && s.role && can(s.role, "manage"),
                      )}
                      key={"bulk" + w}
                    />
                  )}
                  {w && <Analytics workspace={w} key={w} />}
                  {state.workspaces.some(
                    (space) =>
                      space.id === w && space.role && can(space.role, "manage"),
                  ) && (
                    <a download href={"/api/v1/workspaces/" + w + "/export"}>
                      Export workspace ZIP
                    </a>
                  )}
                  {!!state.workspaces.length && (
                    <Transfer
                      workspace={w}
                      spaces={state.workspaces}
                      done={openCopy}
                    />
                  )}
                  <button
                    className="primary"
                    onClick={() =>
                      M(
                        state.workspaces.length
                          ? "New website"
                          : "New workspace",
                      )
                    }
                  >
                    <Plus />
                    New {state.workspaces.length ? "website" : "workspace"}
                  </button>
                </div>
              )}
            </div>
            <label className="search">
              <Search />
              <input
                aria-label="Search websites"
                placeholder="Search websites"
                value={q}
                onChange={(e) => Q(e.target.value)}
              />
            </label>
            <div className="cards">
              {list.map((s) => (
                <button
                  className="card"
                  key={s.id}
                  onClick={() => {
                    I(s.id);
                    if (s.archived) M("Restore website");
                  }}
                >
                  <span
                    className={
                      "sample t" + templates.findIndex((t) => t === s.template)
                    }
                  />
                  <strong>
                    {s.name}
                    {archive ? <RotateCcw /> : <Globe />}
                  </strong>
                  <small>
                    {state.workspaces.find((x) => x.id === s.workspace)?.name ||
                      "Shared with me"}{" "}
                    · {s.kind}
                  </small>
                </button>
              ))}
            </div>
            {!list.length && (
              <p>
                {q
                  ? "No websites match your search."
                  : archive
                    ? "No archived websites."
                    : "Create a website to start designing."}
              </p>
            )}
          </>
        )}
      </main>
      {modal && (
        <Manage
          title={modal}
          state={state}
          w={w}
          current={current}
          close={() => {
            M("");
            if (current?.archived) I("");
          }}
          load={async () => {
            await load();
            if (modal !== "Collaborators") {
              M("");
              select("");
            }
          }}
        />
      )}
    </div>
  );
}
function Manage({
  title,
  state,
  w,
  current: s,
  close,
  load,
}: Pick<Props, "state" | "load"> & {
  title: string;
  close: () => void;
  w: string;
  current?: Site;
}) {
  const [factor, F] = useState<{ configured: boolean; enabled: boolean }>();
  const [setup, Setup] = useState<{
    secret: string;
    recovery: string;
    ticket: string;
  }>();
  const [sessions, setSessions] = useState<
    { id: string; current: boolean; expires: number }[]
  >([]);
  const [action, setAction] = useState("recovery");
  const loadSessions = async () => setSessions(await api("sessions"));
  const [workspace, W] = useState(w || state.workspaces[0]?.id),
    [value, S] = useState(defaults),
    [code, C] = useState(""),
    [invitations, links] = useState<
      { id: string; role: string; expires: number }[]
    >([]),
    [members, U] = useState<(User & { role: string })[]>([]),
    [logs, L] = useState<
      { id: number; name: string; action: string; created: number }[]
    >([]);
  const { run, busy, error } = useTask(),
    base = "sites/" + s?.id + "/";
  const [historyFilter, filterHistory] = useState("all");
  const [historyStarts, setHistoryStarts] = useState<number[]>([]);
  async function activity(category: string, starts: number[]) {
    const before = starts.at(-1);
    const rows = await api<typeof logs>(
      base +
        "history?category=" +
        category +
        (before ? "&before=" + before : ""),
    );
    L(rows);
    filterHistory(category);
    setHistoryStarts(starts);
  }
  async function refresh() {
    U(await api(base + "members"));
    links(await api(base + "invitations"));
  }
  useEffect(() => {
    if (title === "Account")
      void run(async () => {
        await loadSessions();
        F(await api("authenticator"));
      });
    if (title === "Collaborators") void run(refresh);
    if (title === "Activity") void run(() => activity("all", []));
  }, []);
  return (
    <Modal title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = Object.fromEntries(new FormData(e.currentTarget));
          void run(async () => {
            if (title === "New workspace") await api("workspaces", form);
            if (title === "New website")
              await api("sites", { ...value, workspace });
            if (title === "Collaborators") {
              C(
                location.origin +
                  "/#join=" +
                  (await api<{ code: string }>(base + "invite", form)).code,
              );
              await refresh();
              return;
            }
            if (title === "Account") {
              if (action === "begin" || action === "disable") {
                if (action === "begin" && !setup) {
                  Setup(await api("authenticator", form));
                  return;
                }
                await api(
                  "authenticator",
                  setup
                    ? {
                        action: "enable",
                        otp: form.otp,
                        ticket: setup.ticket,
                        saved: form.saved === "on",
                      }
                    : form,
                );
                await load();
                return;
              }
              const res = await api<{ code: string }>("security", form);
              if (res.code) {
                C(res.code);
                return;
              }
            }
            if (title.endsWith(" website") && title !== "New website")
              await api(base + "archive", { archived: !s?.archived });
            await load();
          });
        }}
      >
        {title === "New workspace" ? (
          <label>
            Name
            <input name="name" required maxLength={80} />
          </label>
        ) : title === "New website" ? (
          <>
            <label>
              Workspace
              <select value={workspace} onChange={(e) => W(e.target.value)}>
                {state.workspaces.map((space) => (
                  <option value={space.id} key={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
            </label>
            <SiteFields value={value} change={S} />
          </>
        ) : title === "Account" ? (
          <>
            <p>{state.user?.email}</p>
            <p>Account ID · {state.user?.id}</p>
            {state.account?.lastLogin && (
              <p>
                Last successful sign-in ·{" "}
                {new Date(state.account.lastLogin).toLocaleString()} ·{" "}
                {state.account.method === "login.passkey"
                  ? "Passkey"
                  : state.account.method === "login.oidc"
                    ? "Single sign-on"
                    : "Password"}
              </p>
            )}
            <details>
              <summary>Active sessions ({sessions.length})</summary>
              {sessions.map((item) => (
                <div key={item.id} className="listing">
                  <strong>
                    {item.current ? "This browser" : "Other session"} ·{" "}
                    {item.id.slice(0, 8)}
                  </strong>
                  <p>Expires {new Date(item.expires).toLocaleString()}</p>
                  {!item.current && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await api("sessions/" + item.id + "/revoke", {});
                          await loadSessions();
                        })
                      }
                    >
                      End session
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={() => run(loadSessions)}
              >
                Refresh sessions
              </button>
            </details>
            <label>
              Security action
              <select
                name="action"
                value={action}
                onChange={(e) => {
                  Setup(undefined);
                  setAction(e.target.value);
                  C("");
                }}
              >
                <option value="recovery">
                  Replace single-use recovery code
                </option>
                <option value="revoke">Sign out all devices</option>
                <option value="password">Change password</option>
                {factor?.configured &&
                  (factor.enabled ? (
                    <option value="disable">Disable authenticator</option>
                  ) : (
                    <option value="begin">Set up authenticator</option>
                  ))}
              </select>
            </label>
            {factor && !factor.configured && (
              <small>
                Authenticator setup requires the operator to configure
                FLOW_MFA_KEY.
              </small>
            )}
            {setup && (
              <section className="listing">
                <p>
                  Add a time-based account to your authenticator app using this
                  setup key. Finish within 10 minutes.
                </p>
                <label>
                  Setup secret
                  <input readOnly value={setup.secret} />
                </label>
                <label>
                  Single-use recovery code
                  <input readOnly value={setup.recovery} />
                </label>
                <label>
                  <input type="checkbox" required name="saved" /> I saved this
                  replacement code offline
                </label>
                <p>
                  After confirmation sign in with the next code from your app.
                </p>
              </section>
            )}
            {(factor?.enabled || setup) && (
              <label>
                Authenticator code
                <input
                  name="otp"
                  autoComplete="one-time-code"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                />
              </label>
            )}
            {action !== "recovery" && (
              <p role="alert">
                This signs you out on every device and invalidates your
                integration keys.
                {action === "password"
                  ? " Your passkeys and old recovery code will also expire. Generate a new one after signing in."
                  : ""}
              </p>
            )}
            {action === "password" && (
              <label>
                New password
                <input
                  name="next"
                  type="password"
                  minLength={12}
                  maxLength={256}
                  autoComplete="new-password"
                  required
                />
              </label>
            )}
            {!setup && (
              <label>
                Current password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
            )}
          </>
        ) : title === "Collaborators" ? (
          <>
            {members.map((m) => (
              <div className="spread" key={m.id}>
                <label>
                  {m.email}
                  <select
                    aria-label={"Role for " + m.email}
                    disabled={busy}
                    value={m.role}
                    onChange={(e) => {
                      const role = e.target.value;
                      if (
                        !confirm(
                          "Change " +
                            m.email +
                            " from " +
                            m.role +
                            " to " +
                            role +
                            "?",
                        )
                      )
                        return;
                      void run(async () => {
                        try {
                          await api(base + "members/role", {
                            user: m.id,
                            previous: m.role,
                            role,
                          });
                        } finally {
                          await refresh();
                        }
                      });
                    }}
                  >
                    {Object.entries(roleNames).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    run(async () => {
                      if (!confirm("Remove " + m.email + " from this website?"))
                        return;
                      await api(base + "remove", { user: m.id });
                      await refresh();
                    })
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            {invitations.length > 0 && (
              <details>
                <summary>Unused invitations ({invitations.length})</summary>
                {invitations.map((link) => (
                  <div key={link.id} className="spread">
                    <p>
                      {link.role} · Expires{" "}
                      {new Date(link.expires).toLocaleString()}
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await api(base + "invitations/revoke", {
                            id: link.id,
                          });
                          C("");
                          await refresh();
                        })
                      }
                    >
                      Revoke link
                    </button>
                  </div>
                ))}
              </details>
            )}
            <p>
              Send the link privately. It grants one account access to {s?.name}{" "}
              and expires in 24 hours.
            </p>
            <p>
              Site Admins can edit, publish and manage people. Designers edit
              layouts and media. Content Editors change text and collections.
              SEO Managers change search metadata. Clients can leave review
              notes. All roles can view drafts.
            </p>
            <label>
              Invitation role
              <select name="role">
                {Object.entries(roleNames).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : title === "Activity" ? (
          <>
            <label>
              Show activity
              <select
                value={historyFilter}
                disabled={busy}
                onChange={(e) => {
                  const category = e.currentTarget.value;
                  void run(() => activity(category, []));
                }}
              >
                <option value="all">All activity</option>
                <option value="mcp">MCP and OAuth</option>
                <option value="saved">MCP draft receipts</option>
              </select>
            </label>
            <small>
              Tool calls record access. A draft receipt confirms a saved
              revision for a request UUID.
            </small>
            <div className="row">
              <button
                type="button"
                disabled={busy || !historyStarts.length}
                onClick={() =>
                  void run(() =>
                    activity(historyFilter, historyStarts.slice(0, -1)),
                  )
                }
              >
                Newer events
              </button>
              <button
                type="button"
                disabled={busy || logs.length < 50}
                onClick={() =>
                  void run(() =>
                    activity(historyFilter, [
                      ...historyStarts,
                      logs[logs.length - 1].id,
                    ]),
                  )
                }
              >
                Older events
              </button>
            </div>
            <p role="status">
              {busy
                ? "Loading activity…"
                : logs.length
                  ? "Page " +
                    (historyStarts.length + 1) +
                    " · " +
                    logs.length +
                    " events"
                  : "No events on this page."}
            </p>
            {logs.map((l) => (
              <p key={l.id} style={{ overflowWrap: "anywhere" }}>
                {l.name} · {l.action}
                <br />
                {new Date(l.created).toLocaleString()}
              </p>
            ))}
          </>
        ) : (
          <p>
            {s?.name} will be {s?.archived ? "restored" : "archived"}. Published
            releases stay online.
          </p>
        )}
        {code && (
          <label>
            {title === "Account"
              ? "Save your new code securely now"
              : "Private invitation link"}
            <input readOnly value={code} onFocus={(e) => e.target.select()} />
          </label>
        )}
        {error}
        {title !== "Activity" && (
          <Submit busy={busy}>
            {title === "Collaborators"
              ? "Generate link"
              : title.startsWith("New")
                ? "Create"
                : "Confirm"}
          </Submit>
        )}
      </form>
      {title === "Account" &&
        state.accountEmail &&
        (state.verifiedEmail ? (
          <p>Email verified for password resets</p>
        ) : (
          <VerifyEmail load={load} />
        ))}
      {title === "Account" && factor && supported() && (
        <Passkeys factor={factor.enabled} />
      )}
    </Modal>
  );
}

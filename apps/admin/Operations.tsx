import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { api, Modal, Submit, useTask } from "./ui";

type Settings = {
  version: number;
  announcement: string;
  invitations: boolean;
  connections: boolean;
};
export function InstallationSettings({
  reload,
}: {
  reload: () => Promise<void>;
}) {
  const [open, show] = useState(false),
    [data, set] = useState<Settings>();
  const { run, busy, error } = useTask();
  const load = () =>
    run(async () => set(await api<Settings>("installation/settings")));
  return (
    <>
      <button
        data-tool="installation-settings"
        onClick={() => {
          set(undefined);
          show(true);
          void load();
        }}
      >
        <SlidersHorizontal />
        Installation settings
      </button>
      {open && (
        <Modal title="Installation settings" close={() => show(false)}>
          {error}
          {data && (
            <form
              key={data.version}
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void run(async () => {
                  await api("installation/settings", {
                    version: data.version,
                    announcement: form.get("announcement"),
                    invitations: form.has("invitations"),
                    connections: form.has("connections"),
                  });
                  await reload();
                  show(false);
                });
              }}
            >
              <label>
                Dashboard announcement
                <textarea
                  name="announcement"
                  defaultValue={data.announcement}
                  maxLength={240}
                  rows={3}
                />
              </label>
              <small>
                All signed-in users see this message after refreshing Flow.
                Leave it empty to clear it.
              </small>
              <fieldset className="stack">
                <legend>New access across all workspaces</legend>
                <label>
                  <input
                    type="checkbox"
                    name="invitations"
                    defaultChecked={data.invitations}
                  />
                  Allow new invitations
                </label>
                <label>
                  <input
                    type="checkbox"
                    name="connections"
                    defaultChecked={data.connections}
                  />
                  Allow new MCP connections
                </label>
                <small>
                  Pausing new access leaves existing invitations and connections
                  active. You can still revoke them individually.
                </small>
              </fieldset>
              <Submit busy={busy}>Save installation settings</Submit>
            </form>
          )}
          {error && (
            <button disabled={busy} onClick={load}>
              Reload settings
            </button>
          )}
        </Modal>
      )}
    </>
  );
}

type Entry = { id: number };
function Log<T extends Entry>({
  path,
  label,
  row,
}: {
  path: string;
  label: string;
  row: (entry: T) => ReactNode;
}) {
  const [records, set] = useState<T[]>(),
    [more, next] = useState(false);
  const { run, busy, error } = useTask();
  const load = (before?: number) =>
    run(async () => {
      const page = await api<{ items: T[]; more: boolean }>(
        path + (before ? "?before=" + before : ""),
      );
      set(page.items);
      next(page.more);
    });
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !records) void load();
      }}
    >
      <summary>{label}</summary>
      {error}
      {busy && <p role="status">Loading history…</p>}
      {records?.length === 0 && <p>No events recorded.</p>}
      {records?.map((record) => (
        <div key={record.id} className="listing">
          {row(record)}
        </div>
      ))}
      <button disabled={busy} onClick={() => load()}>
        Show latest
      </button>
      {more && (
        <button disabled={busy} onClick={() => load(records?.at(-1)?.id)}>
          Older events
        </button>
      )}
    </details>
  );
}
type Job = Entry & {
  release: string;
  state: string;
  recorded: number;
  due: number;
};
export function JobLog({ site }: { site: string }) {
  return (
    <Log<Job>
      path={"sites/" + site + "/jobs"}
      label="Scheduled publishing history"
      row={(r) => (
        <>
          <strong>
            {r.state} · {new Date(r.recorded).toLocaleString()}
          </strong>
          <p>
            Release {r.release} · Scheduled for{" "}
            {new Date(r.due).toLocaleString()}
          </p>
        </>
      )}
    />
  );
}
type Check = Entry & {
  checked: number;
  installed: string;
  channel: string;
  source: "github" | "local";
  outcome: "verified" | "empty" | "failed";
  candidate: string | null;
};
export function UpdateLog() {
  return (
    <Log<Check>
      path="updates/history"
      label="Release check history"
      row={(r) => (
        <>
          <strong>
            {r.outcome === "verified"
              ? "Verified " + r.candidate
              : r.outcome === "empty"
                ? "No matching release"
                : "Check failed"}
          </strong>
          <p>
            {new Date(r.checked).toLocaleString()} ·{" "}
            {r.source === "local" ? "Uploaded files" : "GitHub"} · Installed{" "}
            {r.installed} · {r.channel}
          </p>
        </>
      )}
    />
  );
}

import { useEffect, useState } from "react";
import { UploadCloud, ExternalLink, History } from "lucide-react";
import { can, type Site } from "../../packages/core";
import { Modal, api, useTask } from "./ui";
type Releases = {
  active: string | null;
  base: string;
  etag: string | null;
  releases: {
    verified: number;
    state: string | null;
    due: number | null;
    created: number;
    id: string;
    files: number;
    bytes: number;
    base: string;
  }[];
};
type Report = {
  weights: {
    page: string;
    slug: string;
    html: number;
    images: number;
    total: number;
    recommendation: string;
  }[];
  warnings: string[];
  bytes: number;
  count: number;
  versions: string[];
  base: string;
};
export default function Publish({ site }: { site: Site }) {
  const [mode, setMode] = useState("publish"),
    [time, setTime] = useState(""),
    [changes, setChanges] = useState<{
      id: string;
      list: { title: string; change: string }[];
    }>();
  const [state, S] = useState<Releases>(),
    [report, R] = useState<Report>(),
    [past, H] = useState(false);
  const base = "sites/" + site.id + "/",
    { run, busy, error } = useTask(),
    allowed = can(site.role, "publish");
  const refresh = async () => S(await api(base + "releases"));
  useEffect(() => {
    void run(refresh);
  }, []);
  function activate(id: string | null) {
    if (
      !confirm(
        id
          ? "Switch the public website to this release? Drafts will stay unchanged."
          : "Take this website offline? Releases and drafts will be kept.",
      )
    )
      return;
    void run(async () => {
      await api(base + "activate", { etag: state?.etag, id });
      H(false);
      await refresh();
    });
  }
  return (
    <>
      <div className="spread">
        {state?.active ? (
          <a target="_blank" rel="noreferrer" href={state.base}>
            View live website <ExternalLink className="inline" />
          </a>
        ) : state ? (
          <span>Unpublished</span>
        ) : null}
        <div className="row">
          <button
            onClick={() =>
              run(async () => {
                await refresh();
                H(true);
              })
            }
          >
            <History />
            Releases
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await refresh();
                setMode("publish");
                setTime("");
                R(await api(base + "report"));
              })
            }
          >
            <UploadCloud />
            {allowed ? "Publish" : "Review site"}
          </button>
        </div>
      </div>
      {!report && !past && error}
      {report && (
        <Modal title="Review website" close={() => R(undefined)}>
          <p>
            {report.count} saved drafts · {report.base} ·{" "}
            {Math.ceil(report.bytes / 1024)} KB total
          </p>
          <details>
            <summary>Page sizes</summary>
            <p>
              Uncompressed HTML and unique images per page. The target is
              200,000 bytes. Network and device speed are unmeasured.
            </p>
            {report.weights.map((w) => (
              <div key={w.page} className="listing">
                <strong>
                  /{w.slug} · {w.total.toLocaleString()} bytes
                </strong>
                <p>
                  HTML {w.html.toLocaleString()} · Images{" "}
                  {w.images.toLocaleString()}
                </p>
                <small>{w.recommendation}</small>
              </div>
            ))}
          </details>
          {allowed && (
            <>
              <label>
                Publication
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="publish">Publish now</option>
                  <option value="stage">Stage privately</option>
                  <option value="schedule">Schedule publication</option>
                </select>
              </label>
              {mode === "schedule" && (
                <>
                  <label>
                    Publish after (
                    {Intl.DateTimeFormat().resolvedOptions().timeZone})
                    <input
                      type="datetime-local"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                    />
                  </label>
                  <p>
                    The next available five-minute check activates this
                    snapshot. A newer live release prevents activation. Only one
                    schedule can be pending per site.
                  </p>
                </>
              )}
              {mode === "stage" && (
                <p>
                  This creates a private snapshot. Open Releases to download or
                  activate it later.
                </p>
              )}
            </>
          )}
          {report.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
          {error}
          {allowed && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (
                    mode === "schedule" &&
                    (!time || !(new Date(time).getTime() > Date.now()))
                  )
                    throw Error("Select a future date and time.");
                  await api(base + "publish", {
                    mode,
                    due:
                      mode === "schedule"
                        ? new Date(time).getTime()
                        : undefined,
                    versions: report.versions,
                    etag: state?.etag,
                  });
                  R(undefined);
                  if (mode !== "publish") {
                    H(true);
                    setChanges(undefined);
                  }
                  await refresh();
                })
              }
            >
              {mode === "stage"
                ? "Stage release"
                : mode === "schedule"
                  ? "Schedule release"
                  : "Publish website"}
            </button>
          )}
        </Modal>
      )}
      {past && (
        <Modal title="Website releases" close={() => H(false)}>
          {allowed && <p>Static ZIP files link forms to the live website.</p>}
          {!state?.releases.length && <p>No releases yet.</p>}
          {state?.releases.map((r) => (
            <div className="listing" key={r.id}>
              {new Date(r.created).toLocaleString()} · {r.files} files ·{" "}
              {Math.ceil(r.bytes / 1024)} KB <small>{r.id.slice(0, 8)}</small>
              {r.state && (
                <p>
                  {r.state} · {new Date(r.due!).toLocaleString()}
                </p>
              )}
              {r.verified === 1 && (
                <>
                  <button
                    onClick={() =>
                      run(async () =>
                        setChanges({
                          id: r.id,
                          list: await api(
                            base + "releases/" + r.id + "/compare",
                          ),
                        }),
                      )
                    }
                  >
                    Compare drafts
                  </button>
                  {allowed && (
                    <a
                      href={"/api/v1/" + base + "releases/" + r.id + "/export"}
                      download
                    >
                      Download ZIP
                    </a>
                  )}
                  {changes?.id === r.id && (
                    <div>
                      <strong>Page revisions only</strong>
                      {changes.list.length ? (
                        changes.list.map((item, i) => (
                          <p key={i}>
                            {item.title} · {item.change}
                          </p>
                        ))
                      ) : (
                        <p>Same page revisions.</p>
                      )}
                    </div>
                  )}
                </>
              )}
              {allowed && r.state === "pending" && (
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api(base + "releases/" + r.id + "/cancel", {});
                      await refresh();
                    })
                  }
                >
                  Cancel schedule
                </button>
              )}
              {r.id === state.active ? (
                <strong>Live</strong>
              ) : (
                allowed &&
                r.state !== "pending" &&
                r.state !== "running" && (
                  <button disabled={busy} onClick={() => activate(r.id)}>
                    Activate
                  </button>
                )
              )}
            </div>
          ))}
          {allowed && state?.active && (
            <button disabled={busy} onClick={() => activate(null)}>
              Unpublish
            </button>
          )}
          {error}
        </Modal>
      )}
    </>
  );
}

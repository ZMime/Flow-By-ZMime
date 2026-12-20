import { useEffect, useState } from "react";
import { UploadCloud, ExternalLink, History } from "lucide-react";
import { can, type Site } from "../../packages/core";
import { Modal, api, useTask } from "./ui";
type Releases = {
  active: string | null;
  base: string;
  etag: string | null;
  releases: {
    created: number;
    id: string;
    files: number;
    bytes: number;
    base: string;
  }[];
};
type Report = {
  warnings: string[];
  bytes: number;
  count: number;
  versions: string[];
  base: string;
};
export default function Publish({ site }: { site: Site }) {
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
            All {report.count} active drafts will become public at {report.base}{" "}
            · {Math.ceil(report.bytes / 1024)} KB total
          </p>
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
                  await api(base + "publish", {
                    versions: report.versions,
                    etag: state?.etag,
                  });
                  R(undefined);
                  await refresh();
                })
              }
            >
              Publish website
            </button>
          )}
        </Modal>
      )}
      {past && (
        <Modal title="Website releases" close={() => H(false)}>
          {!state?.releases.length && <p>No releases yet.</p>}
          {state?.releases.map((r) => (
            <div className="listing" key={r.id}>
              {new Date(r.created).toLocaleString()} · {r.files} files ·{" "}
              {Math.ceil(r.bytes / 1024)} KB{" "}
              {r.id === state.active ? (
                <strong>Live</strong>
              ) : (
                allowed && (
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

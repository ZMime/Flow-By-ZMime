import { useState } from "react";
import { Activity } from "lucide-react";
import { Modal, api, useTask } from "./ui";
type Report = {
  stats: {
    sites: number;
    unprotected: number;
    latest: number | null;
    snapshots: number;
    media: number;
    releases: number;
    queued: number;
  };
  errors: { state: string; updated: number }[];
  storage: boolean;
  timestamp: number;
  https: boolean;
  analytics: boolean;
};
const date = (time: number) => new Date(time).toLocaleString();
export function Infrastructure() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Report>();
  const { run, error, busy } = useTask();
  const refresh = () =>
    run(async () => {
      setData(undefined);
      setData(await api("infrastructure"));
    });
  return (
    <>
      <button
        onClick={() => {
          setOpen(true);
          void refresh();
        }}
      >
        <Activity />
        Infrastructure
      </button>
      {open && (
        <Modal title="Flow Infrastructure Manager" close={() => setOpen(false)}>
          {error}
          <button disabled={busy} onClick={refresh}>
            {busy ? "Checking…" : "Refresh checks"}
          </button>
          {data && (
            <>
              <p>
                Checked {date(data.timestamp)} · {data.https ? "HTTPS" : "HTTP"}{" "}
                admin request
              </p>
              <section className="listing">
                <h3>Worker and database responding</h3>
                <p role={data.storage ? undefined : "alert"}>
                  {data.storage
                    ? "R2 metadata read succeeded"
                    : "R2 unavailable. Check the BUCKET binding before publishing."}
                </p>
                <p>
                  Analytics storage {data.analytics ? "configured" : "disabled"}
                </p>
              </section>
              <h3>Backups and storage</h3>
              <p>
                {data.stats.sites} active sites · {data.stats.unprotected}{" "}
                without a recorded snapshot
              </p>
              <p>
                Latest snapshot across all sites ·{" "}
                {data.stats.latest ? date(data.stats.latest) : "None recorded"}
              </p>
              <dl>
                {(
                  [
                    ["Original media", data.stats.media],
                    ["Release files", data.stats.releases],
                    ["Backup files", data.stats.snapshots],
                  ] as const
                ).map(([label, bytes]) => (
                  <div className="row" key={label}>
                    <dt>{label}</dt>
                    <dd>{bytes.toLocaleString()} bytes</dd>
                  </div>
                ))}
              </dl>
              <small>
                Recorded file sizes can differ from billable storage. Check the
                Cloudflare dashboard for quotas, costs and deployed versions.
              </small>
              <h3>Scheduled publishing</h3>
              <p>{data.stats.queued} queued or running</p>
              {data.errors.length ? (
                <>
                  <p>Latest unsuccessful jobs across all sites</p>
                  <ul>
                    {data.errors.map((e, i) => (
                      <li key={i}>
                        {date(e.updated)} · {e.state}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>No failed jobs recorded.</p>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

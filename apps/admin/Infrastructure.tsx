import { useState } from "react";
import { Activity } from "lucide-react";
import { Modal, api, useTask } from "./ui";
type Budget = ReturnType<typeof import("../worker/usage").budget>;
function Capacity({ title, data }: { title: string; data: Budget }) {
  return (
    <div className="listing">
      <h4>{title}</h4>
      <p>
        {data.bytes === null
          ? "Size unavailable"
          : data.bytes.toLocaleString() + " bytes"}
        {data.limit &&
          " of " + data.limit.toLocaleString() + " configured bytes"}
      </p>
      {data.percent !== null && (
        <progress
          aria-label={title}
          max={100}
          value={Math.min(100, data.percent)}
        />
      )}
      {data.warning && (
        <p role="alert">
          {data.percent}% of the configured budget used. Check provider usage
          and capacity before uploading more content.
        </p>
      )}
      {data.invalid && (
        <p role="alert">Set a positive byte count for this budget.</p>
      )}
    </div>
  );
}
type Report = {
  version: string;
  databaseBudget: Budget;
  storageBudget: Budget;
  routing: { hosts: number; inactive: number } | null;
  delivery: {
    pendingAlerts: number;
    failedAlerts: number;
    pendingReleases: number;
    failedReleases: number;
  } | null;
  stats: {
    versionTables: number;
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
                <p>Running version {data.version}</p>
                <p role={data.storage ? undefined : "alert"}>
                  {data.storage
                    ? "R2 metadata read succeeded"
                    : "R2 unavailable. Check the BUCKET binding before publishing."}
                </p>
                <p>
                  Analytics storage {data.analytics ? "configured" : "disabled"}
                </p>
              </section>
              <h3>Deployment checks</h3>
              <p>
                {data.stats.versionTables === 3
                  ? "Library, ownership and release delivery tables detected."
                  : "Check database migrations through 0032."}
              </p>
              {data.routing ? (
                <p>
                  {data.routing.hosts} configured hostnames ·{" "}
                  {data.routing.inactive} mapped to missing or archived sites.
                  Open Domains on a live site to check HTTPS routing.
                </p>
              ) : (
                <p role="alert">Unable to check the domain configuration.</p>
              )}
              <h3>Delivery queues</h3>
              {data.delivery ? (
                <>
                  <p>
                    Form alerts · {data.delivery.pendingAlerts} pending ·{" "}
                    {data.delivery.failedAlerts} failed
                  </p>
                  <p>
                    Release webhooks · {data.delivery.pendingReleases} pending ·{" "}
                    {data.delivery.failedReleases} failed
                  </p>
                </>
              ) : (
                <p>Delivery status unavailable</p>
              )}
              <h3>Backups and storage</h3>
              <Capacity title="D1 database" data={data.databaseBudget} />
              <Capacity
                title="Recorded R2 images, backups and releases"
                data={data.storageBudget}
              />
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

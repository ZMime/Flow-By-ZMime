import type { Snapshot } from "../../packages/core/cloudflare";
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
type Metrics = Awaited<
  ReturnType<typeof import("../worker/workerMetrics").workerMetrics>
>;
function WorkerUsage({ data }: { data: Metrics }) {
  if (data.state !== "ready")
    return (
      <p role={data.state === "disabled" ? undefined : "alert"}>
        {
          {
            disabled: "Worker usage monitoring is off.",
            invalid: "Check the FLOW_WORKER_METRICS secret format.",
            denied:
              "Cloudflare denied access. Check token expiry and Analytics Read permissions.",
            empty:
              "No samples today. Check the Worker name and allow time for analytics to arrive.",
            unavailable:
              "Worker usage unavailable. Check Cloudflare Analytics access and retry.",
          }[data.state]
        }
      </p>
    );
  return (
    <section className="listing">
      <h3>Worker usage since midnight UTC</h3>
      <p>
        Estimated for this Worker · {data.requests.toLocaleString()} requests ·{" "}
        {data.errors.toLocaleString()} errors ·{" "}
        {data.subrequests.toLocaleString()} subrequests
      </p>
      {data.limit && (
        <p role={data.warning ? "alert" : undefined}>
          {data.warning &&
            "This Worker alone has reached at least 80% of the daily allowance. "}
          Workers Free reference · {data.limit.toLocaleString()} requests per
          day across the account. Check current account usage in Cloudflare.
        </p>
      )}
      {data.cpuFailures > 0 && (
        <p role="alert">
          {data.cpuFailures.toLocaleString()} requests exceeded the CPU limit.
          Check Worker logs and review expensive routes.
        </p>
      )}
    </section>
  );
}
type Report = {
  deployments: Snapshot<"history">;
  builds: Snapshot<"builds">;
  publicationIssues: { action: string; created: number }[];
  worker: Metrics;
  integrationKeys: { expired: number; expiring: number } | null;
  formProtection: string;
  schedules: { enabled: number; failed: number; overdue: number } | null;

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
    catalogTables: number;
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
        data-tool="infrastructure"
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
              <WorkerUsage data={data.worker} />
              <section className="listing">
                <h3>Workers Builds</h3>
                {data.builds.state === "disabled" ? (
                  <p>
                    Build monitoring is off. Configure a Worker tag and read
                    access to see failed builds.
                  </p>
                ) : data.builds.state === "error" ? (
                  <p role="alert">{data.builds.message}</p>
                ) : data.builds.data.length ? (
                  <>
                    {data.builds.data.some(
                      (b) =>
                        b.build_outcome === "fail" ||
                        b.build_outcome === "terminated",
                    ) && (
                      <p role="alert">
                        A recent build failed or stopped early. Check its build
                        log and confirm which version is serving traffic before
                        retrying.
                      </p>
                    )}
                    <ul>
                      {data.builds.data.map((b) => (
                        <li key={b.build_uuid}>
                          {date(Date.parse(b.created_on))} ·{" "}
                          <code>{b.build_uuid.slice(0, 8)}</code> ·{" "}
                          {b.build_outcome ?? b.status ?? "Unknown"}
                        </li>
                      ))}
                    </ul>
                    <small>
                      Up to ten build attempts. A build can fail before
                      deployment.
                    </small>
                  </>
                ) : (
                  <p>No builds returned.</p>
                )}
                <h3>Recent Worker deployments</h3>
                {data.deployments.state === "disabled" ? (
                  <p>Deployment monitoring is off.</p>
                ) : data.deployments.state === "error" ? (
                  <p role="alert">{data.deployments.message}</p>
                ) : data.deployments.data.length ? (
                  <>
                    <p>
                      Cloudflare traffic allocations, newest first. These
                      percentages do not measure request success.
                    </p>
                    {data.deployments.data.map((item) => (
                      <details key={item.id}>
                        <summary>
                          {new Date(item.created_on).toLocaleString()} ·{" "}
                          {item.versions.length} version(s)
                        </summary>
                        <p>
                          Deployment <code>{item.id}</code>
                        </p>
                        {item.versions.map((v) => (
                          <p key={v.version_id}>
                            {v.percentage}% · <code>{v.version_id}</code>
                          </p>
                        ))}
                      </details>
                    ))}
                  </>
                ) : (
                  <p>No deployments returned.</p>
                )}
              </section>
              <a
                href="https://developers.cloudflare.com/workers/platform/limits/"
                target="_blank"
                rel="noreferrer"
              >
                Check current Workers limits
              </a>
              <h3>Deployment checks</h3>
              <p
                role={
                  data.formProtection === "incomplete" ? "alert" : undefined
                }
              >
                Public form Turnstile · {data.formProtection}
              </p>
              {(!data.schedules || data.stats.catalogTables !== 2) && (
                <p role="alert">Check database migrations through 0039.</p>
              )}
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
              {data.integrationKeys && (
                <p
                  role={
                    data.integrationKeys.expired ||
                    data.integrationKeys.expiring
                      ? "alert"
                      : undefined
                  }
                >
                  Integration keys · {data.integrationKeys.expired} expired in
                  the past week · {data.integrationKeys.expiring} expire in the
                  next week.{" "}
                  {!!(
                    data.integrationKeys.expired ||
                    data.integrationKeys.expiring
                  ) && "Review and rotate affected keys with the site manager."}
                </p>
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
              {data.schedules && (
                <p
                  role={
                    data.schedules.failed || data.schedules.overdue
                      ? "alert"
                      : undefined
                  }
                >
                  {data.schedules.enabled} enabled backup schedules ·{" "}
                  {data.schedules.failed} failed on the last attempt ·{" "}
                  {data.schedules.overdue} overdue by more than an hour.{" "}
                  {!!(data.schedules.failed || data.schedules.overdue) &&
                    "Check scheduled triggers, owner permissions and R2 access."}
                </p>
              )}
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
              <h3>Publication issues</h3>
              {data.publicationIssues.length ? (
                <>
                  <p>
                    Recent attempts that need review. Check the website’s
                    Releases before retrying.
                  </p>
                  <ul>
                    {data.publicationIssues.map((issue, i) => (
                      <li key={i}>
                        {date(issue.created)} ·{" "}
                        {issue.action === "publication.issue.files"
                          ? "Storage write failed"
                          : issue.action === "publication.issue.database"
                            ? "Database confirmation missing"
                            : "Activation status uncertain"}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>No publication issues recorded.</p>
              )}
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

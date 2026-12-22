import { Providers } from "./Providers";
import { ChartNoAxesCombined } from "lucide-react";
import { useState } from "react";
import { api, Modal, useTask } from "./ui";
import { daily, type Report, type Count } from "../../packages/core/analytics";
type Result =
  | { available: false }
  | ({ available: true } & (
      | Report
      | {
          days: number;
          more: boolean;
          sites: {
            id: string;
            name: string;
            views: number;
            forms: number;
            enabled: boolean;
          }[];
        }
    ));
function Ranking({
  title,
  rows,
  select,
}: {
  title: string;
  rows: Count[];
  select?: (path: string) => void;
}) {
  if (!rows.length) return null;
  return (
    <section className="ranking">
      <h3>{title}</h3>
      {rows.map((row) => (
        <div key={row.label}>
          <div className="spread">
            {select ? (
              <button
                className="metric-link"
                aria-label={"Inspect " + row.label}
                onClick={() => select(row.label)}
              >
                {row.label}
              </button>
            ) : (
              <span>{row.label}</span>
            )}
            <strong>
              {row.views}
              {row.forms > 0
                ? " · " + row.forms + (row.forms === 1 ? " form" : " forms")
                : ""}
            </strong>
          </div>
          <meter
            min={0}
            max={Math.max(1, ...rows.map((r) => r.views))}
            value={row.views}
            aria-label={row.label + " views"}
          />
        </div>
      ))}
    </section>
  );
}
function Detail({
  report,
  select,
}: {
  report: Report;
  select: (path: string) => void;
}) {
  const trend = daily(report);
  const prior = report.previous;
  const max = Math.max(1, ...trend.map((d) => d.views));
  return (
    <>
      <div className="metrics">
        {[
          [report.views, "Page views"],
          [report.forms, "Forms sent"],
          [
            report.averageMs === null ? "—" : report.averageMs + " ms",
            "Worker time",
          ],
        ].map(([v, k]) => (
          <div key={k}>
            <strong>{v}</strong>
            {k}
          </div>
        ))}
      </div>
      {prior && (
        <details className="comparison">
          <summary>Previous period · {prior.views} views</summary>
          <p>
            {prior.from} – {prior.through} UTC
          </p>
          <p>
            {prior.forms} accepted forms. The current period includes today so
            far. Counts include only recorded traffic.
          </p>
        </details>
      )}
      <h3>Views by day</h3>
      <div className="trend">
        {trend.map((d) => (
          <span
            key={d.label}
            title={d.label + " · " + d.views + " views"}
            style={{
              height: Math.max(2, (100 * d.views) / max) + "%",
              opacity: d.views ? 1 : 0.22,
            }}
          />
        ))}
      </div>
      <div className="spread">
        <small>{trend[0].label}</small>
        <small>Today · UTC</small>
      </div>
      <details>
        <summary>Daily counts</summary>
        {trend.map((d) => (
          <p key={d.label}>
            {d.label} · {d.views} views · {d.forms}{" "}
            {d.forms === 1 ? "form" : "forms"}
          </p>
        ))}
      </details>
      {!report.path && (
        <Ranking title="Popular pages" rows={report.pages} select={select} />
      )}
      <Ranking title="Traffic sources" rows={report.sources} />
      <Ranking title="Referrers" rows={report.referrers} />
      <Ranking title="Devices · estimated" rows={report.devices} />
      <Ranking title="Countries · estimated" rows={report.countries} />
      <p>
        Counts include eligible HTML requests and accepted forms. Worker time
        measures average response preparation. Unique visitors and browser
        performance are unavailable.
      </p>
    </>
  );
}
export function Analytics({
  site,
  workspace,
}: {
  site?: string;
  workspace?: string;
}) {
  const [data, set] = useState<Result>(),
    [offset, O] = useState(0),
    [days, D] = useState(7);
  const { run, error, busy } = useTask();
  const path =
    (site ? "sites/" + site : "workspaces/" + workspace) + "/analytics";
  const current = data?.available && !("sites" in data) ? data.path : null;
  const filter = (value: string | null) =>
    value ? "&slug=" + encodeURIComponent(value.slice(1)) : "";
  const load = async (d = days, o = 0, focus = current) => {
    const r = await api<Result>(
      path + "?days=" + d + "&offset=" + o + filter(focus),
    );
    D(d);
    O(o);
    set(r);
  };
  return (
    <>
      <button disabled={busy} onClick={() => run(() => load())}>
        <ChartNoAxesCombined />
        {site ? "Analytics" : "Workspace analytics"}
      </button>
      {data ? (
        <Modal
          title={site ? "Site analytics" : "Workspace analytics"}
          close={() => set(undefined)}
        >
          {error}
          {site && <Providers key={site} site={site} />}
          {!data.available ? (
            <p>
              Analytics storage is off. See the optional analytics section in
              the deployment guide to configure it.
            </p>
          ) : (
            <>
              <div className="row">
                {[1, 7, 30].map((d) => (
                  <button
                    key={d}
                    disabled={busy}
                    aria-pressed={days === d}
                    onClick={() => run(() => load(d))}
                  >
                    {d === 1 ? "Today" : d + " days"}
                  </button>
                ))}
                <button
                  disabled={busy}
                  onClick={() => run(() => load(days, offset))}
                >
                  Refresh
                </button>
              </div>
              {"sites" in data ? (
                <>
                  <p>Active websites · views and accepted forms</p>
                  {data.sites.map((s) => (
                    <div className="listing" key={s.id}>
                      <b>{s.name}</b>
                      <p>
                        {s.views} views · {s.forms}{" "}
                        {s.forms === 1 ? "form" : "forms"} ·{" "}
                        {s.enabled ? "On" : "Off"}
                      </p>
                    </div>
                  ))}
                  <div className="row">
                    {offset > 0 && (
                      <button
                        disabled={busy}
                        onClick={() => run(() => load(days, offset - 10))}
                      >
                        Previous
                      </button>
                    )}
                    {data.more && (
                      <button
                        disabled={busy}
                        onClick={() => run(() => load(days, offset + 10))}
                      >
                        Next
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Anonymous counts · {data.enabled ? "On" : "Off"} · retained
                    for 30 days. No cookies or stored visitor IDs. Check your
                    privacy notice before enabling.
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api(path, {
                          version: data.version,
                          enabled: !data.enabled,
                        });
                        await load();
                      })
                    }
                  >
                    {data.enabled ? "Disable analytics" : "Enable analytics"}
                  </button>
                  <div className="row">
                    <a
                      href={
                        "/api/v1/" +
                        path +
                        "?format=csv&days=" +
                        days +
                        filter(data.path)
                      }
                      download
                    >
                      Download analytics CSV
                    </a>
                    {data.path && (
                      <button
                        disabled={busy}
                        onClick={() => run(() => load(days, 0, null))}
                      >
                        All pages
                      </button>
                    )}
                  </div>
                  {data.path && (
                    <h3 style={{ overflowWrap: "anywhere" }}>
                      Page · {data.path}
                    </h3>
                  )}
                  <Detail
                    report={data}
                    select={(path) => run(() => load(days, 0, path))}
                  />
                </>
              )}
            </>
          )}
        </Modal>
      ) : (
        error
      )}
    </>
  );
}

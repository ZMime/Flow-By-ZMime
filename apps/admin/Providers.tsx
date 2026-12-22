import { useState } from "react";
import { api, useTask } from "./ui";
const names = {
  ga4: "Google Analytics 4",
  search: "Google Search Console",
  cloudflare: "Cloudflare Web Analytics",
  crux: "Chrome UX Report",
};
type Source = keyof typeof names;
type Result = { period: string; values: Record<string, number> };
export function Providers({ site }: { site: string }) {
  const [options, set] = useState<{
    providers: Source[];
    verification: boolean;
  }>();
  const [days, choose] = useState(7),
    [report, show] = useState<Result & { source: Source }>();
  const { run, busy, error } = useTask();
  const url = "sites/" + site + "/providers";
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !options)
          void run(async () => set(await api(url)));
      }}
    >
      <summary>External reports</summary>
      {options && (
        <>
          {options.verification && (
            <p>
              Search verification is configured. Publish the full website to
              update the homepage tag.
            </p>
          )}
          {!options.providers.length ? (
            <p>
              No providers connected. See the reporting section of the
              deployment guide.
            </p>
          ) : (
            <>
              <p>
                Choose a provider to request its site totals. Each service
                counts traffic independently. Chrome UX Report uses its own
                collection period.
              </p>
              <label>
                Completed calendar days
                <select
                  disabled={busy}
                  value={days}
                  onChange={(e) => {
                    choose(Number(e.target.value));
                    show(undefined);
                  }}
                >
                  {[1, 7, 28, 30].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
              <div className="row">
                {options.providers.map((source) => (
                  <button
                    key={source}
                    disabled={busy}
                    onClick={() => {
                      show(undefined);
                      void run(async () =>
                        show({
                          ...(await api<Result>(
                            url + "?provider=" + source + "&days=" + days,
                          )),
                          source,
                        }),
                      );
                    }}
                  >
                    {names[source]}
                  </button>
                ))}
              </div>
              {report && (
                <section aria-live="polite">
                  <h3>{names[report.source]}</h3>
                  <p>{report.period}</p>
                  {Object.entries(report.values).map(([label, value]) => (
                    <div className="spread" key={label}>
                      <span>{label}</span>
                      <strong>{value.toLocaleString()}</strong>
                    </div>
                  ))}
                  {!Object.keys(report.values).length && (
                    <p>No measurements returned.</p>
                  )}
                </section>
              )}
            </>
          )}
        </>
      )}
      {busy && <p role="status">Loading report…</p>}
      {error}
    </details>
  );
}

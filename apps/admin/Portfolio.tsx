import type { HostingPlan } from "../../packages/core/hosting";
import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { api, Modal, useTask } from "./ui";
import { can, type Site } from "../../packages/core";
type Usage = {
  media: number;
  backups: number;
  releases: number;
  latest: number | null;
  pages: number;
};
type Review = {
  blocked: boolean;
  versions: string[];
  warnings: string[];
  bytes: number;
  count: number;
  base: string;
};
type Row = {
  site: Site;
  usage?: Usage;
  report?: Review;
  etag?: string | null;
  error?: string;
  result?: string;
};
export function Portfolio({
  sites,
  workspace,
  manager,
}: {
  sites: Site[];
  workspace: string;
  manager: boolean;
}) {
  const [plan, planned] = useState<HostingPlan>();
  async function reviewHosting() {
    const params = new URLSearchParams();
    ids.forEach((id) => params.append("site", id));
    planned(await api("workspaces/" + workspace + "/hosting?" + params));
  }
  const [open, O] = useState(false),
    [rows, R] = useState<Row[]>([]),
    [ids, I] = useState<string[]>([]),
    [step, S] = useState<"pick" | "review" | "confirm" | "done">("pick"),
    [mode, M] = useState<"publish" | "stage">("stage");
  const { busy, run, error } = useTask();
  function reset() {
    planned(undefined);
    S("pick");
    R([]);
    I([]);
  }
  function check() {
    void run(async () => {
      const list: Row[] = [];
      for (const site of sites.filter((s) => ids.includes(s.id))) {
        const row: Row = { site };
        const path = "sites/" + site.id + "/";
        try {
          if (can(site.role, "manage"))
            row.usage = await api<Usage>(path + "usage");
          if (can(site.role, "publish"))
            row.etag = (
              await api<{ etag: string | null }>(path + "releases")
            ).etag;
          row.report = await api<Review>(path + "report");
        } catch (e) {
          row.error = (e as Error).message;
        }
        list.push(row);
      }
      R(list);
      S("review");
      I([]);
    });
  }
  function commit() {
    void run(async () => {
      const list = [...rows];
      for (const row of list) {
        if (
          !row.report ||
          row.report.blocked ||
          row.etag === undefined ||
          !ids.includes(row.site.id)
        )
          continue;
        try {
          await api("sites/" + row.site.id + "/publish", {
            mode,
            versions: row.report.versions,
            etag: row.etag,
          });
          row.result = mode === "publish" ? "Published" : "Staged privately";
        } catch (e) {
          row.result = "Check release history · " + (e as Error).message;
        }
        R([...list]);
      }
      S("done");
    });
  }
  const toggle = (site: Site) => (
    <label>
      <input
        type="checkbox"
        disabled={busy || (!ids.includes(site.id) && ids.length >= 10)}
        checked={ids.includes(site.id)}
        onChange={(e) => {
          planned(undefined);
          I(
            e.target.checked
              ? [...ids, site.id]
              : ids.filter((id) => id !== site.id),
          );
        }}
      />
      {site.name}
    </label>
  );
  return (
    <>
      <button
        onClick={() => {
          reset();
          O(true);
        }}
      >
        <ClipboardCheck />
        Review websites
      </button>
      {open && (
        <Modal
          title="Workspace review"
          close={() => {
            if (!busy) O(false);
          }}
        >
          {error}
          {step === "pick" ? (
            <>
              <p>
                Choose up to ten websites to check draft SEO, links, publication
                readiness and recorded file sizes.
              </p>
              {sites.map((site) => (
                <div key={site.id}>{toggle(site)}</div>
              ))}
              {manager && (
                <details>
                  <summary>Plan dedicated hosting</summary>
                  <p>
                    These sites share one installation. Review separate resource
                    names and a rollout for each selected website. This proposal
                    makes no changes. Check availability, costs and provider
                    limits before provisioning.
                  </p>
                  <button
                    disabled={busy || !ids.length}
                    onClick={() => run(reviewHosting)}
                  >
                    Preview hosting plan
                  </button>
                  {plan && (
                    <>
                      {plan.targets.map((t) => (
                        <section key={t.site}>
                          <h3>{sites.find((s) => s.id === t.site)?.name}</h3>
                          <dl>
                            <dt>Worker</dt>
                            <dd>{t.worker}</dd>
                            <dt>D1 database</dt>
                            <dd>{t.d1.name}</dd>
                            <dt>R2 bucket</dt>
                            <dd>{t.r2.name}</dd>
                          </dl>
                          <p>
                            Start from Flow {t.deployment.baseline}. Initialize
                            a separate installation, import a private website
                            copy and verify it. Keep a separate checkpoint and
                            approve each traffic change independently.
                          </p>
                        </section>
                      ))}
                      <a
                        download="flow-hosting-plan.json"
                        href={
                          "data:application/json;charset=utf-8," +
                          encodeURIComponent(JSON.stringify(plan, null, 2))
                        }
                      >
                        Download hosting plan
                      </a>
                    </>
                  )}
                </details>
              )}
              <button disabled={busy || !ids.length} onClick={check}>
                {busy ? "Checking websites…" : "Run checks"}
              </button>
            </>
          ) : (
            <>
              {rows
                .filter((r) => step === "review" || ids.includes(r.site.id))
                .map(({ site, usage, report, etag, error, result }) => (
                  <section className="listing" key={site.id}>
                    {step === "review" &&
                    report &&
                    !report.blocked &&
                    etag !== undefined ? (
                      toggle(site)
                    ) : (
                      <strong>{site.name}</strong>
                    )}
                    {usage && (
                      <p>
                        {usage.pages} active drafts ·{" "}
                        {usage.media.toLocaleString()} media bytes ·{" "}
                        {usage.releases.toLocaleString()} release bytes ·{" "}
                        {usage.backups.toLocaleString()} backup bytes ·{" "}
                        {usage.latest
                          ? "Last backup " +
                            new Date(usage.latest).toLocaleDateString()
                          : "No backup"}
                      </p>
                    )}
                    {error && <p role="alert">{error}</p>}
                    {report && (
                      <>
                        <small>{report.base}</small>
                        <p>
                          {report.count} drafts ·{" "}
                          {report.bytes.toLocaleString()} bytes to publish
                        </p>
                        <details>
                          <summary>
                            {report.warnings.length} review notes
                          </summary>
                          <ul>
                            {report.warnings.map((n, i) => (
                              <li key={i}>{n}</li>
                            ))}
                          </ul>
                        </details>
                      </>
                    )}
                    {result && <p role="status">{result}</p>}
                  </section>
                ))}
              {step === "review" && (
                <div className="row">
                  {(["stage", "publish"] as const).map((m) => (
                    <button
                      key={m}
                      disabled={!ids.length}
                      onClick={() => {
                        M(m);
                        S("confirm");
                      }}
                    >
                      {m === "stage" ? "Review staging" : "Review publishing"}
                    </button>
                  ))}
                </div>
              )}
              {step === "confirm" && (
                <>
                  <p>
                    {mode === "publish"
                      ? "All reviewed drafts on these sites will go live."
                      : "Existing public versions will remain active."}{" "}
                    Each site is processed independently. A later failure leaves
                    earlier successes in place.
                  </p>
                  <button disabled={busy} onClick={commit}>
                    {busy
                      ? "Processing…"
                      : mode === "publish"
                        ? "Confirm live publication"
                        : "Confirm private staging"}
                  </button>
                  <button disabled={busy} onClick={() => S("review")}>
                    Back
                  </button>
                </>
              )}
              {step !== "confirm" && (
                <button disabled={busy} onClick={reset}>
                  New review
                </button>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

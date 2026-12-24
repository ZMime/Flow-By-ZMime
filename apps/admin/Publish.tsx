import {
  lazy,
  Suspense,
  createContext,
  type ReactNode,
  useEffect,
  useState,
} from "react";
import { UploadCloud, ExternalLink, History } from "lucide-react";
import { can, type Site } from "../../packages/core";
import { Modal, api, useTask } from "./ui";
const StaticCode = lazy(() => import("./StaticCode"));
type Releases = {
  active: string | null;
  base: string;
  etag: string | null;
  releases: {
    verified: number;
    delivery: string | null;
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
  guard: { version: number; strict: boolean; budget: number };
  peak: number;
  weights: {
    page: string;
    slug: string;
    html: number;
    images: number;
    fonts: number;
    clips: number;
    total: number;
    recommendation: string;
    diagnostics: ReturnType<
      typeof import("../../packages/engine/performance").inspectOutput
    > & { accessibility: number };
  }[];
  warnings: string[];
  bytes: number;
  count: number;
  blocked: boolean;
  versions: string[];
  base: string;
};
export const DesignerReview = createContext<
  | ((
      id: string,
      version: number,
      only: boolean,
      current: () => boolean,
    ) => Promise<void>)
  | null
>(null);
export default function Publish({
  site,
  children,
}: {
  site: Site;
  children?: ReactNode;
}) {
  const [code, customize] = useState("");
  const [expected, expectRevision] = useState("");
  const [search, setSearch] =
    useState<
      ReturnType<typeof import("../../packages/engine/seo").searchAudit>
    >();
  const [single, choose] = useState(""),
    [options, setOptions] = useState<
      { id: string; title: string; archived: number }[]
    >([]);
  const [verified, setVerified] = useState<{
    id: string;
    files: number;
    bytes: number;
  }>();
  const [mode, setMode] = useState("publish"),
    [time, setTime] = useState(""),
    [changes, setChanges] = useState<{
      id: string;
      to?: string;
      list: { title: string; change: string }[];
    }>();
  const [state, S] = useState<Releases>(),
    [report, R] = useState<Report>(),
    [past, H] = useState(false);
  const base = "sites/" + site.id + "/",
    { run, busy, error } = useTask(),
    allowed = can(site.role, "publish");
  const refresh = async () => {
    const current = await api<Releases>(base + "releases");
    S(current);
    if (current.active && allowed) setOptions(await api(base + "pages"));
    else choose("");
    return current;
  };
  useEffect(() => {
    void run(async () => {
      await refresh();
    });
  }, []);
  async function reviewDesigner(
    id: string,
    version: number,
    only: boolean,
    current: () => boolean,
  ) {
    if (busy || report || past)
      throw Error("Wait for the current release check to finish.");
    const releases = await refresh();
    if (only && !releases.active)
      throw Error(
        "Publish the whole website before releasing an individual draft.",
      );
    const next = await api<Report>(
      base + "report" + (only ? "?page=" + id : ""),
    );
    const revision = id + ":" + version;
    if (!current() || !next.versions.includes(revision))
      throw Error(
        "This draft changed during review. Save your work or reopen the latest version and try again.",
      );
    expectRevision(revision);
    choose(only ? id : "");
    setMode("publish");
    setTime("");
    R(next);
  }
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
            data-tool="releases"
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
            data-tool="seo"
            disabled={busy}
            onClick={() =>
              run(async () => setSearch(await api(base + "search-audit")))
            }
          >
            SEO audit
          </button>
          {allowed && state?.active && (
            <label>
              Release scope
              <select
                disabled={!!report}
                onFocus={() =>
                  void run(async () => {
                    setOptions(await api(base + "pages"));
                  })
                }
                value={single}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Whole website</option>
                {options
                  .filter((p) => !p.archived)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      Only {p.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <button
            data-tool="review"
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const current = await refresh();
                if (single && !current.active)
                  throw Error("The website is offline. Review a full release.");
                expectRevision("");
                setMode("publish");
                setTime("");
                R(
                  await api(
                    base + "report" + (single ? "?page=" + single : ""),
                  ),
                );
              })
            }
          >
            <UploadCloud />
            {allowed ? "Publish" : "Review site"}
          </button>
        </div>
      </div>
      <DesignerReview.Provider value={reviewDesigner}>
        {children}
      </DesignerReview.Provider>
      {search && (
        <Modal title="Draft SEO audit" close={() => setSearch(undefined)}>
          <p>
            {search.sitemap.length} of {search.pages.length} pages eligible for
            the sitemap · {search.broken.length} broken internal links
          </p>
          <p>
            Based on saved drafts and explicit page links. Search engines decide
            what appears in results.
          </p>
          {search.site.map((message, i) => (
            <p key={i}>{message}</p>
          ))}
          {search.broken.map((l, i) => (
            <p key={i}>
              Missing destination from /{l.from} to /{l.to}
            </p>
          ))}
          {search.pages.map((item) => (
            <details key={item.id}>
              <summary>
                {item.title} · /{item.slug} · {item.issues.length} page warnings
              </summary>
              <p>
                {item.indexed ? "Included in sitemap" : "Excluded from sitemap"}{" "}
                · {item.incoming} linking pages
              </p>
              {item.issues.map((message, i) => (
                <p key={i}>{message}</p>
              ))}
              {item.suggestions.length > 0 && (
                <p>
                  Consider adding a link from{" "}
                  {item.suggestions.map((x) => "/" + x).join(", ")}.
                </p>
              )}
            </details>
          ))}
        </Modal>
      )}
      {!report && !past && error}
      {report && (
        <Modal title="Review website" close={() => R(undefined)}>
          {single && (
            <p>
              Only the saved draft for{" "}
              <strong>{options.find((x) => x.id === single)?.title}</strong>{" "}
              will change. Other pages use their live revisions. Navigation,
              archives, feeds and sitemaps are rebuilt.
            </p>
          )}
          <p>
            {report.count} pages and posts · {report.base} ·{" "}
            {Math.ceil(report.bytes / 1024)} KB total
          </p>
          <details>
            <summary>
              Performance Guard · {report.guard.strict ? "Strict" : "Advisory"}{" "}
              · {report.guard.budget.toLocaleString()} bytes
            </summary>
            <p>
              Largest page including generated archives ·{" "}
              {report.peak.toLocaleString()} bytes. Strict mode blocks new
              releases and activation of oversized or unmeasured releases across
              this workspace. Existing live pages stay online.
            </p>
            {can(site.role, "manage") && (
              <form
                key={report.guard.version}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  if (
                    !confirm(
                      "Apply this page size policy to every website in this workspace?",
                    )
                  )
                    return;
                  void run(async () => {
                    await api(base + "performance-policy", {
                      workspace: site.workspace,
                      version: report.guard.version,
                      budget: Number(data.get("budget")),
                      strict: data.has("strict"),
                    });
                    R(
                      await api(
                        base + "report" + (single ? "?page=" + single : ""),
                      ),
                    );
                  });
                }}
              >
                <label>
                  Maximum bytes per page
                  <input
                    required
                    name="budget"
                    type="number"
                    min={1000}
                    max={200000}
                    defaultValue={report.guard.budget}
                  />
                </label>
                <label>
                  <input
                    name="strict"
                    type="checkbox"
                    defaultChecked={report.guard.strict}
                  />{" "}
                  Enforce workspace budget
                </label>
                <button disabled={busy}>Save workspace policy</button>
              </form>
            )}
          </details>
          <details>
            <summary>Page sizes</summary>
            <p>
              Uncompressed HTML, hosted fonts, full clips and unique images per
              page. CSS and inline JavaScript are included in HTML. Diagnostics
              are estimates from generated markup. Network and device speed are
              unmeasured.
            </p>
            {report.weights.map((w) => (
              <div key={w.page} className="listing">
                <strong>
                  /{w.slug} · {w.total.toLocaleString()} bytes
                </strong>
                <p>
                  HTML {w.html.toLocaleString()} · Images{" "}
                  {w.images.toLocaleString()} · Fonts {w.fonts.toLocaleString()}{" "}
                  · Clips {w.clips.toLocaleString()}
                </p>
                <p>
                  CSS {w.diagnostics.css.toLocaleString()} bytes · Inline
                  JavaScript {w.diagnostics.javascript} bytes ·{" "}
                  {w.diagnostics.elements} elements
                </p>
                <p>
                  {w.diagnostics.blocking} blocking resources ·{" "}
                  {w.diagnostics.externalScripts} external scripts (
                  {w.diagnostics.thirdPartyScripts} third-party) ·{" "}
                  {w.diagnostics.unstable} unsized media ·{" "}
                  {w.diagnostics.accessibility} accessibility warnings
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
          {expected && !report.versions.includes(expected) && (
            <p role="alert">
              The designer revision has changed. Close this review and reopen
              the latest draft.
            </p>
          )}
          {report.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
          {error}
          {error && allowed && (
            <button
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await refresh();
                  R(undefined);
                  H(true);
                  setChanges(undefined);
                })
              }
            >
              Check release status
            </button>
          )}
          {allowed && (
            <button
              className="primary"
              disabled={
                busy ||
                report.blocked ||
                (!!expected && !report.versions.includes(expected))
              }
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
                    page: single || undefined,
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
                  : single
                    ? "Publish selected draft"
                    : "Publish website"}
            </button>
          )}
        </Modal>
      )}
      {allowed && code && (
        <Suspense fallback={<p role="status">Loading export tools…</p>}>
          <StaticCode url={code} close={() => customize("")} />
        </Suspense>
      )}
      {past && !code && (
        <Modal title="Website releases" close={() => H(false)}>
          {allowed && <p>Static ZIP files link forms to the live website.</p>}
          {!state?.releases.length && <p>No releases yet.</p>}
          {state?.releases.map((r) => (
            <div className="listing" key={r.id}>
              {new Date(r.created).toLocaleString()} · {r.files} files ·{" "}
              {Math.ceil(r.bytes / 1024)} KB <small>{r.id.slice(0, 8)}</small>
              {r.delivery && <p>Release webhook · {r.delivery}</p>}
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
                  {allowed && (
                    <button
                      onClick={() =>
                        customize(
                          "/api/v1/" + base + "releases/" + r.id + "/export",
                        )
                      }
                    >
                      Customize ZIP
                    </button>
                  )}
                  {can(site.role, "manage") && (
                    <a
                      download
                      href={
                        "/api/v1/" +
                        base +
                        "releases/" +
                        r.id +
                        "/export?format=recovery"
                      }
                    >
                      Back up original release
                    </a>
                  )}
                  {allowed && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          setVerified(undefined);
                          const result = await api<{
                            files: number;
                            bytes: number;
                          }>(base + "releases/" + r.id + "/verify");
                          setVerified({ id: r.id, ...result });
                        })
                      }
                    >
                      Verify stored files
                    </button>
                  )}
                  {verified?.id === r.id && (
                    <p role="status">
                      Verified {verified.files} files ·{" "}
                      {verified.bytes.toLocaleString()} bytes
                    </p>
                  )}
                  {state.releases.some(
                    (other) => other.verified === 1 && other.id !== r.id,
                  ) && (
                    <label>
                      Compare this release to
                      <select
                        disabled={busy}
                        value={changes?.id === r.id ? (changes.to ?? "") : ""}
                        onChange={(e) => {
                          const to = e.target.value;
                          setChanges(undefined);
                          if (to)
                            void run(async () =>
                              setChanges({
                                id: r.id,
                                to,
                                list: await api(
                                  base +
                                    "releases/" +
                                    r.id +
                                    "/compare?to=" +
                                    to,
                                ),
                              }),
                            );
                        }}
                      >
                        <option value="">Choose a release</option>
                        {state.releases
                          .filter(
                            (other) =>
                              other.verified === 1 && other.id !== r.id,
                          )
                          .map((other) => (
                            <option key={other.id} value={other.id}>
                              {other.id === state.active ? "Live · " : ""}
                              {new Date(other.created).toLocaleString()} ·{" "}
                              {other.id.slice(0, 8)}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  {changes?.id === r.id && (
                    <div>
                      <strong>
                        {changes.to
                          ? "Release changes to " + changes.to.slice(0, 8)
                          : "Page revisions only"}
                      </strong>
                      {changes.list.length ? (
                        changes.list.map((item, i) => (
                          <p key={i}>
                            {item.title} · {item.change}
                          </p>
                        ))
                      ) : (
                        <p>
                          {changes.to
                            ? "No differences in the recorded manifests."
                            : "Same page revisions."}
                        </p>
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

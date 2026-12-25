import type { Snapshot } from "../../packages/core/cloudflare";
import probeUrl from "./domainProbe?worker&url";
import { useState } from "react";
import { Globe } from "lucide-react";
import { api, Modal, useTask } from "./ui";
type Status = {
  provider?: boolean;
  plans?: { host: string; id: string; created: number }[];
  names: { host: string; role: string }[];
  active: string | null;
  expected: string;
  published: string | null;
  checks: string[];
};
function DomainCheck({ site, host }: { site: string; host: string }) {
  const [report, set] = useState<Snapshot<"inspect">>();
  const { busy, error, run } = useTask();
  const data = report?.state === "ready" ? report.data : null;
  return (
    <section>
      <button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            set(undefined);
            set(
              await api(
                "sites/" +
                  site +
                  "/domains/provider?host=" +
                  encodeURIComponent(host),
              ),
            );
          })
        }
      >
        Check DNS and certificates
      </button>
      {error}
      {report?.state === "disabled" && <p>Cloudflare monitoring is off.</p>}
      {report?.state === "error" && <p role="alert">{report.message}</p>}
      {data && (
        <div role="status">
          <p>
            Zone {data.zone} · {data.status} · Worker binding {data.binding}
          </p>
          <p>
            Relevant DNS records ·{" "}
            {data.records.map((x) => x.name + " " + x.type).join(", ") ||
              "None returned"}
          </p>
          {data.conflicts.map((x) => (
            <p key={x}>{x}</p>
          ))}
          {!data.certificates.length && (
            <p>
              No matching certificate pack returned. Check issuance in
              Cloudflare.
            </p>
          )}
          {data.certificates.map((x, i) => (
            <p key={i}>
              Certificate pack · {x.status} ·{" "}
              {x.expires.length
                ? x.expires
                    .map((d) => {
                      const days = Math.ceil(
                        (Date.parse(d) - Date.now()) / 86400000,
                      );
                      return (
                        (Date.parse(d) <= Date.now()
                          ? "Expired "
                          : days <= 14
                            ? "Expires soon · "
                            : "Expires ") + new Date(d).toLocaleDateString()
                      );
                    })
                    .join(", ")
                : "Expiry unavailable"}
            </p>
          ))}
          <small>
            Provider configuration only. Use Check HTTPS route to test the
            active release.
          </small>
        </div>
      )}
    </section>
  );
}
type Proof = { name: string; value: string; expires: number };
function DomainProof({
  site,
  host,
  proof,
}: {
  site: string;
  host: string;
  proof: Proof;
}) {
  const { run, busy, error } = useTask();
  const [state, show] = useState<"pending" | "verified" | "unavailable">();
  return (
    <details>
      <summary>Verify DNS ownership</summary>
      <p>
        Ask the DNS administrator to add this TXT record alongside existing
        records. Keep mail and other verification records in place.
      </p>
      <label>
        TXT record name
        <input
          readOnly
          value={proof.name}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <label>
        TXT record value
        <input
          readOnly
          value={proof.value}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <p>
        Valid until {new Date(proof.expires).toLocaleString()}. Check mapping
        again for a fresh value. Checking sends the record name to Cloudflare’s
        public DNS resolver.
      </p>
      <button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            show(undefined);
            const result = await api<{
              state: "pending" | "verified" | "unavailable";
            }>(
              "sites/" +
                site +
                "/domains/ownership?host=" +
                encodeURIComponent(host),
            );
            show(result.state);
          })
        }
      >
        Check TXT record
      </button>
      {error}
      {state && (
        <p role="status">
          {state === "verified"
            ? "DNS control confirmed for this website. No traffic or domain settings changed."
            : state === "pending"
              ? "TXT record not found yet. Check the name and value, allow time for propagation and retry."
              : "DNS could not be verified. Check delegation and retry. Your website is unchanged."}
        </p>
      )}
    </details>
  );
}
export function Domains({ site }: { site: string }) {
  const [host, setHost] = useState("");
  const [plan, preview] = useState<{
    host: string;
    entry: string;
    role: string;
    configured: boolean;
    proof: Proof | null;
  }>();
  const [results, setResults] = useState<Record<string, string>>({});
  const [data, D] = useState<Status>();
  const { busy, error, run } = useTask();
  function probe(host: string, active: string) {
    void run(async () => {
      const result = await new Promise<string>((resolve) => {
        const w = new Worker(
          probeUrl + "?source=" + encodeURIComponent("https://" + host),
        );
        function finish(value: string) {
          clearTimeout(timer);
          w.terminate();
          resolve(value);
        }
        const timer = setTimeout(() => finish("unavailable"), 13000);
        w.onerror = () => finish("unavailable");
        w.onmessage = (e: MessageEvent<string>) => finish(e.data);
        w.postMessage({ site, active });
      });
      const status =
        result === "matched"
          ? "HTTPS responded with the expected site and active release."
          : result === "different"
            ? "HTTPS responded with a different route. Refresh domains and check the release."
            : "Could not confirm the route. Check DNS, TLS, browser access and Worker routing.";
      setResults((prev) => ({
        ...prev,
        [host]: status + " " + new Date().toLocaleString(),
      }));
    });
  }
  const savePlan = (target: { host: string; id?: string }) =>
    run(async () => {
      const path = "sites/" + site + "/domains";
      if (target.id) {
        if (
          !confirm(
            "Remove this saved plan? DNS and live routes will stay unchanged.",
          )
        )
          return;
        await api(path + "/plans/remove", { id: target.id, confirm: true });
      } else
        await api(path + "/plans?host=" + encodeURIComponent(target.host), {
          confirm: true,
        });
      D(await api(path));
    });
  const load = () =>
    run(async () => {
      preview(undefined);
      setResults({});
      D(await api("sites/" + site + "/domains"));
    });
  return (
    <>
      <button data-tool="domains" disabled={busy} onClick={load}>
        <Globe />
        Domains
      </button>
      {!data && error}
      {data && (
        <Modal
          title="Domain manager"
          close={() => {
            D(undefined);
            setHost("");
            preview(undefined);
          }}
        >
          {error}
          <p>
            Website ID <code>{site}</code>
          </p>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              preview(undefined);
              void run(async () =>
                preview(
                  await api(
                    "sites/" +
                      site +
                      "/domains/plan?host=" +
                      encodeURIComponent(host),
                  ),
                ),
              );
            }}
          >
            <label>
              Custom hostname
              <input
                disabled={busy}
                required
                maxLength={253}
                value={host}
                onChange={(e) => {
                  setHost(e.target.value);
                  preview(undefined);
                }}
                placeholder="www.example.com"
              />
            </label>
            <button disabled={busy}>Check mapping</button>
            <small>
              Checks this Flow installation only. No DNS or domain settings will
              change.
            </small>
          </form>
          {!!data.plans?.length && (
            <section aria-label="Saved domain plans">
              <h3>Saved domain plans</h3>
              <p>
                Saving a plan keeps a checklist here. DNS and routing stay
                unchanged.
              </p>
              {data.plans.map((entry) => (
                <div className="listing" key={entry.id}>
                  <strong style={{ overflowWrap: "anywhere" }}>
                    {entry.host}
                  </strong>
                  <p>
                    {data.names.some((n) => n.host === entry.host)
                      ? "Mapped to this site"
                      : "Awaiting mapping"}
                  </p>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setHost(entry.host);
                      preview(undefined);
                    }}
                  >
                    Use hostname
                  </button>
                  <button
                    disabled={busy}
                    aria-label={"Remove plan for " + entry.host}
                    onClick={() => savePlan(entry)}
                  >
                    Remove plan
                  </button>
                </div>
              ))}
            </section>
          )}
          {plan && (
            <section className="guide-group" aria-label="Domain plan">
              <p role="status">
                {plan.host} · {plan.configured ? "Configured" : "Proposed"}{" "}
                {plan.role}
              </p>
              {!data.plans?.some((entry) => entry.host === plan.host) && (
                <button disabled={busy} onClick={() => savePlan(plan)}>
                  Save domain plan
                </button>
              )}
              {plan.proof && (
                <DomainProof
                  key={plan.host}
                  site={site}
                  host={plan.host}
                  proof={plan.proof}
                />
              )}
              {!plan.configured && (
                <>
                  <p>
                    Share this entry with your installation operator. Merge it
                    into FLOW_DOMAINS and preserve all other hostnames. The
                    first hostname for this website is primary.
                  </p>
                  <label>
                    Mapping entry
                    <input
                      readOnly
                      value={plan.entry}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </label>
                </>
              )}
              <ol>
                <li>
                  Verify domain ownership and check for existing DNS records
                  with the account owner.
                </li>
                <li>
                  Have the operator attach the hostname to this Worker and
                  confirm an active HTTPS certificate.
                </li>
                <li>
                  Refresh domains and review the published address. Check the
                  HTTPS route after a release is active.
                </li>
              </ol>
            </section>
          )}
          <details>
            <summary>Using an external registrar</summary>
            <ol>
              <li>
                Add the zone in the installation owner's Cloudflare account.
                Copy all DNS records, including mail and verification records,
                and compare them to your existing provider.
              </li>
              <li>
                Check DNSSEC and registrar requirements with the zone owner
                before changing nameservers. Use only the nameservers Cloudflare
                assigns to this zone.
              </li>
              <li>
                Wait for the zone to become active. Ask the operator to run{" "}
                <code>pnpm domains check HOST</code> before attaching a Worker.
                Resolve conflicts without deleting unrelated records.
              </li>
            </ol>
          </details>
          <p>Configured URL · {data.expected}</p>
          <p>Published URL · {data.published ?? "Unavailable"}</p>
          {data.names.map((d) => (
            <div className="listing" key={d.host}>
              <strong>{d.host}</strong> · {d.role}
              {data.provider && <DomainCheck site={site} host={d.host} />}
              {data.active && (
                <button
                  disabled={busy}
                  onClick={() => probe(d.host, data.active!)}
                >
                  Check HTTPS route
                </button>
              )}
              {results[d.host] && <p role="status">{results[d.host]}</p>}
            </div>
          ))}
          {data.checks.map((note) => (
            <p key={note}>{note}</p>
          ))}
          <p>
            DNS ownership and TLS certificate expiry require separate
            verification. Checking a route sends an HTTPS request from this
            browser to the selected host without cookies. The host receives your
            IP and Flow origin. This checks the active release mapping before
            redirects.
          </p>
          <button disabled={busy} onClick={load}>
            Refresh domains
          </button>
          <a
            href="https://github.com/ZMime/Flow-By-ZMime/blob/main/DEPLOYMENT.md#manual-website-domains-for-operators"
            target="_blank"
            rel="noreferrer"
          >
            Domain setup guide
          </a>
        </Modal>
      )}
    </>
  );
}

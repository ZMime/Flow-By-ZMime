import probeUrl from "./domainProbe?worker&url";
import { useState } from "react";
import { Globe } from "lucide-react";
import { api, Modal, useTask } from "./ui";
type Status = {
  names: { host: string; role: string }[];
  active: string | null;
  expected: string;
  published: string | null;
  checks: string[];
};
export function Domains({ site }: { site: string }) {
  const [host, setHost] = useState("");
  const [plan, preview] = useState<{
    host: string;
    entry: string;
    role: string;
    configured: boolean;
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
          {plan && (
            <section className="guide-group" aria-label="Domain plan">
              <p role="status">
                {plan.host} · {plan.configured ? "Configured" : "Proposed"}{" "}
                {plan.role}
              </p>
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
          <p>Configured URL · {data.expected}</p>
          <p>Published URL · {data.published ?? "Unavailable"}</p>
          {data.names.map((d) => (
            <div className="listing" key={d.host}>
              <strong>{d.host}</strong> · {d.role}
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

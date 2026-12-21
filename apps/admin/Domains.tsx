import { useState } from "react";
import { Globe } from "lucide-react";
import { api, Modal, useTask } from "./ui";
type Status = {
  names: { host: string; role: string }[];
  expected: string;
  published: string | null;
  checks: string[];
};
export function Domains({ site }: { site: string }) {
  const [data, D] = useState<Status>();
  const { busy, error, run } = useTask();
  const load = () =>
    run(async () => D(await api("sites/" + site + "/domains")));
  return (
    <>
      <button disabled={busy} onClick={load}>
        <Globe />
        Domains
      </button>
      {!data && error}
      {data && (
        <Modal title="Domain manager" close={() => D(undefined)}>
          {error}
          <p>
            Website ID <code>{site}</code>
          </p>
          <p>Configured URL · {data.expected}</p>
          <p>Published URL · {data.published ?? "Unavailable"}</p>
          {data.names.map((d) => (
            <div className="listing" key={d.host}>
              <strong>{d.host}</strong> · {d.role}
            </div>
          ))}
          {data.checks.map((note) => (
            <p key={note}>{note}</p>
          ))}
          <p>
            DNS ownership and TLS certificates are unverified here. Check both
            in Cloudflare before routing traffic.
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

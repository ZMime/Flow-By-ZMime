import { useState } from "react";
import { ChartNoAxesColumn } from "lucide-react";
import {
  capacityRows,
  snapshotBytes,
  type Capacity,
} from "../../packages/core/capacity";
import { api, Modal, useTask } from "./ui";
export function SiteCapacity({ site }: { site: string }) {
  const [open, show] = useState(false),
    [data, set] = useState<Capacity>();
  const { busy, error, run } = useTask();
  const refresh = () =>
    run(async () => {
      set(undefined);
      set(await api<Capacity>("sites/" + site + "/capacity"));
    });
  const rows = data ? capacityRows(data) : [];
  return (
    <>
      <button
        data-tool="usage"
        onClick={() => {
          show(true);
          void refresh();
        }}
      >
        <ChartNoAxesColumn />
        Site usage
      </button>
      {open && (
        <Modal title="Website usage" close={() => show(false)}>
          <button disabled={busy} onClick={refresh}>
            Refresh usage
          </button>
          {busy && <p role="status">Counting website records…</p>}
          {error}
          {data && (
            <>
              <h3>Recorded storage</h3>
              <dl>
                {(
                  [
                    ["Original images", data.imagesBytes],
                    ["Files", data.fileBytes],
                    ["Saved releases", data.releases],
                    ["Content backups", data.backups],
                  ] as const
                ).map(([label, value]) => (
                  <div className="spread" key={label}>
                    <dt>{label}</dt>
                    <dd>{value.toLocaleString()} bytes</dd>
                  </div>
                ))}
              </dl>
              <p>
                These recorded sizes exclude database overhead and provider
                charges.
              </p>
              <p>
                {data.posts} active posts · {data.archived} archived drafts ·{" "}
                {data.versions} saved revisions · {data.submissions} stored
                submissions
              </p>
              <h3>Portable backup limits</h3>
              <p>
                Check these limits before cloning or creating a backup. The
                complete encoded copy must also fit within{" "}
                {snapshotBytes.toLocaleString()} bytes.
              </p>
              {rows.some((row) => row.level === "over") && (
                <p role="alert">
                  This website exceeds a backup limit. Ask the operator for a
                  separate database and object backup before making changes.
                </p>
              )}
              {rows.map((row) => (
                <div className="usage-meter" key={row.key}>
                  <label>
                    {row.label}
                    <progress
                      max={row.limit}
                      value={Math.min(row.used, row.limit)}
                    />
                  </label>
                  <span>
                    {row.used.toLocaleString()} of {row.limit.toLocaleString()}{" "}
                    {
                      {
                        over: "· Over limit",
                        full: "· At limit",
                        near: "· Near limit",
                        ok: "",
                      }[row.level]
                    }
                  </span>
                </div>
              ))}
            </>
          )}
        </Modal>
      )}
    </>
  );
}

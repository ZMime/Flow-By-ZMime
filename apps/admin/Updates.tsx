import { useEffect, useState } from "react";
import { UpdateLog } from "./Operations";
import { PackageCheck } from "lucide-react";
import { api, Modal, useTask, Submit } from "./ui";
type Status = {
  configured: boolean;
  version: string;
  channel: string;
  mode: string;
  checked?: number;
  failedAt?: number;
  source?: string;
  invalid?: boolean;
  release?: {
    version: string;
    security: boolean;
    expires: number;
    sha256: string;
  };
};
async function encoded(f: FormDataEntryValue | null, max: number) {
  if (!(f instanceof File) || !f.size || f.size > max)
    throw Error("Choose the original manifest and detached signature.");
  return btoa(String.fromCharCode(...new Uint8Array(await f.arrayBuffer())));
}
export function Updates() {
  const [data, D] = useState<Status>(),
    [open, O] = useState(false);
  const { run, busy, error } = useTask();
  const refresh = async () => D(await api("updates/status"));
  useEffect(() => {
    void run(refresh);
  }, []);
  const release = data?.release;
  return (
    <>
      <button
        data-tool="updates"
        onClick={() => {
          O(true);
          void run(refresh);
        }}
      >
        <PackageCheck />
        {release ? "Update " + release.version : "Updates"}
      </button>
      {open && (
        <Modal title="Flow Update Manager" close={() => O(false)}>
          {error}
          {data && (
            <>
              <p>
                Installed {data.version} · {data.channel} channel
              </p>
              {!data.configured ? (
                <p>
                  No trusted release key is configured. Pin the public key in
                  Worker settings before checking notices.
                </p>
              ) : (
                <>
                  {data.failedAt && data.failedAt > (data.checked ?? 0) && (
                    <p role="alert">
                      The update check failed on{" "}
                      {new Date(data.failedAt).toLocaleString()}. Check
                      connectivity, the release key and channel, then retry.
                      Your installation is unchanged. Any notice below is from
                      an earlier check.
                    </p>
                  )}
                  {data.invalid && (
                    <p role="alert">
                      The saved notice expired or could not be verified.
                    </p>
                  )}
                  {release ? (
                    <section className="listing">
                      <h3>
                        {release.security
                          ? "Security update"
                          : "Verified release"}{" "}
                        · {release.version}
                      </h3>
                      <p>
                        Signed manifest verified. Valid until{" "}
                        {new Date(release.expires).toLocaleDateString()}.
                      </p>
                      <details>
                        <summary>Expected patch SHA-256</summary>
                        <code style={{ overflowWrap: "anywhere" }}>
                          {release.sha256}
                        </code>
                      </details>
                    </section>
                  ) : data.checked &&
                    !(data.failedAt && data.failedAt > data.checked) ? (
                    <p>No direct signed release found.</p>
                  ) : null}
                  {data.checked && (
                    <p>
                      Last checked {new Date(data.checked).toLocaleString()} ·{" "}
                      {data.source === "local" ? "Uploaded files" : "GitHub"}
                    </p>
                  )}
                  {data.mode === "offline" ? (
                    <p>Network checks are off.</p>
                  ) : (
                    <>
                      {data.mode === "daily" && (
                        <small>Scheduled checks run at 04:00 UTC.</small>
                      )}
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await api("updates/check", {});
                            await refresh();
                          })
                        }
                      >
                        Check GitHub Releases
                      </button>
                    </>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const files = new FormData(e.currentTarget);
                      void run(async () => {
                        await api("updates/inspect", {
                          data: await encoded(files.get("data"), 4096),
                          signature: await encoded(files.get("signature"), 64),
                        });
                        await refresh();
                      });
                    }}
                  >
                    <label>
                      Manifest · flow.json
                      <input required type="file" name="data" />
                    </label>
                    <label>
                      Signature · flow.sig
                      <input required type="file" name="signature" />
                    </label>
                    <Submit busy={busy}>Verify release notice</Submit>
                  </form>
                </>
              )}
              <UpdateLog
                key={String(data.checked) + "-" + String(data.failedAt)}
              />
              <p>
                Notices never install code. The separate Git installer checks
                the patch, local source and compatibility before upgrading.
              </p>
              <a
                href="https://github.com/ZMime/Flow-By-ZMime/blob/main/UPDATE_POLICY.md"
                target="_blank"
                rel="noreferrer"
              >
                Update and recovery guide
              </a>
            </>
          )}
        </Modal>
      )}
    </>
  );
}

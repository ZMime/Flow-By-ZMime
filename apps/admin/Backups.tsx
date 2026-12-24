import { useState } from "react";
import { HardDriveDownload } from "lucide-react";
import { Modal, api, useTask, Submit } from "./ui";
type Policy = {
  version: number;
  enabled: number;
  keep: number;
  due?: number;
  last_failure?: number;
  last_success?: number;
};
type Preview = {
  pages: { slug: string; title: string; archived: number; kind: string }[];
  items: number;
  resources: number;
  components: number;
};
type Summary = {
  kind: string;
  id: string;
  created: number;
  bytes: number;
  pages: number;
  images: number;
  collections: number;
};
export function Backups({
  site,
  reload,
}: {
  site: string;
  reload: () => Promise<void>;
}) {
  const [rows, L] = useState<Summary[]>(),
    [policy, P] = useState<Policy>(),
    [slugs, choose] = useState<string[]>([]),
    [selected, S] = useState<Omit<Summary, "pages"> & Preview>();
  const { run, busy, error } = useTask();
  const path = "sites/" + site + "/backups";
  const schedule = "sites/" + site + "/backup-schedule";
  const refresh = async () => {
    const [list, current] = await Promise.all([
      api<Summary[]>(path),
      api<Policy>(schedule),
    ]);
    P(current);
    L(list);
  };
  return (
    <>
      <button data-tool="backups" onClick={() => run(refresh)}>
        <HardDriveDownload />
        Backups
      </button>
      {rows ? (
        <Modal
          title="Content backups"
          close={() => {
            L(undefined);
            S(undefined);
          }}
        >
          {selected ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = new FormData(e.currentTarget).get("name");
                void run(async () => {
                  await api(path + "/" + selected.id + "/restore", {
                    name,
                    slugs,
                  });
                  await reload();
                  S(undefined);
                  L(undefined);
                });
              }}
            >
              <p>
                Restore {slugs.length} of {selected.pages.length} pages and
                posts, {selected.images} images and {selected.collections}{" "}
                collections to a new private site in this workspace. Existing
                websites stay unchanged.
              </p>
              <p>
                All {selected.items} collection records, {selected.resources}{" "}
                files and {selected.components} components are included. Check
                links to excluded pages before publishing.
              </p>
              <fieldset>
                <legend>Verified pages and posts</legend>
                {selected.pages.map((page) => (
                  <label key={page.slug}>
                    <input
                      type="checkbox"
                      checked={slugs.includes(page.slug)}
                      disabled={!page.slug || busy}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...slugs, page.slug]
                            : slugs.filter((s) => s !== page.slug),
                        )
                      }
                    />
                    {page.title} · /{page.slug}{" "}
                    {page.archived ? "(archived)" : ""}
                  </label>
                ))}
              </fieldset>
              <button
                type="button"
                disabled={busy}
                onClick={() => S(undefined)}
              >
                Back to backups
              </button>
              <label>
                New website name
                <input name="name" required maxLength={80} />
              </label>
              <Submit busy={busy}>Restore as new website</Submit>
            </form>
          ) : (
            <>
              <p>
                Save current drafts, images and collection data. This excludes
                members, revisions and releases. Download a copy for separate
                storage.
              </p>
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(async () => {
                    await api(path, {});
                    await refresh();
                  })
                }
              >
                Create backup
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api(path, { kind: "pre-update" });
                    await refresh();
                  })
                }
              >
                Save pre-update copy
              </button>
              <button disabled={busy} onClick={() => run(refresh)}>
                Refresh backups
              </button>
              <details>
                <summary>Export website ZIP</summary>
                <p>
                  Download drafts, media, collections, design history, page
                  revisions, release files, backups and available analytics.
                  Store the ZIP privately. It can contain password-protected
                  page content.
                </p>
                <p>
                  Import website restores current content as a private copy. The
                  ZIP keeps historical records separately. It excludes
                  credentials and access grants.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const includeSubmissions = new FormData(
                      e.currentTarget,
                    ).has("submissions");
                    void run(async () => {
                      const response = await fetch(
                        "/api/v1/sites/" + site + "/export",
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            confirm: true,
                            includeSubmissions,
                          }),
                        },
                      );
                      if (!response.ok)
                        throw Error(
                          (
                            (await response.json().catch(() => null)) as {
                              error?: string;
                            } | null
                          )?.error ||
                            "Download failed. Your website is unchanged. Try again.",
                        );
                      const { sha256 } =
                        await import("../../packages/core/websiteArchive");
                      const bytes = await response.arrayBuffer();
                      if (
                        (await sha256(new Uint8Array(bytes))) !==
                        response.headers.get("X-Flow-SHA256")
                      )
                        throw Error("The download was incomplete. Try again.");
                      const link = document.createElement("a");
                      link.href = URL.createObjectURL(
                        new Blob([bytes], { type: "application/zip" }),
                      );
                      link.download = "flow-website-" + site + ".zip";
                      link.click();
                      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
                    });
                  }}
                >
                  <label>
                    <input name="submissions" type="checkbox" disabled={busy} />
                    Include private form responses
                  </label>
                  <Submit busy={busy}>Download website ZIP</Submit>
                </form>
              </details>
              {policy && (
                <details>
                  <summary>
                    Daily backups · {policy.enabled ? "On" : "Off"}
                  </summary>
                  <form
                    key={policy.version}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const enabled = f.has("enabled"),
                        keep = Number(f.get("keep"));
                      if (
                        enabled &&
                        !confirm(
                          "Store daily copies in R2 and retire older daily backups beyond the newest " +
                            keep +
                            " after each successful run?",
                        )
                      )
                        return;
                      void run(async () => {
                        await api(schedule, {
                          enabled,
                          keep,
                          version: policy.version,
                        });
                        await refresh();
                      });
                    }}
                  >
                    <label>
                      <input
                        type="checkbox"
                        name="enabled"
                        defaultChecked={!!policy.enabled}
                      />
                      Enable daily backups
                    </label>
                    <label>
                      Daily copies to keep
                      <input
                        name="keep"
                        type="number"
                        min={1}
                        max={30}
                        required
                        defaultValue={policy.keep}
                      />
                    </label>
                    <p>
                      Runs on the scheduled worker and uses storage. Manual and
                      pre-update copies stay available. Turning off the schedule
                      keeps existing copies.
                    </p>
                    {policy.last_success && (
                      <p>
                        Last verified ·{" "}
                        {new Date(policy.last_success).toLocaleString()}
                      </p>
                    )}
                    {!!policy.enabled && policy.due && (
                      <p>
                        Next eligible run ·{" "}
                        {new Date(policy.due).toLocaleString()}
                      </p>
                    )}
                    {policy.last_failure && (
                      <p role="alert">
                        Backup failed at{" "}
                        {new Date(policy.last_failure).toLocaleString()}. Check
                        storage and backup limits.
                      </p>
                    )}
                    <Submit busy={busy}>Save backup schedule</Submit>
                  </form>
                </details>
              )}
              {rows.map((row) => (
                <div className="listing" key={row.id}>
                  {row.kind} · {new Date(row.created).toLocaleString()} ·{" "}
                  {Math.ceil(row.bytes / 1024)} KB
                  <a href={"/api/v1/" + path + "/" + row.id} download>
                    Download
                  </a>
                  <a
                    href={"/api/v1/" + path + "/" + row.id + "?format=media"}
                    download
                  >
                    Media ZIP
                  </a>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const preview = await api<Preview>(
                          path + "/" + row.id + "/preview",
                        );
                        choose(preview.pages.map((p) => p.slug));
                        S({ ...row, ...preview });
                      })
                    }
                  >
                    Review and restore
                  </button>
                </div>
              ))}
            </>
          )}
          {error}
        </Modal>
      ) : (
        error
      )}
    </>
  );
}

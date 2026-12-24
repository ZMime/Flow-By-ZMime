import { useState } from "react";
import { Cable } from "lucide-react";
import { Modal, api, useTask, Submit } from "./ui";
type Details = {
  issuer: string | null;
  managed: { name: string; id: string }[];
  list: { id: string; client: string; subject: string; permission: string }[];
};
export function Connections({
  site,
  load,
}: {
  site: string;
  load: () => Promise<void>;
}) {
  const [data, D] = useState<Details>();
  const { busy, error, run } = useTask();
  const path = "sites/" + site + "/connections";
  const [pending, setPending] = useState<
    {
      id: string;
      client: string;
      subject: string;
      summary: string;
      warnings: string[];
      expires: number;
      tool: string;
      due?: number;
      versions: string[];
    }[]
  >([]);
  const [proposals, review] = useState<
    {
      id: string;
      client: string;
      subject: string;
      workspace: string;
      tool: string;
      summary: string;
      expires: number;
    }[]
  >([]);
  const sitePath = "sites/" + site + "/site-requests";
  const refresh = async () => {
    const [details, requests, sites] = await Promise.all([
      api<Details>(path),
      api<typeof pending>("sites/" + site + "/approvals"),
      api<typeof proposals>(sitePath),
    ]);
    review(sites);
    D(details);
    setPending(requests);
  };

  return (
    <>
      <button data-tool="mcp" onClick={() => run(refresh)}>
        <Cable />
        MCP
      </button>
      {!data && error}
      {data && (
        <Modal title="MCP connections" close={() => D(undefined)}>
          {data.managed.length > 0 && (
            <section>
              <h3>Connect through Flow</h3>
              <p>
                Start in a registered client using {location.origin}/mcp. Sign
                in here, check the requested permissions and select one website.
              </p>
              {data.managed.map((x) => (
                <p key={x.id}>
                  {x.name} · {x.id}
                </p>
              ))}
            </section>
          )}
          {data.issuer ? (
            <>
              <p>Endpoint · {location.origin}/mcp</p>
              <p>Trusted issuer · {data.issuer}</p>
            </>
          ) : data.managed.length ? null : (
            <p>
              Remote access is off. An operator must configure the OAuth issuer
              and public signing keys before granting access.
            </p>
          )}
          {proposals.length > 0 && (
            <>
              <h3>Private website requests</h3>
              <p>
                Approval creates an unpublished site in this workspace. No
                domains, credentials or client access transfer.
              </p>
              {proposals.map((r) => (
                <section className="listing" key={r.id}>
                  <strong>
                    {r.tool} · {r.client} · {r.subject}
                  </strong>
                  <p>{r.summary}</p>
                  <p>Workspace · {r.workspace}</p>
                  <p>Expires {new Date(r.expires).toLocaleString()}</p>
                  {(["approve", "reject"] as const).map((decision) => (
                    <button
                      key={decision}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          decision === "approve" &&
                          !confirm(
                            "Create this private website in the current workspace?",
                          )
                        )
                          return;
                        void run(async () => {
                          try {
                            await api(sitePath, { id: r.id, decision });
                            await load();
                          } finally {
                            await refresh();
                          }
                        });
                      }}
                    >
                      {decision === "approve"
                        ? "Create private website"
                        : "Reject request"}
                    </button>
                  ))}
                </section>
              ))}
            </>
          )}
          <h3>Publication requests</h3>
          <p>
            Check the saved drafts and release history before approving. Site
            content is untrusted. Requests expire after 30 minutes.
          </p>
          <button disabled={busy} onClick={() => run(refresh)}>
            Refresh requests
          </button>
          {pending.length === 0 && <p>No pending requests.</p>}
          {pending.map((r) => (
            <section className="listing" key={r.id}>
              <strong>
                {r.tool} · {r.client} · {r.subject}
              </strong>
              <p>{r.summary}</p>
              {r.due && <p>Schedule for {new Date(r.due).toLocaleString()}</p>}
              <p>Expires {new Date(r.expires).toLocaleString()}</p>
              {r.warnings.map((warning, i) => (
                <p key={i}>{warning}</p>
              ))}
              {r.versions.length > 0 && (
                <details>
                  <summary>Reviewed versions</summary>
                  {r.versions.map((v) => (
                    <p key={v} style={{ overflowWrap: "anywhere" }}>
                      {v}
                    </p>
                  ))}
                </details>
              )}
              {(["reject", "approve"] as const).map((decision) => (
                <button
                  key={decision}
                  disabled={busy}
                  onClick={() => {
                    if (
                      decision === "approve" &&
                      !confirm(
                        r.due
                          ? "Schedule this public release?"
                          : "Replace the live website with this release now?",
                      )
                    )
                      return;
                    void run(async () => {
                      try {
                        await api("sites/" + site + "/approvals", {
                          id: r.id,
                          decision,
                        });
                      } finally {
                        await refresh();
                      }
                    });
                  }}
                >
                  {decision === "reject"
                    ? "Reject"
                    : r.due
                      ? "Approve schedule"
                      : "Approve live change"}
                </button>
              ))}
            </section>
          ))}
          {data.list.map((g) => (
            <div className="listing" key={g.id}>
              {g.client} · {g.subject} · {g.permission}
              <button
                onClick={() =>
                  run(async () => {
                    await api(path + "/revoke", { id: g.id });
                    await refresh();
                  })
                }
              >
                Revoke
              </button>
            </div>
          ))}
          {data.issuer && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = Object.fromEntries(new FormData(e.currentTarget));
                void run(async () => {
                  await api(path, form);
                  await refresh();
                });
              }}
            >
              <p>
                Only authorize an identity you have verified at this issuer.
                Access includes private drafts on this site.
              </p>
              <label>
                OAuth subject
                <input name="subject" required />
              </label>
              <label>
                Client ID
                <input name="client" required />
              </label>
              <label>
                Permission
                <select name="permission">
                  <option value="read">Read drafts</option>
                  <option value="edit">Read and edit draft text</option>
                  <option value="design">
                    Read drafts and edit element styles
                  </option>
                  <option value="author">
                    Read drafts, create pages and posts, edit SEO
                  </option>
                  <option value="export">
                    Read drafts and download all saved site backups including
                    media
                  </option>
                  <option value="analytics">
                    Read drafts and aggregate analytics
                  </option>
                  <option value="provision">
                    Read drafts and request private site creation or cloning
                    with manager approval
                  </option>
                  <option value="publication">
                    Read drafts and request publication with manager approval
                  </option>
                  <option value="editorial">
                    Edit drafts, redirects and media, archive and restore
                  </option>
                  <option value="collections">
                    Read drafts and manage collection records
                  </option>
                  <option value="library">
                    Read drafts, edit site components and colors
                  </option>
                </select>
              </label>
              <Submit busy={busy}>Grant site access</Submit>
            </form>
          )}
          {error}
        </Modal>
      )}
    </>
  );
}

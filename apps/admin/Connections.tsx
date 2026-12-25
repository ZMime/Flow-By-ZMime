import {
  checkMcp,
  clientSetup,
  clientTypes,
  type ClientType,
} from "../../packages/core/mcpSetup";
import { useState } from "react";
import { Cable } from "lucide-react";
import { Modal, api, useTask, Submit } from "./ui";
type Details = {
  issuer: string | null;
  managed: { name: string; id: string }[];
  list: {
    consentScope?: string | null;
    consentExpires?: number | null;
    id: string;
    client: string;
    subject: string;
    permission: string;
  }[];
};
function ClientGuide({ data }: { data: Details }) {
  const [client, select] = useState<ClientType>("Streamable HTTP"),
    [notice, show] = useState("");
  const { busy, error, run } = useTask();
  const setup = clientSetup(location.origin, client);
  return (
    <details className="listing">
      <summary>Client setup and diagnostics</summary>
      <div className="stack">
        <label>
          Client type
          <select
            value={client}
            onChange={(e) => {
              select(e.target.value as ClientType);
              show("");
            }}
          >
            {clientTypes.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Connection settings
          <textarea
            rows={client === "Codex" ? 4 : 2}
            value={setup}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              show("");
              await navigator.clipboard.writeText(setup);
              show("Connection settings copied.");
            })
          }
        >
          Copy settings
        </button>
        {client === "Codex" ? (
          <p>
            Add this section to your Codex config.toml. Supply a short-lived
            access token through FLOW_MCP_TOKEN in the client environment.
            Restart with a fresh token when it expires.
          </p>
        ) : client === "Claude Code" ? (
          <p>
            Run this command in your project, then use /mcp to authenticate with
            a compatible OAuth provider. This command only adds the server.
            Client sign-in has not been verified.
          </p>
        ) : (
          <p>
            Enter this URL in a client that supports Streamable HTTP. Hosted
            clients need a reachable HTTPS address and compatible OAuth
            registration.
          </p>
        )}
        <p>
          Start with read access. A grant can expose private drafts. Never share
          the setup key, recovery code or Cloudflare credentials.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              show("");
              show(
                await checkMcp(
                  location.origin,
                  data.issuer,
                  !!data.managed.length,
                ),
              );
            })
          }
        >
          Check MCP discovery
        </button>
        <small>
          Checks this installation without cookies or access tokens. No tools
          are called.
        </small>
        {notice && <p role="status">{notice}</p>}
        {error}
      </div>
    </details>
  );
}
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
          {(data.issuer || data.managed.length > 0) && (
            <ClientGuide data={data} />
          )}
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
              {g.consentScope && g.consentExpires && (
                <p>
                  Approved scope · {g.consentScope} · Session expires{" "}
                  {new Date(g.consentExpires).toLocaleString()}
                </p>
              )}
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

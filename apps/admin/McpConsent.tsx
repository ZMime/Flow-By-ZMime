import { useEffect, useState } from "react";
import { Logo, api, useTask } from "./ui";
const actions = {
  read: "Read private drafts, metadata, design and history",
  edit: "Edit draft text",
  design: "Change design styles",
  author: "Create drafts and edit SEO",
  analytics: "Read aggregate reports",
  provision:
    "Request creation or cloning of private websites with workspace manager approval",
  publication: "Request publication with separate manager approval",
  editorial: "Edit content, media and redirects, archive and restore drafts",
  collections: "Manage collection records",
  library: "Edit components and colors",
  export: "Download all saved backups, including drafts and media",
};
type Review = {
  client: { id: string; name: string; redirect: string };
  permission: keyof typeof actions;
  sites: { name: string; id: string }[];
};
export function McpConsent({ email }: { email: string }) {
  const [data, set] = useState<Review>(),
    [site, select] = useState("");
  const { busy, error, run } = useTask();
  const [request] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("mcp") || "",
  );
  useEffect(() => {
    void run(async () =>
      set(await api("oauth/consent", { request, decision: "review" })),
    );
  }, [request]);
  function decide(decision: "allow" | "deny") {
    void run(async () => {
      const { url } = await api<{ url: string }>("oauth/consent", {
        request,
        decision,
        ...(decision === "allow" ? { site } : {}),
      });
      location.replace(url);
    });
  }
  return (
    <main className="access">
      <div className="left">
        <Logo />
        <section className="stage">
          <h1>Connect an MCP client</h1>
          <p>Signed in as {email}</p>
          {data && (
            <>
              <h2>{data.client.name}</h2>
              <p style={{ overflowWrap: "anywhere" }}>
                Client ID · {data.client.id}
                <br />
                Return address · {data.client.redirect}
              </p>
              <ul>
                <li>{actions.read}</li>
                {data.permission !== "read" && (
                  <li>{actions[data.permission]}</li>
                )}
              </ul>
              <p>
                Approve only a connection you started. Access lasts up to 30
                days. Revoke it in the website’s MCP panel.
              </p>
              {data.sites.length ? (
                <label>
                  Website
                  <select value={site} onChange={(e) => select(e.target.value)}>
                    <option value="">Choose one website</option>
                    {data.sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.id}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>No active websites you manage are available.</p>
              )}
              <div className="actions">
                <button disabled={busy} onClick={() => decide("deny")}>
                  Deny
                </button>
                <button
                  className="primary"
                  disabled={busy || !site}
                  onClick={() => decide("allow")}
                >
                  Allow access
                </button>
              </div>
            </>
          )}
          {error}
          <a href="/">Return to dashboard</a>
        </section>
      </div>
    </main>
  );
}

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { api, Modal, Submit, useTask } from "./ui";
type Key = { id: string; label: string; scope: string; expires: number };
export function Keys({ site }: { site: string }) {
  const path = "sites/" + site + "/keys";
  const [keys, K] = useState<Key[]>(),
    [secret, S] = useState("");
  const { busy, run, error } = useTask();
  const refresh = async () => K(await api(path));
  return (
    <>
      <button data-tool="keys" onClick={() => run(refresh)}>
        <KeyRound />
        API keys
      </button>
      {!keys && error}
      {keys && (
        <Modal
          title="Server integrations"
          close={() => {
            if (!busy) {
              K(undefined);
              S("");
            }
          }}
        >
          <p>
            Site ID <code>{site}</code>
          </p>
          <a
            target="_blank"
            rel="noreferrer"
            href="/api/v1/integrations/openapi.json"
          >
            OpenAPI specification
          </a>
          {error}
          {secret ? (
            <section className="listing">
              <p>
                Copy this key to your server now. It cannot be shown again. Keep
                it out of browser code.
              </p>
              <label>
                New API key
                <input
                  readOnly
                  value={secret}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button onClick={() => S("")}>Hide key</button>
            </section>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                if (
                  f.get("scope") === "editor" &&
                  !confirm(
                    "Allow this integration to read, create and edit active drafts on this site? It cannot publish or archive.",
                  )
                )
                  return;
                void run(async () => {
                  const data = await api<{ secret: string }>(path, {
                    label: f.get("label"),
                    scope: f.get("scope"),
                    days: Number(f.get("days")),
                  });
                  S(data.secret);
                  await refresh();
                });
              }}
            >
              <label>
                Integration name
                <input required maxLength={80} name="label" />
              </label>
              <label>
                Access scope
                <select name="scope">
                  <option value="usage">
                    File totals and last backup date
                  </option>
                  <option value="analytics">Aggregate analytics only</option>
                  <option value="drafts">Read private pages and posts</option>
                  <option value="editor">
                    Read, create and edit private drafts
                  </option>
                </select>
              </label>
              <label>
                Expires after
                <select name="days">
                  <option value="1">1 day</option>
                  <option value="7">7 days</option>
                  <option value="30">30 days</option>
                </select>
              </label>
              <Submit busy={busy}>Create API key</Submit>
            </form>
          )}
          {keys.map((k) => (
            <div key={k.id} className="listing">
              {k.label} · {k.scope} · expires{" "}
              {new Date(k.expires).toLocaleString()}
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm("Revoke access for " + k.label + "?"))
                    void run(async () => {
                      await api(path + "/" + k.id + "/revoke", {});
                      S("");
                      await refresh();
                    });
                }}
              >
                Revoke key
              </button>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}

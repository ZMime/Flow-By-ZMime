import { useState } from "react";
import { Cable } from "lucide-react";
import { Modal, api, useTask, Submit } from "./ui";
type Details = {
  issuer: string | null;
  list: { id: string; client: string; subject: string; permission: string }[];
};
export function Connections({ site }: { site: string }) {
  const [data, D] = useState<Details>();
  const { busy, error, run } = useTask();
  const path = "sites/" + site + "/connections";
  const refresh = async () => D(await api(path));
  return (
    <>
      <button onClick={() => run(refresh)}>
        <Cable />
        MCP
      </button>
      {!data && error}
      {data && (
        <Modal title="MCP connections" close={() => D(undefined)}>
          {data.issuer ? (
            <>
              <p>Endpoint · {location.origin}/mcp</p>
              <p>Trusted issuer · {data.issuer}</p>
            </>
          ) : (
            <p>
              Remote access is off. An operator must configure the OAuth issuer
              and public signing keys before granting access.
            </p>
          )}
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
                  <option value="analytics">
                    Read drafts and aggregate analytics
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

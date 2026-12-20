import { useState } from "react";
import { Inbox as Icon } from "lucide-react";
import { api, Modal, useTask } from "./ui";
type Results = {
  more: boolean;
  items: {
    id: string;
    submitted: number;
    title: string;
    slug: string;
    fields: [string, string][];
    consent: string;
  }[];
};
export function Inbox({ site }: { site: string }) {
  const [page, setPage] = useState<Results>(),
    [before, setBefore] = useState(""),
    [remove, setRemove] = useState("");
  const { busy, error, run } = useTask();
  const path = "sites/" + site + "/submissions";
  const show = async (cursor = "") => {
    const result = await api<Results>(
      path + "?" + (cursor ? "before=" + cursor : ""),
    );
    setPage(result);
    setBefore(cursor);
    setRemove("");
  };
  return (
    <>
      <button disabled={busy} onClick={() => run(() => show())}>
        <Icon />
        Submissions
      </button>
      {page ? (
        <Modal title="Form submissions" close={() => setPage(undefined)}>
          <div className="row">
            <button disabled={busy} onClick={() => run(() => show())}>
              Latest
            </button>
            {!!page.items.length && (
              <a
                download
                href={
                  "/api/v1/" +
                  path +
                  "?format=csv" +
                  (before ? "&before=" + before : "")
                }
              >
                Download this page as CSV
              </a>
            )}
          </div>
          <p>
            Submissions stay here until deleted. Content backups exclude
            messages.
          </p>
          {error}
          {!page.items.length && <p>No messages on this page.</p>}
          {page.items.map((row) => (
            <details className="listing submission" key={row.id}>
              <summary>
                {row.title} · {new Date(row.submitted).toLocaleString()}
              </summary>
              <small>Page /{row.slug}</small>
              <dl>
                {row.fields.map(([label, value], i) => (
                  <div key={i}>
                    <dt>
                      <strong>{label}</strong>
                    </dt>
                    <dd
                      style={{
                        whiteSpace: "pre-wrap",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {value || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
              <p>Consent accepted · {row.consent}</p>
              {remove === row.id ? (
                <div className="row">
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await api(path + "/" + row.id + "/delete", {});
                        await show(before);
                      })
                    }
                  >
                    Permanently delete
                  </button>
                  <button onClick={() => setRemove("")}>Cancel</button>
                </div>
              ) : (
                <button onClick={() => setRemove(row.id)}>
                  Delete message
                </button>
              )}
            </details>
          ))}
          {page.more && (
            <button
              disabled={busy}
              onClick={() => run(() => show(page.items.at(-1)!.id))}
            >
              Older messages
            </button>
          )}
        </Modal>
      ) : (
        error
      )}
    </>
  );
}

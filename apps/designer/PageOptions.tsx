import { useState } from "react";
import type { Draft } from "../../packages/engine";
export function PageOptions({
  page,
  original,
  edit,
}: {
  page: Draft;
  original: string;
  edit: (fn: (d: Draft) => void) => void;
}) {
  const article = page.document.article ?? {},
    redirects = page.document.redirects ?? [];
  const [from, setPath] = useState(""),
    [status, setStatus] = useState<301 | 302>(301);
  const valid =
    /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(from) &&
    from !== page.slug &&
    !redirects.some((r) => r.from === from);
  function add(source: string, code: 301 | 302) {
    edit((d) => {
      d.document.redirects = [...redirects, { from: source, status: code }];
    });
    setPath("");
  }
  return (
    <>
      {page.kind === "post" && (
        <details open>
          <summary>Post details</summary>
          {(["author", "category", "excerpt"] as const).map((key) => (
            <label key={key}>
              {key}
              <input
                value={article[key] ?? ""}
                maxLength={key === "excerpt" ? 500 : 80}
                onChange={(e) =>
                  edit((d) => {
                    d.document.article = { ...article, [key]: e.target.value };
                  })
                }
              />
            </label>
          ))}
          <label>
            Tags separated by commas
            <input
              key={JSON.stringify(article.tags)}
              defaultValue={article.tags?.join(", ")}
              onBlur={(e) =>
                edit((d) => {
                  d.document.article = {
                    ...article,
                    tags: e.target.value
                      .split(",")
                      .map((t) => t.trim())
                      .filter(Boolean),
                  };
                })
              }
            />
          </label>
        </details>
      )}
      <details open>
        <summary>Redirects</summary>
        {original &&
          original !== page.slug &&
          !redirects.some((r) => r.from === original) && (
            <button onClick={() => add(original, 301)}>
              Keep links from /{original}
            </button>
          )}
        {redirects.map((r) => (
          <div className="spread" key={r.from}>
            <span>
              /{r.from} · {r.status}
            </span>
            <button
              onClick={() =>
                edit((d) => {
                  d.document.redirects = redirects.filter(
                    (v) => v.from !== r.from,
                  );
                })
              }
            >
              Remove
            </button>
          </div>
        ))}
        <label>
          Old path
          <input
            placeholder="old-address"
            maxLength={160}
            value={from}
            onChange={(e) => setPath(e.target.value.replace(/^\//, ""))}
          />
        </label>
        <label>
          Redirect type
          <select
            value={status}
            onChange={(e) => setStatus(Number(e.target.value) as 301 | 302)}
          >
            <option value={301}>301 Permanent</option>
            <option value={302}>302 Temporary</option>
          </select>
        </label>
        <button
          disabled={!valid || redirects.length >= 10}
          onClick={() => add(from, status)}
        >
          Add redirect
        </button>
      </details>
    </>
  );
}

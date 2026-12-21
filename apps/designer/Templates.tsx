import { api } from "../admin/ui";
import { useState } from "react";
import type { Block } from "../../packages/engine";
import { layout, copyLayout } from "../../packages/engine/template";
export function Templates({
  blocks,
  workspacePath,
  title,
  replace,
}: {
  workspacePath?: string;
  blocks: Block[];
  title: string;
  replace: (next: Block[]) => void;
}) {
  const [library, setLibrary] =
      useState<{ id: string; title: string; revision: number }[]>(),
    [label, setLabel] = useState(title),
    [busy, setBusy] = useState(false);
  async function task(fn: () => Promise<void>) {
    report("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      message(e);
    } finally {
      setBusy(false);
    }
  }
  const [revision, setRevision] = useState("1"),
    [error, report] = useState(""),
    [preview, setPreview] = useState<ReturnType<typeof layout>>();
  const message = (e: unknown) =>
    report(
      e instanceof SyntaxError
        ? "Invalid JSON file."
        : e instanceof Error
          ? e.message
          : "Could not read the layout.",
    );
  return (
    <details>
      <summary>Page templates</summary>
      <p>
        Export the current blocks, including text and forms. Site settings and
        page metadata stay private. Review the file before sharing.
      </p>
      <label>
        Template revision
        <input
          type="number"
          min={1}
          max={999999}
          value={revision}
          onChange={(e) => setRevision(e.target.value)}
        />
      </label>
      <button
        onClick={() => {
          report("");
          try {
            const data = layout({
              format: "flow-layout",
              schema: 1,
              title,
              revision: Number(revision),
              blocks,
            });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([JSON.stringify(data)], { type: "application/json" }),
            );
            a.download = "flow-layout-v" + data.revision + ".json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          } catch (e) {
            message(e);
          }
        }}
      >
        Export template
      </button>
      <label>
        Import template
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            report("");
            setPreview(undefined);
            if (!file) return;
            try {
              if (file.size > 200000)
                throw Error("Choose a layout below 200 KB.");
              const next = layout(JSON.parse(await file.text()));
              setPreview(next);
            } catch (e) {
              message(e);
            }
          }}
        />
      </label>
      {workspacePath && (
        <details>
          <summary>Workspace templates</summary>
          <p>
            Workspace owners and admins can reuse all saved revisions across
            sites. Saved text and forms remain in the workspace history. Check
            for private content before sharing.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              task(async () => setLibrary(await api(workspacePath)))
            }
          >
            Load revisions
          </button>
          {library && (
            <>
              {library.map((item) => (
                <button
                  key={item.id}
                  disabled={busy}
                  onClick={() =>
                    task(async () => {
                      const template = layout(
                        await api(workspacePath + "/" + item.id),
                      );
                      setPreview(template);
                      setLabel(item.title);
                    })
                  }
                >
                  Review {item.title} · v{item.revision}
                </button>
              ))}
              <label>
                Workspace template name
                <input
                  maxLength={80}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
              <button
                disabled={busy || !label.trim()}
                onClick={() =>
                  task(async () => {
                    const revision =
                      1 +
                      Math.max(
                        0,
                        ...library
                          .filter((x) => x.title === label.trim())
                          .map((x) => x.revision),
                      );
                    const data = layout({
                      format: "flow-layout",
                      schema: 1,
                      revision,
                      title: label,
                      blocks,
                    });
                    await api(workspacePath, data);
                    setLibrary(await api(workspacePath));
                  })
                }
              >
                Share current blocks as v
                {1 +
                  Math.max(
                    0,
                    ...library
                      .filter((x) => x.title === label.trim())
                      .map((x) => x.revision),
                  )}
              </button>
            </>
          )}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <>
          <strong>
            {preview.title} · Revision {preview.revision}
          </strong>
          <p>
            Replacing all blocks keeps your page address and SEO settings.
            Review links and forms before saving. You can undo this change.
          </p>
          <ol>
            {preview.blocks.map((b) => (
              <li key={b.id}>
                {b.tag} · {(b.form?.title || b.text).slice(0, 80)}
              </li>
            ))}
          </ol>
          <button
            onClick={() => {
              replace(copyLayout(preview));
              setRevision(String(preview.revision));
              setPreview(undefined);
            }}
          >
            Replace draft blocks
          </button>
          <button onClick={() => setPreview(undefined)}>
            Discard template
          </button>
        </>
      )}
    </details>
  );
}

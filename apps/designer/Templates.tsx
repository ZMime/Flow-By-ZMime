import { useState } from "react";
import type { Block } from "../../packages/engine";
import { layout, copyLayout } from "../../packages/engine/template";
export function Templates({
  blocks,
  title,
  replace,
}: {
  blocks: Block[];
  title: string;
  replace: (next: Block[]) => void;
}) {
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

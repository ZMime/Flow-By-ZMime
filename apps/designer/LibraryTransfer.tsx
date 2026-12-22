import { useState } from "react";
import { api, useTask } from "../admin/ui";
import {
  mergeLibrary,
  portableLibrary,
  type Library,
  type Design,
} from "../../packages/engine/design";
export function LibraryTransfer({
  design,
  base,
  set,
}: {
  design: Design;
  base: string;
  set: (d: Design) => void;
}) {
  const { busy, error, run } = useTask();
  const [pending, review] = useState<Library>();
  return (
    <details>
      <summary>Transfer library</summary>
      <p>
        Exports colors, classes and components with their text and forms. Check
        private content and links before sharing.
      </p>
      <button
        disabled={busy}
        onClick={() =>
          run(async () => {
            const file = {
              format: "flow-library",
              schema: 1,
              data: design.data,
            };
            portableLibrary(file);
            const link = document.createElement("a");
            link.href = URL.createObjectURL(
              new Blob([JSON.stringify(file)], { type: "application/json" }),
            );
            link.download = "flow-library.json";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
          })
        }
      >
        Export library
      </button>
      <label>
        Import library
        <input
          type="file"
          accept=".json"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            review(undefined);
            if (file)
              void run(async () => {
                if (file.size > 245000)
                  throw Error("Choose a file below 245 KB.");
                const data = portableLibrary(JSON.parse(await file.text()));
                mergeLibrary(design.data, data);
                review(data);
              });
          }}
        />
      </label>
      {pending && (
        <>
          <p>
            Add {pending.tokens.length} colors, {pending.classes.length} classes
            and {pending.components.length} components.
          </p>
          <ul>
            {[...pending.tokens, ...pending.classes, ...pending.components].map(
              (c, i) => (
                <li key={i}>{c.name}</li>
              ),
            )}
          </ul>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                set(
                  await api<Design>(base + "design", {
                    version: design.version,
                    data: mergeLibrary(design.data, pending),
                  }),
                );
                review(undefined);
              })
            }
          >
            Add to site library
          </button>
          <button disabled={busy} onClick={() => review(undefined)}>
            Discard import
          </button>
        </>
      )}
      {error}
    </details>
  );
}

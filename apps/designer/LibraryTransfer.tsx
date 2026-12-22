import { useState } from "react";
import { api, useTask } from "../admin/ui";
import {
  mergeLibrary,
  portableLibrary,
  type Library,
  type Design,
} from "../../packages/engine/design";
export function LibraryTransfer({
  manager,
  design,
  base,
  set,
}: {
  manager: boolean;
  design: Design;
  base: string;
  set: (d: Design) => void;
}) {
  const { busy, error, run } = useTask();
  const [title, label] = useState("");
  const [versions, list] =
    useState<{ id: string; title: string; revision: number }[]>();
  const path = base + "libraries";
  const refresh = async () => list(await api(path));
  const revision =
    1 + (versions?.find((v) => v.title === title.trim())?.revision ?? 0);
  const [pending, review] = useState<Library>();
  return (
    <details>
      <summary>Transfer library</summary>
      <p>
        Exports variables, colors, classes and components with their text and
        forms. Check private content and links before sharing.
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
      {manager && (
        <details>
          <summary>Workspace libraries</summary>
          <p>
            Save an independent copy for workspace managers. Check component
            text and forms for private data. Changes do not sync automatically.
          </p>
          <button type="button" disabled={busy} onClick={() => run(refresh)}>
            Load workspace libraries
          </button>
          {versions && (
            <>
              <label>
                Library title
                <input
                  maxLength={80}
                  value={title}
                  onChange={(e) => label(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={busy || !title.trim() || !design.version}
                onClick={() =>
                  run(async () => {
                    await api(path, {
                      title: title.trim(),
                      revision,
                      version: design.version,
                    });
                    await refresh();
                  })
                }
              >
                Share saved library · v{revision}
              </button>
              {versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      review(undefined);
                      const copy = await api<Library>(path + "/" + v.id);
                      mergeLibrary(design.data, copy);
                      review(copy);
                    })
                  }
                >
                  Review {v.title} · v{v.revision}
                </button>
              ))}
            </>
          )}
        </details>
      )}
      {pending && (
        <>
          <p>
            Add {pending.variables?.length ?? 0} variables,{" "}
            {pending.tokens.length} colors, {pending.classes.length} classes and{" "}
            {pending.components.length} components.
          </p>
          <ul>
            {[
              ...(pending.variables ?? []),
              ...pending.tokens,
              ...pending.classes,
              ...pending.components,
            ].map((c, i) => (
              <li key={i}>{c.name}</li>
            ))}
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

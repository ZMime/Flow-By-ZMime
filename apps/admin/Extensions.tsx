import { useEffect, useState } from "react";
import { Blocks } from "lucide-react";
import { api, Modal, useTask } from "./ui";
import {
  manifest,
  type Extension,
  type Registry,
  type Operation,
} from "../../packages/sdk/extensions";
export function Extensions({ site }: { site: string }) {
  const [data, D] = useState<Registry>(),
    [candidate, C] = useState<Extension>();
  const { run, busy, error } = useTask();
  const path = "sites/" + site + "/extensions";
  const [shown, show] = useState(false);
  useEffect(() => {
    void run(async () => D(await api(path)));
  }, [path]);
  const refresh = () =>
    run(async () => {
      D(await api(path));
      show(true);
    });
  const change = (change: Operation) =>
    run(async () => {
      D(await api(path, { version: data!.version, change }));
      C(undefined);
    });
  return (
    <>
      <button data-tool="extensions" disabled={busy} onClick={refresh}>
        <Blocks />
        Extensions
      </button>
      {!shown && error}
      {data?.items.map(
        ({ manifest: m, enabled }) =>
          enabled &&
          m.dashboard && (
            <section className="listing" key={m.id}>
              <small>{m.name} · Extension</small>
              <strong>{m.dashboard.title}</strong>
              <p>{m.dashboard.text}</p>
            </section>
          ),
      )}
      {shown && data && (
        <Modal
          title="Site extensions"
          close={() => {
            if (!busy) {
              show(false);
              C(undefined);
            }
          }}
        >
          <p>
            Install a JSON manifest. Updates start disabled. Removing a preset
            keeps blocks already added to pages.
          </p>
          {error}
          <button disabled={busy} onClick={refresh}>
            Refresh extensions
          </button>
          {data.items.map(({ manifest: m, enabled }) => (
            <section className="listing" key={m.id}>
              <strong>
                {m.name} · v{m.version}
              </strong>
              <p>
                {m.id} · {m.permissions.join(", ")}
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  change({ action: enabled ? "disable" : "enable", id: m.id })
                }
              >
                {enabled ? "Disable" : "Enable"} {m.name}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (confirm("Remove " + m.name + " from this website?"))
                    void change({ action: "remove", id: m.id });
                }}
              >
                Remove {m.name}
              </button>
            </section>
          ))}
          <label>
            Extension manifest
            <input
              disabled={busy}
              type="file"
              accept=".json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                C(undefined);
                if (file)
                  void run(async () => {
                    if (file.size > 16384)
                      throw Error("Choose a JSON file below 16 KB.");
                    try {
                      C(manifest.parse(JSON.parse(await file.text())));
                    } catch {
                      throw Error(
                        "Check manifest version 1, permission names and supported settings.",
                      );
                    }
                  });
              }}
            />
          </label>
          {candidate && (
            <section className="listing">
              <h3>
                {candidate.name} · v{candidate.version}
              </h3>
              <p>{candidate.id}</p>
              <p>{candidate.permissions.join(", ")}</p>
              {candidate.dashboard && (
                <p>
                  {candidate.dashboard.title} · {candidate.dashboard.text}
                </p>
              )}
              {candidate.choice && (
                <p>
                  {candidate.choice.label} ·{" "}
                  {candidate.choice.options.join(", ")}
                </p>
              )}
              {candidate.component && (
                <p>
                  Insert {candidate.component.container} with{" "}
                  {candidate.component.children.length} editable elements
                </p>
              )}
              {candidate.publish && (
                <p>
                  Release rule · {candidate.publish.rule} ·{" "}
                  {candidate.publish.mode}
                </p>
              )}
              {candidate.webhook && (
                <p>
                  Send release build identifiers to the operator-configured
                  webhook, including private releases.
                </p>
              )}
              {candidate.mcp && (
                <p>Allow authorized MCP readers to run this review</p>
              )}
              {candidate.preset && (
                <p>Adds a designer preset · {candidate.preset.heading}</p>
              )}
              {candidate.seo && (
                <p>
                  Checks titles up to {candidate.seo.maxTitle} characters and
                  descriptions of at least {candidate.seo.minDescription}{" "}
                  characters during release review.
                </p>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  change({ action: "install", manifest: candidate })
                }
              >
                Install disabled
              </button>
            </section>
          )}
        </Modal>
      )}
    </>
  );
}

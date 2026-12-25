import { lazy, Suspense, useEffect, useState } from "react";
import type { Entry, Field } from "./exportCompiler";
import Compiler from "./staticCode.worker?worker";
import { Modal, useTask } from "./ui";
const CodeEditor = lazy(() => import("./CodeEditor"));
type Result = {
  zip: Uint8Array;
  added: number;
  changed: number;
  jsBytes: number;
  warnings: string[];
};
function compile<T>(data: {
  zip: Uint8Array;
  raw?: string;
  settings?: string;
}) {
  return new Promise<T>((resolve, reject) => {
    const worker = new Compiler();
    function stop() {
      clearTimeout(timer);
      worker.terminate();
    }
    const timer = setTimeout(() => {
      stop();
      reject(Error("Compilation timed out. Simplify your code."));
    }, 15000);
    worker.onerror = () => {
      stop();
      reject(Error("Compiler unavailable. Reload and try again."));
    };
    worker.onmessage = ({ data }) => {
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    worker.postMessage(data);
  });
}
function download(name: string, bytes: Uint8Array, type: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([bytes.slice().buffer], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
const labels: Record<Field, string> = {
  head: "Head HTML",
  body: "Body HTML",
  css: "CSS",
  javascript: "JavaScript",
};
const defaults = { head: "", body: "", css: "", javascript: "" };
export default function StaticCode({
  url,
  close,
}: {
  url: string;
  close: () => void;
}) {
  const [paths, list] = useState<string[]>([]),
    [path, scope] = useState("*"),
    [field, select] = useState<Field>("body");
  const [entries, set] = useState<Entry[]>([]),
    [plain, toggle] = useState(false),
    [revision, bump] = useState(0);
  const [prepared, prepare] = useState<{ source: string; result: Result }>(),
    [accepted, accept] = useState(false);
  const { busy, error, run } = useTask();
  async function fetchZip() {
    const response = await fetch(url, { cache: "no-store" });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("application/zip")
    )
      throw Error(
        "Release unavailable. Check your publishing permission and reload.",
      );
    return new Uint8Array(await response.arrayBuffer());
  }
  useEffect(() => {
    void run(async () =>
      list(
        (await compile<{ paths: string[] }>({ zip: await fetchZip() })).paths,
      ),
    );
  }, [url]);
  const current = entries.find((e) => e.path === path) ?? { path, ...defaults };
  const source = JSON.stringify({ schema: 1, entries });
  const oversized =
    new TextEncoder().encode(source).length > 256000 ||
    entries.some((e) =>
      Object.keys(labels).some((k) => e[k as Field].length > 64000),
    );
  const result = prepared?.source === source ? prepared.result : undefined;
  function change(text: string) {
    const next = { ...current, [field]: text };
    set(
      [...entries.filter((e) => e.path !== path), next].filter(
        (e) => e.head || e.body || e.css || e.javascript,
      ),
    );
    accept(false);
    prepare(undefined);
  }
  function leave() {
    if (
      !entries.length ||
      window.confirm(
        "Close without keeping code in Flow? Download settings first if you need a copy.",
      )
    )
      close();
  }
  return (
    <Modal title="Customize static ZIP" close={leave}>
      <div className="static-custom">
        <p>
          Only the downloaded copy changes. Code stays in this tab until you
          close it. Save settings to reuse your work.
        </p>
        <div className="row">
          <label>
            Apply to
            <select value={path} onChange={(e) => scope(e.target.value)}>
              <option value="*">All public pages</option>
              {paths.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label>
            Code section
            <select
              value={field}
              onChange={(e) => select(e.target.value as Field)}
            >
              {Object.entries(labels).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                  {current[key as Field] ? " •" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={plain}
              onChange={(e) => toggle(e.target.checked)}
            />
            Plain text editor
          </label>
        </div>
        <small>
          {
            {
              body: "HTML is appended before the closing body tag. Close each non-void element.",
              head: "Add meta and link tags. Use the CSS and JavaScript sections for code.",
              css: "Enter stylesheet rules. Asset URLs resolve from the _custom directory.",
              javascript:
                "Use classic scripts. Flow minifies them and loads them with defer, site first.",
            }[field]
          }
        </small>
        {plain ? (
          <textarea
            aria-label="Custom code"
            rows={10}
            spellCheck={false}
            value={current[field]}
            onChange={(e) => change(e.target.value)}
          />
        ) : (
          <Suspense fallback={<p>Loading syntax highlighting…</p>}>
            <CodeEditor
              key={JSON.stringify([revision, path, field])}
              value={current[field]}
              language={field === "head" || field === "body" ? "html" : field}
              change={change}
            />
          </Suspense>
        )}
        <small>
          {current[field].length.toLocaleString()} / 64,000 characters ·{" "}
          {entries.length} scopes with changes
        </small>
        {oversized && (
          <p role="alert">
            Reduce code to 64,000 characters per section and 256 KB for all
            settings.
          </p>
        )}
        <div className="row">
          <button
            disabled={oversized || busy || !entries.length}
            onClick={() =>
              download(
                url.replace(
                  /^\/api\/v1\/sites\/([a-f0-9-]+)\/releases\/([a-f0-9-]+)\/export$/,
                  "flow-code.$1.$2.json",
                ),
                new TextEncoder().encode(source),
                "application/json",
              )
            }
          >
            Save settings
          </button>
          <label>
            Load settings
            <input
              type="file"
              accept=".json"
              disabled={busy || !paths.length}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (
                  !file ||
                  (entries.length &&
                    !window.confirm(
                      "Replace the current code with the selected settings?",
                    ))
                )
                  return;
                void run(async () => {
                  if (file.size > 256000)
                    throw Error("Choose a settings file up to 256 KB.");
                  const { entries } = await compile<{ entries: Entry[] }>({
                    zip: await fetchZip(),
                    settings: await file.text(),
                  });
                  set(entries);
                  scope(entries[0]?.path ?? "*");
                  bump((n) => n + 1);
                  accept(false);
                  prepare(undefined);
                });
              }}
            />
          </label>
        </div>
        <p>
          Custom code can read visitor data, contact other sites, break keyboard
          access or slow loading. Validation checks syntax only. Host this ZIP
          on a separate origin from Flow. Protected placeholders and the 404
          page stay unchanged.
        </p>
        <button
          disabled={oversized || busy || !paths.length || !entries.length}
          onClick={() =>
            void run(async () => {
              prepare(undefined);
              accept(false);
              const result = await compile<Result>({
                zip: await fetchZip(),
                raw: source,
              });
              prepare({ source, result });
            })
          }
        >
          Validate and build ZIP
        </button>
        {busy && <p role="status">Checking release…</p>}
        {error}
        {result && (
          <>
            <p role="status">
              {result.changed} pages changed · {result.added.toLocaleString()}{" "}
              bytes added · {result.jsBytes.toLocaleString()} JavaScript bytes
            </p>
            {result.warnings.length > 0 && (
              <section>
                <h3>Review before hosting</h3>
                <ul>
                  {result.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </section>
            )}
            <label>
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => accept(e.target.checked)}
              />
              I reviewed all code and will use a separate origin.
            </label>
            <button
              className="primary"
              disabled={!accepted || busy}
              onClick={() =>
                download("flow-custom.zip", result.zip, "application/zip")
              }
            >
              Download customized ZIP
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

import { useEffect, useRef, useState } from "react";
import { mediaURL } from "../../packages/core/importMedia";
import workerUrl from "./mediaDownload?worker&url";
export function RemoteImages({
  sources,
  files,
  add,
  lock,
}: {
  sources: string[];
  files: Map<string, File>;
  add: (src: string, file: File) => void;
  lock: (busy: boolean) => void;
}) {
  const [active, start] = useState(""),
    [error, warn] = useState("");
  const worker = useRef<Worker | null>(null);
  useEffect(
    () => () => {
      worker.current?.terminate();
      lock(false);
    },
    [],
  );
  const urls = [...new Set(sources)].filter((src) => {
    const u = mediaURL(src);
    return u && u.origin !== location.origin;
  });
  if (!urls.length) return null;
  function download(src: string) {
    const url = mediaURL(src)!;
    if (
      !confirm(
        "Fetch this image from a site you trust? The host will receive your IP address and the Flow origin.\n\n" +
          src,
      )
    )
      return;
    start(src);
    lock(true);
    warn("");
    function finish(file?: File) {
      worker.current?.terminate();
      worker.current = null;
      start("");
      lock(false);
      if (file) add(src, file);
      else
        warn(
          "Could not fetch this image. Check CORS, file type and the 10 MB limit, or choose a local file.",
        );
    }
    try {
      const w = new Worker(
        workerUrl + "?source=" + encodeURIComponent(url.origin),
      );
      worker.current = w;
      w.onmessage = (e: MessageEvent<{ file?: File }>) => finish(e.data.file);
      w.onerror = () => finish();
      w.postMessage(src);
    } catch {
      finish();
    }
  }
  return (
    <details>
      <summary>Fetch WordPress images ({urls.length})</summary>
      <p>
        Fetch individual public images from a trusted host that allows
        cross-origin access. Downloads stay in this browser until you create the
        draft. Selecting local files replaces these downloads.
      </p>
      {urls.map((src) => (
        <div key={src}>
          <p style={{ overflowWrap: "anywhere" }}>{src}</p>
          <button
            type="button"
            disabled={!!active || files.has(src) || files.size >= 12}
            onClick={() => download(src)}
          >
            {files.has(src)
              ? "Downloaded"
              : active === src
                ? "Fetching…"
                : "Fetch image"}
          </button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}

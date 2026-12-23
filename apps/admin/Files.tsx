import { useEffect, useState } from "react";
import { api, useTask } from "./ui";
export function Files({ base, edit }: { base: string; edit: boolean }) {
  const [items, set] = useState<
    { id: string; name: string; version: number; bytes: number }[]
  >([]);
  const { run, busy, error } = useTask();
  const path = base + "files";
  const refresh = async () => set(await api(path));
  useEffect(() => {
    void run(refresh);
  }, [base]);
  return (
    <details>
      <summary>Fonts, documents and clips ({items.length}/12)</summary>
      <p>
        Use a licensed WOFF2 font or a trusted PDF, MP4 clip or UTF-8 text file
        up to 170 KB. Use a Hosted video field in Collections for clips. Include
        captions or a transcript for spoken content. Select a hosted font on an
        element or a download on a link. Only referenced files go live.
        Uploading a replacement keeps the original for earlier revisions.
      </p>
      {edit && (
        <label>
          Add font, document or clip
          <input
            type="file"
            accept=".woff2,.pdf,.txt,.mp4"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file)
                void run(async () => {
                  if (file.size > 170000)
                    throw Error("Choose a file up to 170 KB.");
                  const bytes = new Uint8Array(await file.arrayBuffer());
                  let binary = "";
                  for (const byte of bytes) binary += String.fromCharCode(byte);
                  await api(path, {
                    name: file.name.slice(0, 80),
                    format: file.name.split(".").pop()?.toLowerCase(),
                    data: btoa(binary),
                  });
                  await refresh();
                });
            }}
          />
        </label>
      )}
      {items.map((item) => (
        <div key={item.id} className="listing">
          <a download={item.name} href={"/api/v1/" + path + "/" + item.id}>
            {item.name}
          </a>{" "}
          · {item.id.split(".")[1]} · {item.bytes.toLocaleString()} bytes
          {edit && (
            <form
              key={item.version}
              onSubmit={(e) => {
                e.preventDefault();
                const name = new FormData(e.currentTarget).get("name");
                void run(async () => {
                  await api(path + "/" + item.id, {
                    name,
                    version: item.version,
                  });
                  await refresh();
                });
              }}
            >
              <label>
                Library label
                <input
                  required
                  name="name"
                  maxLength={80}
                  defaultValue={item.name}
                />
              </label>
              <button disabled={busy}>Rename file</button>
            </form>
          )}
        </div>
      ))}
      {error}
    </details>
  );
}

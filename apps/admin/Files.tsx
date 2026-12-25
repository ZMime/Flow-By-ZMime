import { useEffect, useState } from "react";
import { api, useTask } from "./ui";
export async function saveResource(path: string, file: File) {
  if (/\.(wav|mp4|webp|avif)$/i.test(file.name)) {
    if (file.size > 1000000) throw Error("Choose an image or clip up to 1 MB.");
    if (/\.(webp|avif)$/i.test(file.name))
      (await createImageBitmap(file)).close();
  } else if (file.size > 170000) throw Error("Choose a file up to 170 KB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return await api<{ id: string }>(path, {
    name: file.name.slice(0, 80),
    format: file.name.split(".").pop()?.toLowerCase(),
    data: btoa(binary),
  });
}
export function Files({
  base,
  edit,
  focus,
}: {
  base: string;
  edit: boolean;
  focus?: string;
}) {
  const [items, set] = useState<
    { id: string; name: string; version: number; bytes: number }[]
  >([]);
  const { run, busy, error } = useTask();
  const path = base + "files";
  const refresh = async () => set(await api(path));
  useEffect(() => {
    void run(refresh);
  }, [base]);
  const used = items.reduce((n, item) => n + item.bytes, 0);
  return (
    <details open={!!focus}>
      <summary>Fonts, documents and clips ({items.length}/12)</summary>
      <p>
        Upload licensed WOFF2 fonts, trusted PDF or UTF-8 text files up to 170
        KB, WebP or AVIF images, or MP4 and PCM WAV clips up to 1 MB. Files
        share 2.1 MB per website. Use an audio or video element or a Hosted
        video field in Collections. Include captions or a transcript for spoken
        content. Select a hosted font on an element or a download on a link.
        Only referenced files go live. Uploading a replacement keeps the
        original for earlier revisions.
      </p>
      {edit && (
        <details>
          <summary>Prepare a smaller font</summary>
          <p>
            For a licensed font that permits modification, run{" "}
            <code>pnpm font:subset Original.woff2 Sample.txt New.woff2</code> in
            your Flow checkout. Supply a text sample with all languages and
            punctuation or use a downloaded static ZIP. Test future content with
            the original font available.
          </p>
        </details>
      )}
      <meter aria-label="File space used" min={0} max={2100000} value={used} />
      <small>{(2100000 - used).toLocaleString()} bytes available</small>
      {edit && (
        <label>
          Add font, document, clip or image
          <input
            type="file"
            accept=".woff2,.pdf,.txt,.mp4,.wav,.webp,.avif"
            disabled={busy}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file)
                void run(async () => {
                  await saveResource(path, file);
                  await refresh();
                });
            }}
          />
        </label>
      )}
      {[...items]
        .sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
        .map((item) => (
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

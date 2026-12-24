import { useState } from "react";
import { Copy, FileUp } from "lucide-react";
import type { Site, State } from "../../packages/core";
import { api, Modal, Submit, useTask } from "./ui";

type Review = {
  checksum: string;
  name: string;
  pages: number;
  images: number;
  collections: number;
  items: number;
};
export default function Transfer({
  site,
  spaces,
  workspace,
  done,
}: {
  site?: Site;
  spaces: State["workspaces"];
  workspace: string;
  done: (id: string) => Promise<void>;
}) {
  const [open, show] = useState(false);
  const [target, choose] = useState(workspace || spaces[0]?.id);
  const [file, setFile] = useState<{
    data: unknown;
    review: Review;
    archive?: string;
  }>();
  const { busy, run, error } = useTask();
  function close() {
    show(false);
    setFile(undefined);
  }
  const title = site ? "Clone website" : "Import website";
  return (
    <>
      <button
        onClick={() => {
          choose(workspace || spaces[0]?.id);
          show(true);
        }}
      >
        {site ? <Copy /> : <FileUp />}
        {title}
      </button>
      {open && (
        <Modal title={title} close={close}>
          <p>
            {site
              ? "Copy saved drafts, media and collections."
              : "Choose a Flow backup JSON or a website ZIP. Only the current content is sent for import. History, analytics and responses stay on this device."}{" "}
            The new website starts unpublished, without members, domains or
            release history.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name") || "",
              );
              if (!name || (!site && !file)) return;
              void run(async () => {
                const result = site
                  ? await api<{ id: string }>("sites/" + site.id + "/clone", {
                      workspace: target,
                      name,
                    })
                  : await api<{ id: string }>("imports", {
                      workspace: target,
                      name,
                      data: file!.data,
                      checksum: file!.review.checksum,
                    });
                close();
                await done(result.id);
              });
            }}
          >
            <label>
              Destination workspace
              <select
                disabled={busy}
                value={target}
                onChange={(e) => {
                  choose(e.target.value);
                  setFile(undefined);
                }}
              >
                {spaces.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            {!site && (
              <label>
                Flow backup
                <input
                  key={target}
                  type="file"
                  disabled={busy}
                  accept=".json,application/json,.zip,application/zip"
                  onChange={(e) => {
                    const input = e.target.files?.[0];
                    setFile(undefined);
                    if (!input) return;
                    void run(async () => {
                      let data: unknown;
                      let archive: string | undefined;
                      if (input.name.toLowerCase().endsWith(".zip")) {
                        const { readWebsiteArchive, zipLimit } =
                          await import("../../packages/core/websiteArchive");
                        if (input.size > zipLimit)
                          throw Error("Choose a Flow ZIP of 16 MB or less.");
                        const checked = await readWebsiteArchive(
                          new Uint8Array(await input.arrayBuffer()),
                        );
                        archive =
                          "ZIP verified. " +
                          checked.releases +
                          (checked.releases === 1
                            ? " release and "
                            : " releases and ") +
                          checked.backups +
                          (checked.backups === 1 ? " backup" : " backups") +
                          " will stay in your archive.";
                        data = checked.data;
                      } else {
                        if (input.size > 8000000)
                          throw Error(
                            "Choose a Flow JSON file of 8 MB or less.",
                          );
                        try {
                          data = JSON.parse(await input.text());
                        } catch {
                          throw Error(
                            "The file is not valid JSON. Download a fresh copy and try again.",
                          );
                        }
                      }
                      const review = await api<Review>("imports", {
                        data,
                        workspace: target,
                      });
                      setFile({ data, review, archive });
                    });
                  }}
                />
              </label>
            )}
            {file && (
              <div role="status" className="system">
                <h3>{file.review.name}</h3>
                {file.archive && <p>{file.archive}</p>}
                <p>
                  {file.review.pages} pages and posts · {file.review.images}{" "}
                  images · {file.review.collections} collections ·{" "}
                  {file.review.items} items
                </p>
              </div>
            )}
            {error}
            {(site || file) && (
              <>
                <label>
                  New website name
                  <input
                    required
                    name="name"
                    maxLength={80}
                    defaultValue={
                      site
                        ? site.name.slice(0, 73) + " (copy)"
                        : file?.review.name
                    }
                  />
                </label>
                <Submit busy={busy}>
                  {site ? "Create private copy" : "Import as new website"}
                </Submit>
              </>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}

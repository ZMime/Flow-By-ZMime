import { useState } from "react";
import { HardDriveDownload } from "lucide-react";
import { Modal, api, useTask, Submit } from "./ui";
type Summary = {
  id: string;
  created: number;
  bytes: number;
  pages: number;
  images: number;
  collections: number;
};
export function Backups({
  site,
  reload,
}: {
  site: string;
  reload: () => Promise<void>;
}) {
  const [rows, L] = useState<Summary[]>(),
    [selected, S] = useState<Summary>();
  const { run, busy, error } = useTask();
  const path = "sites/" + site + "/backups";
  const refresh = async () => L(await api(path));
  return (
    <>
      <button onClick={() => run(refresh)}>
        <HardDriveDownload />
        Backups
      </button>
      {rows ? (
        <Modal
          title="Content backups"
          close={() => {
            L(undefined);
            S(undefined);
          }}
        >
          {selected ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = new FormData(e.currentTarget).get("name");
                void run(async () => {
                  await api(path + "/" + selected.id + "/restore", { name });
                  await reload();
                  S(undefined);
                  L(undefined);
                });
              }}
            >
              <p>
                Restore {selected.pages} pages and posts, {selected.images}{" "}
                images and {selected.collections} collections to a new private
                site in this workspace. Existing websites stay unchanged.
              </p>
              <label>
                New website name
                <input name="name" required maxLength={80} />
              </label>
              <Submit busy={busy}>Restore as new website</Submit>
            </form>
          ) : (
            <>
              <p>
                Save current drafts, images and collection data. This excludes
                members, revisions and releases. Download a copy for separate
                storage.
              </p>
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(async () => {
                    await api(path, {});
                    await refresh();
                  })
                }
              >
                Create backup
              </button>
              {rows.map((row) => (
                <div className="listing" key={row.id}>
                  {new Date(row.created).toLocaleString()} ·{" "}
                  {Math.ceil(row.bytes / 1024)} KB
                  <a href={"/api/v1/" + path + "/" + row.id} download>
                    Download
                  </a>
                  <a
                    href={"/api/v1/" + path + "/" + row.id + "?format=media"}
                    download
                  >
                    Media ZIP
                  </a>
                  <button onClick={() => S(row)}>Restore copy</button>
                </div>
              ))}
            </>
          )}
          {error}
        </Modal>
      ) : (
        error
      )}
    </>
  );
}

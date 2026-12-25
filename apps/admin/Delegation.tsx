import { useState } from "react";
import { can, textTags, type Role, type User } from "../../packages/core";
import type { Page } from "../../packages/engine";
import { api, Modal, Submit, useTask } from "./ui";

export function Administrators({ scope }: { scope: string }) {
  const path = "administrators/" + scope;
  const [open, show] = useState(false),
    [users, set] = useState<User[]>([]),
    [message, notify] = useState("");
  const { busy, error, run } = useTask();
  const label = scope === "installation" ? "Super Admin" : "Workspace Admin";
  async function read() {
    set(await api(path));
  }
  function change(user: string, email: string, action: "grant" | "revoke") {
    if (
      !confirm(
        (action === "grant" ? "Grant " : "Revoke ") +
          label +
          " access for " +
          email +
          "?",
      )
    )
      return;
    notify("");
    void run(async () => {
      await api(path, { action, user, email, confirm: true });
      notify(
        action === "grant"
          ? "Administrator added."
          : "Administrator access revoked.",
      );
      await read();
    });
  }
  return (
    <>
      <button
        onClick={() => {
          show(true);
          notify("");
          void run(read);
        }}
      >
        {label}s
      </button>
      {open && (
        <Modal
          title={label + "s"}
          close={() => {
            if (!busy) show(false);
          }}
        >
          <p>
            {scope === "installation"
              ? "Super Admins can inspect installation infrastructure and operational metrics. Website access and update authority remain separate."
              : "Workspace Admins can manage all websites, collaborators, publication, data exports and integrations in this workspace. Revocation preserves any separate website membership."}
          </p>
          {users.map((u) => (
            <div className="listing" key={u.id}>
              <span>
                {u.name} · {u.email}
              </span>
              <button
                disabled={busy}
                onClick={() => change(u.id, u.email, "revoke")}
              >
                Revoke {label}
              </button>
            </div>
          ))}
          {!users.length && !busy && !error && <p>No administrators added.</p>}
          <p>
            Verify the person's identity directly. Ask them for the ID and email
            from their Account panel.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              change(
                String(data.get("id")).trim(),
                String(data.get("email")).trim(),
                "grant",
              );
            }}
          >
            <label>
              Administrator account ID
              <input name="id" required maxLength={36} />
            </label>
            <label>
              Administrator email
              <input name="email" required type="email" autoComplete="off" />
            </label>
            <Submit busy={busy}>Grant {label}</Submit>
          </form>
          {error}
          {message && <p role="status">{message}</p>}
        </Modal>
      )}
    </>
  );
}

type Note = {
  id: string;
  revision: number;
  body: string;
  name: string;
  created: number;
  resolved: number | null;
};
export function PageTools({
  role,
  path,
  refresh,
}: {
  role: Role;
  path: string;
  refresh: () => Promise<void>;
}) {
  const [page, set] = useState<Page>(),
    [notes, list] = useState<Note[]>([]),
    [more, next] = useState(false),
    [offset, skip] = useState(0);
  const { busy, error, run } = useTask();
  const [open, show] = useState(false);
  const seo = role === "seo",
    copy = role === "content",
    review = can(role, "review");
  if (!seo && !copy && !review) return null;
  const title = seo ? "Edit SEO" : copy ? "Edit text" : "Review notes";
  async function load(start = 0) {
    const result = await api<{ notes: Note[]; more: boolean }>(
      path + "/notes?offset=" + start,
    );
    list(result.notes);
    next(result.more);
    skip(start);
  }
  const editable =
    page?.document.blocks.filter(
      (b) => !b.instance && !b.rich && textTags.includes(b.tag),
    ) ?? [];
  return (
    <>
      <button
        onClick={() => {
          set(undefined);
          show(true);
          void run(async () => {
            const draft = await api<Page>(path);
            if (review) await load();
            set(draft);
          });
        }}
      >
        {title}
      </button>
      {open && (
        <Modal
          title={title}
          close={() => {
            if (!busy) show(false);
          }}
        >
          {error}
          {page && (
            <>
              <h3>
                {page.title} · v{page.version}
              </h3>
              {review && (
                <>
                  {notes.map((note) => (
                    <article key={note.id}>
                      <strong>
                        {note.name} · v{note.revision}
                      </strong>{" "}
                      · {new Date(note.created).toLocaleString()}
                      <p>{note.body}</p>
                      {note.resolved ? (
                        <small>Resolved</small>
                      ) : (
                        can(role, "edit") && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                await api(
                                  path + "/notes/" + note.id + "/resolve",
                                  {},
                                );
                                await load(offset);
                              })
                            }
                          >
                            Resolve note
                          </button>
                        )
                      )}
                    </article>
                  ))}
                  {offset > 0 && (
                    <button
                      disabled={busy}
                      onClick={() => run(() => load(offset - 25))}
                    >
                      Newer notes
                    </button>
                  )}
                  {more && (
                    <button
                      disabled={busy}
                      onClick={() => run(() => load(offset + 25))}
                    >
                      Older notes
                    </button>
                  )}
                  {!notes.length && <p>No review notes yet.</p>}
                </>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget,
                    data = new FormData(form);
                  void run(async () => {
                    if (review) {
                      await api(path + "/notes", {
                        version: page.version,
                        body: data.get("body"),
                      });
                      form.reset();
                      await load();
                      return;
                    }
                    const common = {
                      version: page.version,
                      title: data.get("title"),
                    };
                    if (seo)
                      await api(path + "/metadata", {
                        ...common,
                        description: data.get("description"),
                        noindex: data.has("noindex"),
                      });
                    else
                      await api(path + "/copy", {
                        ...common,
                        changes: editable
                          .filter((b) => data.get(b.id) !== b.text)
                          .map((b) => ({ id: b.id, text: data.get(b.id) })),
                      });
                    await refresh();
                    show(false);
                  });
                }}
              >
                {review ? (
                  <>
                    <p>
                      {role === "client"
                        ? "Your notes are visible to you and the editing team."
                        : "Clients see only their own notes."}
                    </p>
                    <label>
                      Review note
                      <textarea name="body" required maxLength={1000} />
                    </label>
                  </>
                ) : seo ? (
                  <>
                    <label>
                      Search title
                      <input
                        name="title"
                        defaultValue={page.document.search?.title}
                        placeholder={page.title}
                        maxLength={120}
                      />
                    </label>
                    <label>
                      Search description
                      <textarea
                        name="description"
                        defaultValue={page.document.description}
                        maxLength={320}
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="noindex"
                        defaultChecked={page.document.noindex}
                      />
                      Exclude from indexing
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      Draft title
                      <input
                        name="title"
                        required
                        defaultValue={page.title}
                        maxLength={80}
                      />
                    </label>
                    {editable.map((b, i) => (
                      <label key={b.id}>
                        {b.tag} · {i + 1}
                        <textarea
                          name={b.id}
                          defaultValue={b.text}
                          maxLength={20000}
                        />
                      </label>
                    ))}
                  </>
                )}
                <Submit busy={busy}>
                  {review ? "Add note" : "Save draft changes"}
                </Submit>
              </form>
            </>
          )}
        </Modal>
      )}
    </>
  );
}

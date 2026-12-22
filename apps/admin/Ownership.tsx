import { useState } from "react";
import { api, Modal, useTask } from "./ui";
import type { Site, User } from "../../packages/core";
type Offer = { id: string; recipient: string; expires: number };
export function Ownership({
  site,
  load,
}: {
  site: Site;
  load: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false),
    [members, setMembers] = useState<User[]>([]),
    [offer, setOffer] = useState<Offer | null>(),
    [recipient, select] = useState("");
  const { busy, error, run } = useTask();
  const base = "sites/" + site.id + "/",
    owner = site.role === "owner";
  async function refresh() {
    const data = await api<{ offer: Offer | null }>(base + "ownership");
    if (owner) setMembers(await api<User[]>(base + "members"));
    setOffer(data.offer);
  }
  function act(action: "accept" | "cancel" | "decline" | "offer") {
    const target = members.find((m) => m.id === recipient);
    if (
      action === "offer" &&
      (!target ||
        !confirm(
          "Offer ownership of " +
            site.name +
            " to " +
            target.email +
            "? You lose access when they accept.",
        ))
    )
      return;
    if (
      action === "accept" &&
      !confirm(
        "Take ownership of " +
          site.name +
          " now and remove all previous access?",
      )
    )
      return;
    void run(async () => {
      await api(
        base + "ownership",
        action === "offer"
          ? { action, user: recipient }
          : { action, id: offer?.id },
      );
      if (action === "accept") {
        await load();
        setOpen(false);
      } else await refresh();
    });
  }
  return (
    <>
      <button
        disabled={busy}
        onClick={() => {
          setOffer(undefined);
          select("");
          setOpen(true);
          void run(refresh);
        }}
      >
        Ownership
      </button>
      {open && (
        <Modal title={"Ownership · " + site.name} close={() => setOpen(false)}>
          {error}
          <p>
            Acceptance moves this entire website into a new workspace owned by
            the recipient on this installation. All content, backups, analytics,
            form responses, activity history and live pages stay with the site.
            Previous workspace access, collaborator roles, invitations, API keys
            and MCP grants end immediately.
          </p>
          <p>
            Review private data and extensions first. Disconnect release
            webhooks, custom domains and form delivery and cancel scheduled
            releases. Cloudflare account ownership stays unchanged.
          </p>
          {offer ? (
            <>
              <p>
                {owner
                  ? "Offered to " +
                    members.find((m) => m.id === offer.recipient)?.email
                  : "You have been offered this site."}{" "}
                Expires {new Date(offer.expires).toLocaleString()}.
              </p>
              {owner ? (
                <button disabled={busy} onClick={() => act("cancel")}>
                  Cancel offer
                </button>
              ) : (
                <>
                  <button disabled={busy} onClick={() => act("decline")}>
                    Decline
                  </button>
                  <button disabled={busy} onClick={() => act("accept")}>
                    Accept ownership
                  </button>
                </>
              )}
            </>
          ) : (
            offer === null &&
            (owner ? (
              members.length ? (
                <>
                  <label>
                    New owner
                    <select
                      value={recipient}
                      onChange={(e) => select(e.target.value)}
                    >
                      <option value="">Choose a collaborator</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    Ask the recipient to open Ownership on this site within 24
                    hours.
                  </p>
                  <button
                    disabled={!recipient || busy}
                    onClick={() => act("offer")}
                  >
                    Offer ownership
                  </button>
                </>
              ) : (
                <p>Invite a collaborator first.</p>
              )
            ) : (
              <p>No pending offer for you.</p>
            ))
          )}
        </Modal>
      )}
    </>
  );
}

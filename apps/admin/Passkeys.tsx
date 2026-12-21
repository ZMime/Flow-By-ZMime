import { useEffect, useState } from "react";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { api, useTask } from "./ui";
export const supported = () =>
  location.hostname !== "127.0.0.1" &&
  !!window.PublicKeyCredential &&
  window.isSecureContext;
export async function authenticate(otp: string) {
  const { startAuthentication } = await import("@simplewebauthn/browser");
  const { options, ticket } = await api<{
    options: PublicKeyCredentialRequestOptionsJSON;
    ticket: string;
  }>("passkeys/options", {});
  const response = await startAuthentication({ optionsJSON: options });
  await api("passkeys/login", { response, ticket, otp: otp || undefined });
}
export function Passkeys({ factor }: { factor: boolean }) {
  const [list, set] = useState<
    { id: string; label: string; created: number }[]
  >([]);
  const { run, error, busy } = useTask();
  const refresh = async () => set(await api("passkeys"));
  useEffect(() => {
    void run(refresh);
  }, []);
  return (
    <details>
      <summary>Passkeys ({list.length})</summary>
      <p>
        Confirm your password to add or remove a device. Password changes and
        recovery remove all passkeys. Keep your password available.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const proof = {
            password: data.get("password"),
            otp: data.get("otp") || undefined,
          };
          const remove = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
            "data-key",
          );
          void run(async () => {
            if (remove) {
              if (!confirm("Remove this passkey from your account?")) return;
              await api("passkeys/remove", { ...proof, id: remove });
            } else {
              const label = String(data.get("label")).trim();
              if (!label) throw Error("Enter a device label.");
              const { startRegistration } =
                await import("@simplewebauthn/browser");
              const { options, ticket } = await api<{
                options: PublicKeyCredentialCreationOptionsJSON;
                ticket: string;
              }>("passkeys/register", proof);
              const response = await startRegistration({
                optionsJSON: options,
              });
              await api("passkeys/confirm", { ticket, label, response });
            }
            form.reset();
            await refresh();
          });
        }}
      >
        <label>
          Confirm account password
          <input
            type="password"
            required
            name="password"
            autoComplete="current-password"
          />
        </label>
        {factor && (
          <label>
            Fresh authenticator code
            <input
              name="otp"
              required
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
            />
          </label>
        )}
        <label>
          Device label
          <input name="label" maxLength={80} placeholder="Personal laptop" />
        </label>
        <button disabled={busy}>Add passkey</button>
        {list.map((k) => (
          <div key={k.id} className="listing">
            {k.label} · {new Date(k.created).toLocaleDateString()}
            <button disabled={busy} data-key={k.id}>
              Remove {k.label}
            </button>
          </div>
        ))}
        {error}
      </form>
    </details>
  );
}

import { useState } from "react";
import { Logo, Submit, api, useTask } from "./ui";
const params = new URLSearchParams(location.search);
export const callback =
  params.has("state") && (params.has("code") || params.has("error"));
if (callback) history.replaceState(null, "", "/");
export function Federated() {
  const { run, busy, error } = useTask();
  const [used, set] = useState(false);
  return (
    <main className="access">
      <div className="left">
        <Logo />
        <section className="stage">
          <h1>Complete sign-in</h1>
          {params.has("error") ? (
            <p role="alert">
              The identity provider declined or cancelled this request.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const otp =
                  new FormData(e.currentTarget).get("otp") || undefined;
                void run(async () => {
                  set(true);
                  await api("oidc/complete", {
                    code: params.get("code"),
                    state: params.get("state"),
                    iss: params.get("iss") ?? undefined,
                    otp,
                  });
                  location.replace("/");
                });
              }}
            >
              <label>
                Authenticator code (if enabled)
                <input
                  name="otp"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                />
              </label>
              {error}
              {!used && (
                <Submit busy={busy}>Continue with single sign-on</Submit>
              )}
            </form>
          )}
          <a href="/">Return to sign in</a>
        </section>
      </div>
    </main>
  );
}

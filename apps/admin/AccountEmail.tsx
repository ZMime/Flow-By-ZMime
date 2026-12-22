import { useEffect, useRef, useState } from "react";
import { api, Submit, useTask } from "./ui";

type Widget = {
  render(node: HTMLElement, opts: Record<string, unknown>): string;
  remove(id: string): void;
};
let script: Promise<Widget> | undefined;
function loadWidget() {
  if (!script)
    script = new Promise<Widget>((resolve, reject) => {
      const el = document.createElement("script");
      el.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      el.onload = () =>
        resolve((window as Window & { turnstile?: Widget }).turnstile!);
      el.onerror = () => {
        script = undefined;
        reject(Error());
      };
      document.head.appendChild(el);
    });
  return script;
}
export function Challenge({
  sitekey,
  change,
}: {
  sitekey: string;
  change: (v: string) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const [error, warn] = useState(false);
  useEffect(() => {
    let active = true,
      remove: (() => void) | undefined;
    change("");
    void loadWidget()
      .then((api) => {
        if (!active || !node.current) return;
        const id = api.render(node.current, {
          sitekey,
          action: "flow_account",
          size: "flexible",
          callback: (v: string) => {
            if (active) {
              change(v);
              warn(false);
            }
          },
          "expired-callback": () => {
            if (active) change("");
          },
          "error-callback": () => {
            if (active) {
              warn(true);
              change("");
            }
          },
        });
        remove = () => api.remove(id);
      })
      .catch(() => {
        if (active) warn(true);
      });
    return () => {
      active = false;
      remove?.();
    };
  }, [sitekey, change]);
  return (
    <>
      <div ref={node} />
      {error && (
        <p role="alert">Security check unavailable. Reload to retry.</p>
      )}
    </>
  );
}

export function VerifyEmail({ load }: { load: () => Promise<void> }) {
  const { busy, run, error } = useTask();
  const [sent, set] = useState(false);
  return (
    <details>
      <summary>Verify email for password resets</summary>
      <p>
        Codes expire in 15 minutes. Check your inbox before requesting another.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await api("email/send", {});
            set(true);
          })
        }
      >
        Send verification code
      </button>
      {sent && (
        <p>Use the latest unexpired code sent to your account address.</p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const code = new FormData(e.currentTarget).get("code");
          void run(async () => {
            await api("email/confirm", { code });
            await load();
          });
        }}
      >
        <label>
          Email verification code
          <input
            name="code"
            autoComplete="one-time-code"
            required
            pattern="[0-9a-f]{32}"
          />
        </label>
        <Submit busy={busy}>Verify address</Submit>
      </form>
      {error}
    </details>
  );
}

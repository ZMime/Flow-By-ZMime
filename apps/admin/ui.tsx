import { createContext, useContext, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CircleHelp,
  Moon,
  Sun,
  X,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import { kinds, templates, type SiteInput } from "../../packages/core";
export async function api<T = unknown>(
  path: string,
  data?: unknown,
  challenge?: string,
): Promise<T> {
  const resp = await fetch(
    "/api/v1/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(challenge ? { "X-Flow-Challenge": challenge } : {}),
          },
          body: JSON.stringify(data),
        },
  );
  if (!resp.ok)
    throw Error(
      ((await resp.json().catch(() => null)) as { error?: string } | null)
        ?.error || "Connection unavailable. Check the installation and retry.",
    );
  return resp.json();
}
export function useTask() {
  const [busy, set] = useState(false),
    [error, report] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    set(true);
    report("");
    try {
      await fn();
    } catch (e) {
      report(
        e instanceof Error ? e.message : "Unable to connect. Please retry.",
      );
    } finally {
      set(false);
    }
  }
  return { run, busy, error: error && <p role="alert">{error}</p> };
}
export const Agency = createContext<string | undefined>(undefined);
export function Logo() {
  const agency = useContext(Agency);
  if (agency)
    return (
      <div className="logo agency">
        <b aria-hidden="true">
          {agency
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => Array.from(w)[0])
            .join("")
            .toUpperCase()}
        </b>
        {agency}
      </div>
    );
  return (
    <div className="logo">
      <img alt="" width="37" height="37" src="/flow.svg" />
      Flow <span>by ZMime</span>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const [opener] = useState(() => document.activeElement);
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className="dialog"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // Dialog cleanup is deferred. Preserve focus if the user moved on.
            const active = document.activeElement;
            if (active && active !== document.body && active.isConnected)
              return;
            if (
              document.querySelector('[role="dialog"]') &&
              !opener?.closest('[role="dialog"]')
            )
              return;
            if (
              opener instanceof HTMLElement &&
              opener.isConnected &&
              opener !== document.body &&
              opener.getClientRects().length
            )
              opener.focus();
          }}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close className="close" aria-label="Close">
            <X />
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Tools() {
  const [dark, set] = useState(
      document.documentElement.classList.contains("dark"),
    ),
    [help, show] = useState(false);
  return (
    <div className="row tools">
      <button
        aria-label="Switch color theme"
        onClick={() => {
          document.documentElement.classList.toggle("dark");
          localStorage.theme = dark ? "light" : "dark";
          set(!dark);
        }}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
      <button onClick={() => show(true)}>
        <CircleHelp /> Help
      </button>
      {help && (
        <Modal title="Using Flow" close={() => show(false)}>
          <h3>First visit</h3>
          <p>
            Use the private setup key you saved when deploying Flow. It protects
            the first administrator account. If missing, set FLOW_SETUP_KEY
            under your Worker’s Settings → Variables and Secrets, then reload.
            Local developers can use the key in .dev.vars.
          </p>
          <h3>Keep access</h3>
          <p>
            After setup, open Account to generate a single-use recovery code.
            Store it in a safe place separate from your password.
          </p>
          <h3>Publishing</h3>
          <p>
            Drafts are private. Publish creates a public copy. Archiving hides
            the site in your dashboard and leaves existing releases online.
          </p>
          <p>Flow by ZMime · AGPL-3.0-or-later</p>
          <a href="/source.tar.gz" download>
            Download application source
          </a>
        </Modal>
      )}
    </div>
  );
}
export function Submit({
  busy,
  children,
}: {
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <button className="primary" disabled={busy} type="submit">
      {children}
      {busy ? <LoaderCircle className="spin" /> : <ArrowRight />}
    </button>
  );
}
export const defaults: SiteInput = {
  name: "",
  template: "Studio",
  locale: "en",
  kind: "Business",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
};
export function SiteFields({
  value: v,
  change,
}: {
  value: SiteInput;
  change: (v: SiteInput) => void;
}) {
  return (
    <>
      <label>
        Website name
        <input
          required
          maxLength={80}
          value={v.name}
          placeholder="Acme Studio"
          onChange={(e) => change({ ...v, name: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Website type
          <select
            value={v.kind}
            onChange={(e) =>
              change({ ...v, kind: e.target.value as SiteInput["kind"] })
            }
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Language
          <select
            value={v.locale}
            onChange={(e) => change({ ...v, locale: e.target.value })}
          >
            {Object.entries({
              en: "English",
              es: "Spanish",
              fr: "French",
              de: "German",
              it: "Italian",
              hi: "Hindi",
              pt: "Portuguese",
              ja: "Japanese",
              ar: "Arabic",
            }).map(([k, t]) => (
              <option key={k} value={k}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Time zone
        <select
          value={v.timezone}
          onChange={(e) => change({ ...v, timezone: e.target.value })}
        >
          {Array.from(
            new Set([
              defaults.timezone,
              "UTC",
              ...Intl.supportedValuesOf("timeZone"),
            ]),
          ).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Starter template</legend>
        <div className="choices">
          {templates.map((t, i) => (
            <button
              className="choice"
              key={t}
              type="button"
              aria-pressed={t === v.template}
              onClick={() => change({ ...v, template: t })}
            >
              <span className={"sample t" + i} />
              {t}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}

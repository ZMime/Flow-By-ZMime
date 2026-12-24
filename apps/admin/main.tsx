import { lazy, Suspense, useState, useEffect } from "react";
import { Invitation } from "./Invitation";
import { McpConsent } from "./McpConsent";
import { Federated, callback } from "./Federated";
import { Challenge } from "./AccountEmail";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  Check,
  Cloud,
  Database,
  HardDrive,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { State } from "../../packages/core";
import {
  Agency,
  api,
  defaults,
  Logo,
  SiteFields,
  Submit,
  Tools,
  useTask,
} from "./ui";
import { supported, authenticate } from "./Passkeys";
const Dashboard = lazy(() =>
  import("./Dashboard").catch(() => ({
    default: () => (
      <main className="loading">
        <p role="alert">
          Dashboard unavailable. Check your connection and reload.
        </p>
        <button onClick={() => location.reload()}>Reload</button>
      </main>
    ),
  })),
);
import Landscape from "./Landscape";
import "@fontsource-variable/inter/index.css";
import "./style.css";
if (localStorage.theme === "dark")
  document.documentElement.classList.add("dark");
function App() {
  const [nextSteps, plan] = useState<{
    id: string;
    domain: boolean;
    mcp: boolean;
  }>();
  const [state, set] = useState<State>(),
    [error, msg] = useState("");
  const load = async () => {
    msg("");
    try {
      const next = await api<State>("state");
      if (!next.user) plan(undefined);
      set(next);
    } catch (e) {
      msg((e as Error).message);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    document.title = state?.brand || "Flow by ZMime";
  }, [state?.brand]);
  if (error)
    return (
      <main className="loading">
        <Logo />
        <p role="alert">{error}</p>
        <button onClick={load}>
          <RefreshCw /> Retry
        </button>
      </main>
    );
  if (!state)
    return (
      <main className="loading">
        <Logo />
        <p role="status">Checking your installation…</p>
      </main>
    );
  return (
    <Agency.Provider value={state.brand}>
      {state.user && location.hash.startsWith("#mcp=") ? (
        <McpConsent email={state.user.email} />
      ) : state.federated && callback ? (
        <Federated />
      ) : state.user && location.hash.startsWith("#join=") ? (
        <Invitation email={state.user.email} />
      ) : state.user ? (
        <Suspense
          fallback={
            <main className="loading">
              <p role="status">Loading dashboard…</p>
            </main>
          }
        >
          <Dashboard
            state={state}
            load={load}
            nextSteps={nextSteps}
            dismiss={() => plan(undefined)}
          />
        </Suspense>
      ) : (
        <Access state={state} load={load} plan={plan} />
      )}
    </Agency.Provider>
  );
}
function Access({
  state,
  load,
  plan,
}: {
  state: State;
  load: () => Promise<void>;
  plan: (steps: { id: string; domain: boolean; mcp: boolean }) => void;
}) {
  const [domain, addDomain] = useState(false),
    [mcp, addMcp] = useState(false);
  const saved = JSON.parse(sessionStorage.getItem("draft") || "{}");
  const [step, go] = useState<number>(saved.name ? 1 : 0);
  const [name, N] = useState<string>(saved.name || ""),
    [email, E] = useState<string>(saved.email || ""),
    [password, P] = useState(""),
    [key, K] = useState(""),
    [workspace, W] = useState<string>(saved.workspace || ""),
    [site, S] = useState<typeof defaults>(saved.site || defaults),
    [otp, setOtp] = useState(""),
    [existing, signIn] = useState(false),
    [recover, R] = useState(false),
    [byMail, mail] = useState(false),
    [notice, note] = useState(""),
    [challenge, prove] = useState(""),
    [generation, renew] = useState(0);
  async function account(path: string, data: unknown) {
    try {
      await api(path, data, challenge);
    } finally {
      prove("");
      renew((g) => g + 1);
    }
  }
  const { busy, error, run } = useTask(),
    invited = location.hash.startsWith("#join="),
    join = invited && !existing,
    setup = !state.installed;
  useEffect(() => {
    if (setup && step)
      sessionStorage.setItem(
        "draft",
        JSON.stringify({ name, email, workspace, site }),
      );
  }, [name, email, workspace, site, step, setup]);
  const credentials = (
    <>
      {(setup || join) && (
        <label>
          Full name
          <input
            value={name}
            onChange={(e) => N(e.target.value)}
            required
            maxLength={80}
            autoComplete="name"
          />
        </label>
      )}
      <label>
        Email address
        <input
          type="email"
          value={email}
          required
          onChange={(e) => E(e.target.value)}
          autoComplete="email"
        />
      </label>
      <label>
        {recover ? "New password" : "Password"}
        <input
          type="password"
          value={password}
          required
          minLength={12}
          maxLength={256}
          onChange={(e) => P(e.target.value)}
          placeholder="At least 12 characters"
          autoComplete={
            setup || recover || join ? "new-password" : "current-password"
          }
        />
      </label>
    </>
  );
  const checks = [
    { icon: Cloud, title: "Hosting", ok: state.host === location.host },
    { icon: Database, title: "Database", ok: state.database },
    { icon: HardDrive, title: "File storage", ok: state.storage },
  ];
  return (
    <main className="access">
      <div className="left">
        <header>
          <Logo />
          <Tools />
        </header>
        <section className="stage" key={step}>
          {setup && (
            <div className="progress">
              <span>Step {step + 1} of 4</span>
              <div>
                {[0, 1, 2, 3].map((i) => (
                  <i className={i <= step ? "lit" : ""} key={i} />
                ))}
              </div>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                if (setup) {
                  if (!state.ready || checks.some((check) => !check.ok)) {
                    await load();
                    return;
                  }
                  if (step < 3) {
                    go(step + 1);
                    return;
                  }
                  const created = await api<{ id: string }>("setup", {
                    name,
                    email,
                    password,
                    key,
                    workspace,
                    site,
                  });
                  if (domain || mcp) plan({ id: created.id, domain, mcp });
                  sessionStorage.removeItem("draft");
                } else if (join) {
                  await account("join", {
                    name,
                    email,
                    password,
                    code: location.hash.slice(6),
                  });
                  history.replaceState(null, "", "/");
                } else if (recover) {
                  await account(byMail ? "email/reset" : "recover", {
                    email,
                    password,
                    code: key,
                    ...(byMail && otp ? { otp } : {}),
                  });
                  note("Password updated. Sign in with your new password.");
                  mail(false);
                  setOtp("");
                  K("");
                  P("");
                  R(false);
                  return;
                } else
                  await account("login", {
                    email,
                    password,
                    otp: otp || undefined,
                  });
                await load();
              });
            }}
          >
            {setup ? (
              <>
                {step === 0 && (
                  <>
                    <h1>
                      Welcome to {state.brand || "Flow"}
                      <span>.</span>
                    </h1>
                    <p className="intro">
                      Let’s set up your workspace and create your first website.
                      It only takes a few steps.
                    </p>
                    <div className="system">
                      <h2>System check</h2>
                      {checks.map(({ icon: Icon, title, ok }) => (
                        <div className="check" key={title}>
                          <Icon />
                          {title}
                          <span className={ok ? "ok" : "bad"}>
                            {ok && <Check />}
                            {ok ? "Connected" : "Unavailable"}
                          </span>
                        </div>
                      ))}
                    </div>
                    {!state.database && (
                      <p role="alert">
                        The database needs pending migrations. Check deployment
                        logs and retry.
                      </p>
                    )}
                    {!state.ready && (
                      <p role="alert">
                        Your deployment needs a private setup key. Open Help for
                        instructions.
                      </p>
                    )}
                    {!state.storage && (
                      <p role="alert">
                        Connect your file storage in Cloudflare, then retry.
                      </p>
                    )}
                  </>
                )}
                {step === 1 && (
                  <>
                    <h1>Create your account</h1>
                    <p className="intro">
                      You’ll own this installation. Use the private setup key
                      you saved during deployment.
                    </p>
                    <label>
                      Setup key
                      <input
                        type="password"
                        autoComplete="off"
                        required
                        minLength={32}
                        maxLength={256}
                        value={key}
                        onChange={(e) => K(e.target.value)}
                      />
                    </label>
                    {credentials}
                  </>
                )}
                {step === 2 && (
                  <>
                    <h1>Your workspace</h1>
                    <p className="intro">
                      Keep related websites together. You can add more
                      workspaces later.
                    </p>
                    <label>
                      Workspace name
                      <input
                        value={workspace}
                        onChange={(e) => W(e.target.value)}
                        required
                        maxLength={80}
                        placeholder="Acme"
                      />
                    </label>
                    <SiteFields value={site} change={S} />
                    <fieldset>
                      <legend>Optional steps after setup</legend>
                      <label>
                        <input
                          type="checkbox"
                          checked={domain}
                          onChange={(e) => addDomain(e.target.checked)}
                        />{" "}
                        Plan a custom domain
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={mcp}
                          onChange={(e) => addMcp(e.target.checked)}
                        />{" "}
                        Connect an MCP client
                      </label>
                      <small>
                        Open the selected guides after setup. No domain changes
                        or access grants are made automatically.
                      </small>
                    </fieldset>
                  </>
                )}
                {step === 3 && (
                  <>
                    <h1>
                      Ready to create<span>?</span>
                    </h1>
                    <p className="intro">
                      Review your details. Your website starts as a private
                      draft.
                    </p>
                    <div className="system">
                      {Object.entries({
                        Administrator: email,
                        Workspace: workspace,
                        Website: site.name,
                        Type: site.kind,
                        Template: site.template,
                        Language: site.locale,
                        "Time zone": site.timezone,
                        ...(domain || mcp
                          ? {
                              "Next steps": [domain && "Domain", mcp && "MCP"]
                                .filter(Boolean)
                                .join(", "),
                            }
                          : {}),
                      }).map(([k, v]) => (
                        <div key={k} className="check">
                          {k}
                          <strong>{v}</strong>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <h1>
                  {join
                    ? "Join a website"
                    : recover
                      ? "Recover account"
                      : "Welcome back"}
                  <span>.</span>
                </h1>
                <p className="intro">
                  {join
                    ? "Create an account to accept this private invitation."
                    : recover
                      ? byMail
                        ? "Request a code for a verified address. Enter it with a new password and your authenticator code if enabled. Resetting ends existing sessions and invalidates recovery and integration keys."
                        : "Enter your single-use recovery code. This signs you out on every device, invalidates integration keys and removes passkeys and the authenticator."
                      : "Sign in to manage your websites."}
                </p>
                {credentials}
                {!join && (!recover || byMail) && (
                  <label>
                    Authenticator code (if enabled)
                    <input
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                    />
                  </label>
                )}
                {recover && (
                  <label>
                    {byMail ? "Email reset code" : "Recovery code"}
                    <input
                      required
                      type="password"
                      value={key}
                      onChange={(e) => K(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            {!setup && state.challengeKey && (
              <Challenge
                key={generation}
                sitekey={state.challengeKey}
                change={prove}
              />
            )}
            {byMail && (
              <button
                type="button"
                disabled={
                  busy || !email || (!!state.challengeKey && !challenge)
                }
                onClick={() =>
                  run(async () => {
                    await account("email/request", { email });
                    note(
                      "If this address is verified, check your inbox for a code. It expires in 15 minutes.",
                    );
                  })
                }
              >
                Send reset code
              </button>
            )}
            {notice && <p role="status">{notice}</p>}
            {invited && !recover && (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => {
                  signIn(!existing);
                  P("");
                  setOtp("");
                }}
              >
                {existing
                  ? "Create a new account"
                  : "Sign in with an existing account"}
              </button>
            )}
            {error}
            <div className="actions">
              {setup && step > 0 && (
                <button
                  disabled={busy}
                  type="button"
                  onClick={() => go(step - 1)}
                >
                  <ArrowLeft />
                  Back
                </button>
              )}
              <Submit
                busy={busy || (!setup && !!state.challengeKey && !challenge)}
              >
                {setup
                  ? !state.ready || checks.some((check) => !check.ok)
                    ? "Retry checks"
                    : [
                        "Get started",
                        "Continue",
                        "Review setup",
                        "Create workspace",
                      ][step]
                  : join
                    ? "Accept invitation"
                    : recover
                      ? "Reset password"
                      : "Sign in"}
              </Submit>
            </div>
            {!setup && !invited && !recover && state.federated && (
              <button
                type="button"
                disabled={busy || (!!state.challengeKey && !challenge)}
                onClick={() =>
                  run(async () => {
                    try {
                      const { url } = await api<{ url: string }>(
                        "oidc/start",
                        {},
                        challenge,
                      );
                      location.assign(url);
                    } catch (e) {
                      prove("");
                      renew((g) => g + 1);
                      throw e;
                    }
                  })
                }
              >
                Sign in with your organization
              </button>
            )}
            {!setup && !join && !recover && supported() && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await authenticate(otp);
                    await load();
                  })
                }
              >
                Sign in with a passkey
              </button>
            )}
            {!setup && !join && !recover && state.accountEmail && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  mail(true);
                  R(true);
                  K("");
                  P("");
                  note("");
                }}
              >
                Forgot password?
              </button>
            )}
            {!setup && !join && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  R(!recover);
                  mail(false);
                  note("");
                  K("");
                  P("");
                }}
              >
                {recover ? "Back to sign in" : "Use a recovery code"}
              </button>
            )}
          </form>
          {setup && step === 0 && (
            <div className="note">
              <LockKeyhole />
              Your data stays in your Cloudflare account
            </div>
          )}
        </section>
        <footer>
          <ShieldCheck /> Self-hosted on Cloudflare
        </footer>
      </div>
      <Landscape />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

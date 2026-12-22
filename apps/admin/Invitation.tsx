import { useEffect, useState } from "react";
import { Logo, api, useTask } from "./ui";
export function Invitation({ email }: { email: string }) {
  const [code] = useState(() => location.hash.slice(6));
  const [info, set] = useState<{
    name: string;
    role: string;
    expires: number;
  }>();
  const { run, busy, error } = useTask();
  useEffect(() => {
    void run(async () => set(await api("invitation", { code, accept: false })));
  }, [code]);
  return (
    <main className="access">
      <div className="left">
        <Logo />
        <section className="stage">
          <h1>Join a website</h1>
          <p>Signed in as {email}</p>
          {info && (
            <>
              <h2>{info.name}</h2>
              <p>Role · {info.role}</p>
              <p>Expires {new Date(info.expires).toLocaleString()}</p>
              <button
                type="button"
                disabled={busy}
                className="primary"
                onClick={() =>
                  run(async () => {
                    await api("invitation", { code, accept: true });
                    location.replace("/");
                  })
                }
              >
                Accept invitation
              </button>
            </>
          )}
          {error}
          <a href="/">Return to dashboard</a>
        </section>
      </div>
    </main>
  );
}

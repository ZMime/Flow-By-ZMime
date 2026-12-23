import { fail, type C } from "./service";
export async function checkChallenge(
  secret: string,
  value: string,
  host: string,
  send: typeof fetch = fetch,
  action = "flow_account",
) {
  if (!value || value.length > 2048) return false;
  const response = await send(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({ secret, response: value }),
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    },
  );
  if (!response.ok) return false;
  const result = (await response.json()) as {
    success?: boolean;
    hostname?: string;
    action?: string;
  };
  return (
    result.success === true &&
    result.hostname === host &&
    result.action === action
  );
}
export async function challenge(c: C) {
  if (!c.env.FLOW_TURNSTILE_KEY && !c.env.FLOW_TURNSTILE_SECRET) return;
  if (!c.env.FLOW_TURNSTILE_KEY || !c.env.FLOW_TURNSTILE_SECRET)
    fail(503, "Check both Turnstile settings.");
  const ok = await checkChallenge(
    c.env.FLOW_TURNSTILE_SECRET,
    c.req.header("X-Flow-Challenge") || "",
    new URL(c.req.url).hostname,
  ).catch(() => false);
  if (!ok) fail(403, "Complete a fresh security check and try again.");
}

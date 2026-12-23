import { digest } from "../../packages/auth";
import { element, type Contact } from "../../packages/engine";
import { render, escape } from "../../packages/engine/render";
import { checkChallenge } from "./challenge";
import type { Bindings } from "./service";

export function formKeys(env: Bindings) {
  const key = env.FLOW_FORM_TURNSTILE_KEY;
  const secret = env.FLOW_FORM_TURNSTILE_SECRET;
  return key && /^[a-zA-Z0-9_-]{1,100}$/.test(key) && secret?.trim()
    ? { key, secret }
    : null;
}
const formAction = (url: URL) => "form_" + digest(url.pathname).slice(0, 24);
export const formCSP =
  "default-src 'none'; script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

export function protectedForm(
  form: Contact,
  url: URL,
  id: string,
  key: string,
) {
  const block = { ...element("form"), id, form: { ...form, turnstile: false } };
  const base = url.origin + "/";
  const html = render(
    {
      kind: "page",
      title: "Contact form",
      slug: "",
      document: { schema: 1, description: "", noindex: true, blocks: [block] },
    },
    "en",
    base,
    base,
    [],
    undefined,
    undefined,
    new URL(".", url).href,
  );
  const widget =
    '<div class="cf-turnstile" data-sitekey="' +
    escape(key) +
    '" data-action="' +
    formAction(url) +
    '"></div><noscript>Enable JavaScript to complete the security check.</noscript>';
  return html
    .replace(
      "</head>",
      '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script></head>',
    )
    .replace('<button type="submit"', () => widget + '<button type="submit"')
    .replace("<h2>", "<h1>")
    .replace("</h2>", "</h1>");
}
export async function verifyForm(
  data: URLSearchParams,
  url: URL,
  secret: string,
  send: typeof fetch = fetch,
) {
  const tokens = data.getAll("cf-turnstile-response");
  data.delete("cf-turnstile-response");
  return (
    tokens.length === 1 &&
    (await checkChallenge(
      secret,
      tokens[0],
      url.hostname,
      send,
      formAction(url),
    ).catch(() => false))
  );
}

import { mediaOrigin } from "../../packages/core/importMedia";
self.onmessage = async (
  event: MessageEvent<{ site: string; active: string }>,
) => {
  try {
    const origin = mediaOrigin(
      new URL(self.location.href).searchParams.get("source") || "",
    );
    if (!origin) throw Error();
    const nonce = crypto.randomUUID();
    const response = await fetch(
      origin + "/.well-known/flow-route?nonce=" + nonce,
      {
        method: "HEAD",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    const input = JSON.stringify([
      origin,
      event.data.site,
      event.data.active,
      nonce,
    ]);
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(input),
    );
    const expected = Array.from(new Uint8Array(hash), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    if (response.status !== 204) throw Error();
    self.postMessage(
      response.headers.get("X-Flow-Route") === expected
        ? "matched"
        : "different",
    );
  } catch {
    self.postMessage("unavailable");
  }
};

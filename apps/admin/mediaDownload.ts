import { readRemoteImage } from "../../packages/core/importMedia";
self.onmessage = async (event: MessageEvent<string>) => {
  try {
    const origin = new URL(self.location.href).searchParams.get("source") || "";
    const file = await readRemoteImage(event.data, origin);
    self.postMessage({ file });
  } catch {
    self.postMessage({ error: true });
  }
};

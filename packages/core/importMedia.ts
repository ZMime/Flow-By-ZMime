// Only canonical upload URLs may enter the import worker or its CSP.
export function mediaOrigin(value: string) {
  if (
    value.length > 261 ||
    !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
      value,
    ) ||
    /\.(localhost|local|internal|home|lan|invalid|onion)$/.test(value)
  )
    return;
  try {
    if (new URL(value).origin === value) return value;
  } catch {
    return;
  }
}
export function mediaURL(value: string) {
  if (value.length > 1024) return;
  try {
    const url = new URL(value);
    if (
      !mediaOrigin(url.origin) ||
      value !== url.origin + url.pathname ||
      !/^\/(?:[\w-]+\/)*wp-content\/uploads\/(?:[\w-]+\/)*[\w-][\w.-]{0,149}\.(png|jpe?g|webp|avif)$/i.test(
        url.pathname,
      )
    )
      return;
    return url;
  } catch {
    return;
  }
}
export async function readRemoteImage(src: string, origin: string) {
  const url = mediaURL(src);
  if (!url || url.origin !== origin) throw Error("Unsupported image URL.");
  const response = await fetch(url, {
    mode: "cors",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const type = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  const max = 10000000;
  if (
    !response.ok ||
    !response.body ||
    !type ||
    !/^image\/(png|jpeg|webp|avif)$/.test(type) ||
    Number(response.headers.get("content-length")) > max
  ) {
    await response.body?.cancel();
    throw Error("Use a PNG, JPEG, WebP or AVIF file up to 10 MB.");
  }
  const reader = response.body.getReader();
  const parts: BlobPart[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw Error("Image exceeds 10 MB.");
    }
    parts.push(new Uint8Array(value));
  }
  if (!size) throw Error("Empty image.");
  return new File(parts, url.pathname.split("/").pop()!, { type });
}

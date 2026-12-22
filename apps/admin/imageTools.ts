// Rebuild only simple geometry. No stylesheets, links, animation, text or external resources.
export async function rasterSource(file: Blob) {
  if (file.type !== "image/svg+xml") return createImageBitmap(file);
  const reject = () => {
    throw Error(
      "Use a simple SVG with a viewBox, solid colors and paths or geometric shapes.",
    );
  };
  if (file.size > 150000) reject();
  const source = await file.text();
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(source)) reject();
  const doc = new DOMParser().parseFromString(source, "image/svg+xml");
  const ns = "http://www.w3.org/2000/svg",
    root = doc.documentElement;
  if (
    root.localName !== "svg" ||
    root.namespaceURI !== ns ||
    doc.querySelectorAll("*").length > 500
  )
    reject();
  const box = (root.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[ ,]+/)
    .map(Number);
  if (
    box.length !== 4 ||
    !box.every(Number.isFinite) ||
    box[2] <= 0 ||
    box[3] <= 0
  )
    reject();
  function rebuild(node: Element, depth: number): Element {
    if (
      depth > 12 ||
      node.namespaceURI !== ns ||
      (depth &&
        !/^(g|path|rect|circle|ellipse|polygon|polyline|line)$/.test(
          node.localName,
        ))
    )
      reject();
    const clean = document.createElementNS(ns, node.localName);
    for (const attr of Array.from(node.attributes)) {
      const { name, value } = attr;
      if (depth === 0 && ["xmlns", "width", "height", "viewBox"].includes(name))
        continue;
      if (/^(fill|stroke)$/.test(name)) {
        if (!/^(#[a-f0-9]{3,8}|[a-z]+)$/i.test(value)) reject();
      } else if (
        !/^(x|y|x1|y1|x2|y2|cx|cy|width|height|rx|ry|r|d|points|opacity|stroke-width)$/.test(
          name,
        ) ||
        !/^[0-9eE., +\-MmLlHhVvCcSsQqTtAaZz\s]+$/.test(value)
      )
        reject();
      clean.setAttribute(name, value);
    }
    for (const child of Array.from(node.children))
      clean.appendChild(rebuild(child, depth + 1));
    return clean;
  }
  const clean = rebuild(root, 0),
    ratio = Math.min(1, 1600 / Math.max(box[2], box[3]));
  clean.setAttribute("viewBox", box.join(" "));
  for (const [key, value] of [
    ["width", box[2]],
    ["height", box[3]],
  ] as const)
    clean.setAttribute(key, String(Math.max(1, Math.round(value * ratio))));
  const image = new Image();
  image.src = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clean)], {
      type: "image/svg+xml",
    }),
  );
  try {
    await image.decode();
    return await createImageBitmap(image);
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
export async function convertImage(
  url: string,
  width: number,
  format: string,
  quality: number,
) {
  const response = await fetch(url);
  if (!response.ok) throw Error("Image unavailable.");
  const image = await createImageBitmap(await response.blob());
  try {
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(image.width, width);
    canvas.height = Math.max(
      1,
      Math.round((image.height * canvas.width) / image.width),
    );
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/" + format, quality),
    );
    if (!blob || blob.type !== "image/" + format)
      throw Error(
        "This browser cannot encode " +
          format.toUpperCase() +
          ". Choose another format.",
      );
    return blob;
  } finally {
    image.close();
  }
}

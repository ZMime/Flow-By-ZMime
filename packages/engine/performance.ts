// Scan the compiler's escaped, quoted output only. JSON-LD is data, not executable JS.
export function inspectOutput(html: string, base: string) {
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  let css = 0,
    javascript = 0,
    blocking = 0,
    externalScripts = 0,
    thirdPartyScripts = 0,
    unstable = 0,
    elements = 0;
  const markup = html.replace(
    /<(style|script)\b([^>]*)>([\s\S]*?)<\/\1>/g,
    (_, tag: string, attrs: string, body: string) => {
      elements++;
      if (tag === "style") css += bytes(body);
      else if (!attrs.includes('type="application/ld+json"')) {
        javascript += bytes(body);
        const source = attrs.match(/\ssrc="([^"]*)"/)?.[1];
        if (source) {
          const site = new URL(base);
          const target = URL.canParse(source, site)
            ? new URL(source, site)
            : null;
          if (target?.origin !== site.origin) thirdPartyScripts++;
          externalScripts++;
          if (
            !/\s(?:async|defer)\b/.test(attrs) &&
            !attrs.includes('type="module"')
          )
            blocking++;
        }
      }
      return "";
    },
  );
  for (const [token, tag] of markup.matchAll(/<([a-z][a-z0-9]*)\b[^>]*>/g)) {
    elements++;
    const inline = token.match(/\sstyle="([^"]*)"/);
    if (inline) css += bytes(inline[1]);
    if (tag === "link" && token.includes('rel="stylesheet"')) blocking++;
    if (
      (tag === "img" || tag === "video") &&
      (!/\swidth="\d+"/.test(token) || !/\sheight="\d+"/.test(token))
    )
      unstable++;
  }
  const issues: string[] = [];
  if (javascript > 10000) issues.push("Reduce initial JavaScript below 10 KB.");
  if (css > 30000)
    issues.push("Review repeated styles and effects above 30 KB.");
  if (elements > 800)
    issues.push("Simplify the page or paginate lists over 800 elements.");
  if (blocking) issues.push("Review render-blocking scripts and stylesheets.");
  if (thirdPartyScripts) issues.push("Review third-party script dependencies.");
  if (unstable)
    issues.push("Reserve space for media without intrinsic dimensions.");
  return {
    css,
    javascript,
    blocking,
    externalScripts,
    thirdPartyScripts,
    unstable,
    elements,
    issues,
  };
}

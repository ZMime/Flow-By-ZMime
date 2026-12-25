import {
  challenge as domainChallenge,
  checkControl,
} from "../../packages/core/domainProof";
import { monitor } from "../../packages/core/cloudflare";
import { draftSearchAudit } from "./searchAudit";
import { policy, changePolicy } from "./guard";
import { inspectOutput } from "../../packages/engine/performance";
import { clipResponse } from "./clips";
import { readPath, pagePath } from "../../packages/engine/paths";
import { passwordForm, protectedPages, unlock } from "./pageAccess";
import { settings } from "./providers";
import { checkResources, resourceHeaders } from "./resources";
import { host as domainName } from "./routing";
import {
  domainMap,
  reviewMap,
  siteURL,
  aliasTarget,
  redirectsAlias,
  domainStatus,
} from "./domains";
import {
  hashBytes,
  checkedRoutes,
  prefix,
  pointer,
  setLive,
  exportRelease,
  compareRelease,
  verifyRelease,
  cancelSchedule,
  type Manifest,
} from "./releases";
import { checkLinks, designFor, getRecords } from "./design";
import { queueRelease } from "./releaseEvents";
import { extensionsFor } from "./extensions";
import {
  extensionIssues,
  publicationIssues,
} from "../../packages/sdk/extensions";
import {
  blogIndex,
  archiveHTML,
  archivePath,
  archiveCount,
  archivePattern,
} from "../../packages/engine/blog";
import { digest } from "../../packages/auth";
import {
  feed,
  redirects,
  siteIssues,
  canonicalIssues,
  primaryPage,
  contrastIssues,
  type Redirect,
} from "../../packages/engine/seo";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import {
  access,
  audit,
  fail,
  login,
  throttle,
  query,
  type App,
  type C,
} from "./service";
import { decode } from "./content";
import {
  resolveSiteDocument,
  type Landmarks,
} from "../../packages/engine/design";
import { measure } from "./analytics";
import { formKeys } from "./formChallenge";
import { receive } from "./forms";
import {
  formReady,
  faqEntries,
  audit as inspect,
  accessibilityIssues,
  type Asset,
  type Page,
} from "../../packages/engine";
import { optedIn, preferences } from "./preferences";
import {
  escape,
  render,
  privacyNotice,
  staticEmbed,
} from "../../packages/engine/render";
import type { Site } from "../../packages/core";

export const publishing = new Hono<App>();
const root = (site: string) => "sites/" + site + "/";
const uuid = z.uuid();
type Active = {
  consent?: boolean;
  id: string | null;
  origin: string;
  routes?: Redirect[];
};
export async function active(c: C, site: string) {
  const obj = await c.env.BUCKET.get(pointer(site));
  return { value: obj ? await obj.json<Active>() : null, etag: obj?.etag };
}
export async function publicRoute(c: C) {
  const started = Date.now();
  const url = new URL(c.req.url);
  const map = domainMap(c);
  const mapped = Object.entries(map).find(([key]) => key === url.host)?.[1];
  const match = url.pathname.match(/^\/s\/([a-f0-9-]{36})\/(.*)$/);
  if (!mapped && !match) return null;
  const id = mapped ?? match![1],
    path = readPath(mapped ? url.pathname.slice(1) : match![2]);
  if (path === null) return c.notFound();
  if (
    !uuid.safeParse(id).success ||
    !["GET", "HEAD", "POST"].includes(c.req.method)
  )
    return c.notFound();
  const modes = reviewMap(c, map);
  const review = mapped
    ? modes[url.host]
    : Object.keys(modes).some((h) => map[h] === id);
  if (
    review &&
    (c.req.method === "POST" ||
      path.startsWith("_submit/") ||
      path === "_preferences" ||
      path.endsWith(".xml"))
  )
    return c.notFound();
  const { value } = await active(c, id);
  if (!value?.id || (!mapped && value.origin !== url.origin))
    return c.notFound();
  if (mapped && path === ".well-known/flow-route") {
    const nonce = url.searchParams.get("nonce");
    if (
      c.req.method !== "HEAD" ||
      !uuid.safeParse(nonce).success ||
      c.req.header("Origin") !== value.origin
    )
      return c.notFound();
    c.header("Access-Control-Allow-Origin", value.origin);
    c.header("Access-Control-Expose-Headers", "X-Flow-Route");
    c.header("Vary", "Origin");
    c.header("Cache-Control", "no-store");
    c.header(
      "X-Flow-Route",
      digest(JSON.stringify([url.origin, id, value.id, nonce])),
    );
    return c.body(null, 204);
  }
  if (review && path === "robots.txt")
    return new Response(
      c.req.method === "HEAD" ? null : "User-agent: *\nDisallow: /\n",
      {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  if (value.consent && path === "_preferences")
    return preferences(c, id, mapped ? "/" : "/s/" + id + "/");
  const canMeasure = !review && (!value.consent || optedIn(c, id));
  if (c.req.method === "POST" || path.startsWith("_submit/")) {
    const parts = path.split("/");
    if (
      parts[0] === "_unlock" &&
      parts.length === 3 &&
      parts[1] === value.id &&
      uuid.safeParse(parts[2]).success
    )
      return unlock(c, id, value.id, parts[2]);
    if (
      parts.length !== 4 ||
      parts[0] !== "_submit" ||
      !parts.slice(1).every((id) => uuid.safeParse(id).success)
    )
      return c.notFound();
    if (parts[1] !== value.id)
      return c.text(
        "This form has changed. Refresh the page and try again.",
        409,
      );
    return receive(
      c,
      id,
      value.id,
      parts[2],
      parts[3],
      canMeasure,
      !!mapped && url.protocol === "https:" && url.origin !== value.origin,
    );
  }
  const target = review
    ? undefined
    : aliasTarget(map, url, c.env.FLOW_ALIAS_REDIRECTS);
  const redirect = value.routes?.find((r) => r.from === path);
  if (redirect) {
    const destination = new URL(target ?? url.origin);
    destination.pathname = (mapped ? "/" : "/s/" + id + "/") + redirect.to;
    destination.search = url.search;
    return c.redirect(destination.href, redirect.status);
  }
  if (target) return c.redirect(target, 308);
  const dir = prefix(id, value.id);
  const resource =
    /^_files\/[a-f0-9]{64}\.(pdf|txt|woff2|mp4|wav|webp|avif)$/.test(path);
  const png = /^_media\/[0-9a-f]{64}$/.test(path);
  const xml =
      /^sitemap-[a-z]{2}(-[A-Z]{2})?\.xml$/.test(path) ||
      path === "sitemap-index.xml" ||
      path === "sitemap.xml" ||
      path === "feed.xml",
    txt = path === "robots.txt";
  if (
    !archivePattern.test(path) &&
    !resource &&
    !png &&
    !xml &&
    !txt &&
    !pagePath.safeParse(path).success
  )
    return c.notFound();
  const file =
    resource || png || xml || txt
      ? path
      : "pages/" + (path || "_home") + ".html";
  const cache = (caches as CacheStorage & { default: Cache }).default;
  const key = new Request(url.origin + "/_flow_cache/" + dir + file);
  const hit = await cache.match(key).catch(() => undefined);
  let response = hit;
  if (!response) {
    const obj = await c.env.BUCKET.get(dir + file);
    if (!obj) {
      if (resource || png || xml || txt || path.startsWith("_"))
        return c.notFound();
      const fallback = await c.env.BUCKET.get(dir + "pages/_missing.html");
      if (!fallback) return c.notFound();
      return new Response(c.req.method === "HEAD" ? null : fallback.body, {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
          "X-Robots-Tag": "noindex",
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy":
            "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src https: http:; font-src https: http:; media-src https: http:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        },
      });
    }
    response = new Response(obj.body, {
      headers: {
        "Content-Type": png
          ? "image/png"
          : xml
            ? "application/xml; charset=utf-8"
            : txt
              ? "text/plain; charset=utf-8"
              : "text/html; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          obj.customMetadata?.forms === "yes"
            ? "sandbox allow-forms allow-downloads; font-src https: http:; media-src https: http:; default-src 'none'; img-src https: http:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action " +
              new URL(obj.customMetadata.base).origin
            : "sandbox allow-downloads; font-src https: http:; media-src https: http:; default-src 'none'; img-src https: http:; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        ...(resource ? resourceHeaders(path.slice(7), true) : {}),
        "Referrer-Policy": "no-referrer",
      },
    });
    c.executionCtx.waitUntil(cache.put(key, response.clone()).catch(() => {}));
  }
  if (canMeasure && c.req.method === "GET" && !resource && !png && !xml && !txt)
    measure(c, id, path, started);
  const headers = new Headers(response.headers);
  headers.set(
    "Cache-Control",
    png || resource ? "public, max-age=31536000, immutable" : "no-cache",
  );
  if (review) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
    headers.set("Cache-Control", "private, no-store");
    if (!resource && !png)
      headers.set(
        "Content-Security-Policy",
        "sandbox allow-downloads; default-src 'none'; style-src 'unsafe-inline'; img-src https: http:; font-src https: http:; media-src https: http:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      );
  }
  // The immutable release prefix includes both site and release IDs.
  // Check existence first so wildcard validators never turn a 404 into a 304.
  if (!review && !resource && !png) {
    const tag = '"' + digest(dir + file) + '"';
    headers.set("ETag", "W/" + tag);
    const condition = c.req.header("If-None-Match")?.trim();
    if (
      condition === "*" ||
      condition
        ?.split(",")
        .some((item) => item.trim().replace(/^W\//, "") === tag)
    ) {
      // A cloned stream's cancellation can wait for the cache branch.
      // Initiate cancellation without delaying the response or cache write.
      void response.body?.cancel().catch(() => {});
      headers.delete("Content-Length");
      return new Response(null, { status: 304, headers });
    }
  }
  if (
    resource &&
    (path.endsWith(".mp4") || path.endsWith(".wav")) &&
    c.req.method === "GET"
  )
    return clipResponse(
      new Uint8Array(await response.arrayBuffer()),
      headers,
      c.req.header("Range"),
    );
  return new Response(c.req.method === "HEAD" ? null : response.body, {
    headers,
  });
}
export async function snapshot(
  c: C,
  s: Site,
  release: string = crypto.randomUUID(),
  selected?: string,
  previewBase?: string,
) {
  let baseline: { id: string; manifest: Manifest } | undefined;
  if (selected) {
    const { value } = await active(c, s.id);
    if (!value?.id)
      fail(409, "Publish the whole site once before selecting a single draft.");
    const entry = await query(
      c,
      "SELECT manifest FROM release_contents WHERE site=? AND release=?",
      s.id,
      value.id,
    ).first<{ manifest: string }>();
    if (!entry) fail(409, "Live revision history unavailable.");
    baseline = { id: value.id, manifest: JSON.parse(entry.manifest) };
    if (!baseline.manifest.shared)
      fail(409, "Publish a full release to enable individual page updates.");
  }
  // Other pages come exclusively from the live manifest, including drafts since archived.
  const pageRows = baseline
    ? (
        await query(
          c,
          `SELECT v.page AS id,v.title,p.kind,v.slug,v.document,v.version,0 AS archived,v.created AS updated
FROM json_each(?) j JOIN page_versions v ON v.site=? AND v.page=json_extract(j.value,'$.id') AND v.version=json_extract(j.value,'$.version')
JOIN pages p ON p.site=v.site AND p.id=v.page WHERE v.page<>?
UNION ALL SELECT id,title,kind,slug,document,version,archived,updated FROM pages WHERE site=? AND id=? AND archived=0 ORDER BY slug`,
          JSON.stringify(baseline.manifest.pages),
          s.id,
          selected,
          s.id,
          selected,
        ).all<Parameters<typeof decode>[0]>()
      ).results
    : (
        await query(
          c,
          "SELECT id,title,kind,slug,document,version,archived,updated FROM pages WHERE site=? AND archived=0 ORDER BY slug LIMIT 26",
          s.id,
        ).all<Parameters<typeof decode>[0]>()
      ).results;
  if (baseline) {
    if (!pageRows.some((p) => p.id === selected))
      fail(404, "Select an active page or post.");
    if (
      pageRows.length !==
      1 + baseline.manifest.pages.filter((p) => p.id !== selected).length
    )
      fail(409, "Missing live page history. Review the full website.");
    if (new Set(pageRows.map((p) => p.slug)).size !== pageRows.length)
      fail(409, "A live page already uses this address.");
  }
  if (!pageRows.length || pageRows[0].slug !== "")
    fail(409, "Create a home page with an empty path first.");
  if (pageRows.length > 25)
    fail(400, "Publish up to 25 pages per site in this preview.");
  const pages = pageRows.map(decode);
  const protectedIds = await protectedPages(c.env, s.id);
  const locked = pages
    .filter((p) => protectedIds.has(p.id))
    .map((p) => p.id)
    .sort();
  for (const p of pages)
    if (protectedIds.has(p.id)) {
      p.document.noindex = true;
      if (!protectedIds.get(p.id)?.ready && !previewBase)
        fail(
          409,
          "Set a new page password for " + p.title + " before publishing.",
        );
    }
  const errorPages = pages.filter((p) => p.document.notFound);
  if (errorPages.length > 1)
    fail(409, "Choose just one custom 404 page for this site.");
  const missing = errorPages[0];
  if (missing) {
    if (missing.kind !== "page" || !missing.slug || locked.includes(missing.id))
      fail(400, "Choose a public page other than Home for the 404 response.");
    missing.document.noindex = true;
  }
  const invalidCanonical = canonicalIssues(pages);
  if (invalidCanonical.length) fail(400, invalidCanonical.join(" "));
  const directory = pages
    .filter((p) => !locked.includes(p.id) && !p.document.notFound)
    .map(({ slug, title }) => ({ slug, title }));
  const language = (p: Page) => p.document.language ?? s.locale;
  const languages = new Set(pages.map(language));
  const group = (p: Page) =>
    p.document.translationKey
      ? pages.filter(
          (x) =>
            x.kind === p.kind &&
            x.document.translationKey === p.document.translationKey,
        )
      : [];
  for (const p of pages) {
    const variants = group(p);
    if (!variants.length) continue;
    const codes = new Set(variants.map(language));
    if (codes.size !== variants.length)
      fail(
        409,
        "Duplicate language in translation group " + p.document.translationKey,
      );
    if (!codes.has(s.locale))
      fail(
        409,
        "Add a " + s.locale + " fallback to group " + p.document.translationKey,
      );
  }
  let routes: Redirect[];
  try {
    routes = redirects(pages);
  } catch (e) {
    fail(400, (e as Error).message);
  }
  const assets = (
    await query(
      c,
      "SELECT id,name,width,height,bytes FROM assets WHERE site=?",
      s.id,
    ).all<Asset>()
  ).results;
  const design = await designFor(c, s.id);
  const plugins = await extensionsFor(c, s.id);
  const landmarks = new Map<string, Landmarks>();
  for (const p of pages) {
    try {
      const expanded = resolveSiteDocument(p.document, design.data);
      p.document = expanded.document;
      landmarks.set(p.id, expanded.landmarks);
    } catch {
      fail(400, "Check linked components and page size on " + p.title);
    }
  }
  const blocks = pages.flatMap((p) => p.document.blocks);
  const consent = blocks.some((b) => b.tag === "consent");
  if (missing?.document.blocks.some((b) => b.form))
    fail(400, "Remove forms from the custom 404 page.");
  for (const page of pages)
    for (const slider of page.document.blocks.filter(
      (b) => b.widget === "slider",
    )) {
      const pair = page.document.blocks.filter((b) => b.parent === slider.id);
      if (
        pair.length !== 2 ||
        pair.some((b) => b.tag !== "img" || !b.image || !b.text.trim())
      )
        fail(
          400,
          "Add exactly two images with descriptions to each comparison slider.",
        );
    }
  const forms = blocks.filter((b) => b.form);
  for (const b of forms)
    if (
      b.form?.redirect !== undefined &&
      !pages.some((p) => p.slug === b.form?.redirect)
    )
      fail(400, "Choose an active page for the form redirect.");
  if (forms.length > 10) fail(400, "Use at most ten forms per site.");
  if (forms.some((b) => !formReady(b.form!)))
    fail(
      400,
      "Complete form settings and use distinct field names and choices before publishing.",
    );
  await checkLinks(c, s.id, blocks, design.data);
  const resources = await checkResources(c, s.id, blocks);
  const downloads = new Set<string>();
  const records = await getRecords(c, s.id, blocks);
  const clipSizes = new Map(
    (
      await query(
        c,
        "SELECT id,length(data) bytes FROM site_resources WHERE site=? AND (id LIKE '%.mp4' OR id LIKE '%.wav')",
        s.id,
      ).all<{ id: string; bytes: number }>()
    ).results.map((r) => [r.id, r.bytes]),
  );
  const guard = await policy(c.env, s.id);
  const weights: {
    diagnostics: ReturnType<typeof inspectOutput> & { accessibility: number };
    page: string;
    slug: string;
    html: number;
    images: number;
    fonts: number;
    clips: number;
    total: number;
    overBudget: boolean;
    recommendation: string;
  }[] = [];
  let verification: string | undefined;
  try {
    verification = settings(c.env.FLOW_REPORT_PROVIDERS, s.id).verification;
  } catch {
    fail(409, "Check site reporting settings before publishing.");
  }
  const blog = blogIndex(pages.filter(primaryPage));
  const media = new Set<string>();
  const challenge = forms.some((b) => b.form?.turnstile);
  const challengeBlocked =
    challenge &&
    (!formKeys(c.env) ||
      new URL(siteURL(c, s.id)).origin === new URL(c.req.url).origin);
  const base = previewBase ?? siteURL(c, s.id),
    checks = pages.flatMap((p) => publicationIssues(plugins, p)),
    warnings: string[] = [
      ...siteIssues(pages),
      ...(challengeBlocked
        ? [
            "Release blocked. Configure a separate website domain and both public form Turnstile keys.",
          ]
        : challenge
          ? ["Protected forms load Cloudflare Turnstile on a separate page."]
          : []),
      ...(consent ? ["Site-wide analytics require visitor permission."] : []),
      ...pages
        .filter((p) => locked.includes(p.id))
        .map((p) => p.title + " · Password required"),
      ...checks.map(
        (check) => (check.blocking ? "Release blocked · " : "") + check.message,
      ),
    ],
    files = new Map<string, string>();
  let bytes = 0;
  const add = (name: string, value: string) => {
    const size = new TextEncoder().encode(value).length;
    if (bytes + size > 7500000)
      fail(400, "Generated pages exceed the 7.5 MB preview budget.");
    files.set(name, value);
    bytes += size;
  };
  for (const p of pages) {
    for (const block of p.document.blocks) {
      if (block.tag === "embed" && staticEmbed(block.text) === null)
        fail(400, "Check the static HTML embed on " + p.title + ".");
      if (
        block.tag === "button" &&
        (!block.text.trim() ||
          !p.document.blocks.some((child) => child.parent === block.id))
      )
        fail(
          400,
          "Give the popover button a name and content on " + p.title + ".",
        );
      if (block.tag === "collection" && !block.binding)
        fail(400, "Select a collection on " + p.title + " before publishing.");
      if (
        ["video", "audio"].includes(block.tag) &&
        (!block.clip || !block.text.trim())
      )
        fail(
          400,
          "Choose a clip and add a descriptive name on " + p.title + ".",
        );
      if (
        block.cells &&
        (!block.text.trim() || block.cells[0].some((cell) => !cell.trim()))
      )
        fail(
          400,
          "Add a table caption and name every column on " + p.title + ".",
        );
      if (["ol", "ul"].includes(block.tag) && !block.text.trim())
        fail(400, "Add at least one list item on " + p.title + ".");
      if (block.tag === "img") {
        if (!block.image || !assets.some((a) => a.id === block.image))
          fail(
            400,
            "Choose a valid image on " + p.title + " before publishing.",
          );
        media.add(block.image);
        if (block.smallImage) {
          const small = assets.find((a) => a.id === block.smallImage),
            full = assets.find((a) => a.id === block.image)!;
          if (
            !small ||
            (!block.mobileCrop &&
              (small.width >= full.width ||
                Math.abs(
                  small.height - (full.height * small.width) / full.width,
                ) > 1))
          )
            fail(
              400,
              "Choose a narrower image with matching proportions on " + p.title,
            );
          media.add(block.smallImage);
        }
      }
      if (
        block.tag === "a" &&
        !block.download &&
        !pages.some((x) => x.slug === (block.href || ""))
      )
        warnings.push(
          p.title + " · Link to missing page /" + (block.href || ""),
        );
    }
    const contrast = contrastIssues(p, design.data);
    const findings = inspect(p);
    warnings.push(
      ...extensionIssues(plugins, p),
      ...[...findings, ...contrast].map((issue) => p.title + " · " + issue),
    );
    const variants = group(p);
    if (variants.length && language(p) === s.locale) {
      const missing = [...languages].filter(
        (code) => !variants.some((x) => language(x) === code),
      );
      if (missing.length)
        warnings.push(
          p.title + " · Missing translations · " + missing.join(", "),
        );
    }
    const search = p.document.search;
    if (search?.icon) media.add(search.icon);
    if (search?.icon && !assets.some((a) => a.id === search.icon))
      fail(400, "Choose a site image for the favicon.");
    if (
      p.kind === "page" &&
      search?.schema === "Event" &&
      (!search.date || !search.venue)
    )
      fail(400, "Add an event date and venue for " + p.title + ".");
    if (
      p.kind === "page" &&
      search?.schema === "FAQPage" &&
      !faqEntries(p.document.blocks).length
    )
      fail(400, "Add FAQ questions with paragraph answers to " + p.title + ".");
    const cover = p.kind === "post" ? p.document.article?.featured : undefined;
    if (cover) {
      if (!assets.some((a) => a.id === cover))
        fail(400, "Choose a valid featured image.");
      media.add(cover);
    }
    if (
      locked.includes(p.id) &&
      !previewBase &&
      (cover ||
        p.document.blocks.some(
          (b) =>
            b.image ||
            b.smallImage ||
            b.fontFile ||
            b.download ||
            b.clip ||
            b.form,
        ))
    )
      fail(
        400,
        "Protected pages support text and layout only. Remove media, fonts, downloads and forms from " +
          p.title +
          ".",
      );
    const recordFiles = new Set<string>();
    const preferenceURL =
      consent && !previewBase
        ? base + "_preferences?page=" + encodeURIComponent(p.slug)
        : undefined;
    let html = render(
      { title: p.title, slug: p.slug, kind: p.kind, document: p.document },
      s.locale,
      base,
      base + "_media/",
      assets,
      undefined,
      {
        library: design.data,
        records,
        recordFiles,
        directory,
        preferences: preferenceURL,
        landmarks: landmarks.get(p.id),
      },
      previewBase ? undefined : base + "_submit/" + release + "/" + p.id + "/",
      variants,
      blog,
    );
    if (locked.includes(p.id) && !previewBase && recordFiles.size)
      fail(400, "Remove linked collection media from protected pages.");
    for (const key of recordFiles)
      if (key.includes(".")) downloads.add(key);
      else media.add(key);
    if (!p.slug && verification)
      html = html.replace(
        "</head>",
        '<meta name="google-site-verification" content="' +
          verification +
          '"></head>',
      );
    if (consent && !p.document.blocks.some((b) => b.tag === "consent"))
      html = html.replace("</main>", privacyNotice(preferenceURL) + "</main>");
    const htmlBytes = new TextEncoder().encode(html).length;
    const fonts = resources
      .filter((x) => p.document.blocks.some((b) => b.fontFile === x.id))
      .reduce((n, x) => n + x.bytes, 0);
    const clips = [...recordFiles].reduce(
      (n, key) => n + (clipSizes.get(key) ?? 0),
      0,
    );
    const pageBytes =
      clips +
      fonts +
      resources
        .filter((x) => p.document.blocks.some((b) => b.modernImage === x.id))
        .reduce((n, x) => n + x.bytes, 0) +
      htmlBytes +
      assets
        .filter(
          (a) =>
            recordFiles.has(a.id) ||
            a.id === cover ||
            a.id === search?.icon ||
            p.document.blocks.some(
              (b) => b.image === a.id || b.smallImage === a.id,
            ),
        )
        .reduce((sum, a) => sum + a.bytes, 0);
    const images = pageBytes - htmlBytes - fonts - clips;
    const diagnostics = {
      ...inspectOutput(html, base),
      accessibility: contrast.length + accessibilityIssues(p).length,
    };
    warnings.push(
      ...diagnostics.issues.map((issue) => p.title + " · " + issue),
    );
    weights.push({
      diagnostics,
      page: p.id,
      slug: p.slug,
      html: htmlBytes,
      images,
      fonts,
      clips,
      total: pageBytes,
      overBudget: pageBytes > guard.budget,
      recommendation:
        pageBytes <= guard.budget
          ? "Within the static byte budget."
          : clips > 0 && clips >= images && clips >= htmlBytes
            ? "Shorten clips or reduce their resolution."
            : images >= htmlBytes
              ? "Resize large images or remove unused placements."
              : "Reduce repeated sections or collection items.",
    });
    if (pageBytes > guard.budget)
      warnings.push(
        p.title +
          " · Page exceeds the workspace budget of " +
          guard.budget +
          " bytes.",
      );
    if (locked.includes(p.id) && !previewBase) {
      add("private/" + p.id + ".html", html);
      html = passwordForm(base + "_unlock/" + release + "/" + p.id);
    }
    if (p === missing) add("pages/_missing.html", html);
    add("pages/" + (p.slug || "_home") + ".html", html);
  }
  for (let n = 1; n <= archiveCount(blog); n++)
    add(
      "pages/" + archivePath(n) + ".html",
      archiveHTML(blog, base, s.locale, s.name, escape, n).replace(
        "</main></body>",
        (consent
          ? privacyNotice(previewBase ? undefined : base + "_preferences?page=")
          : "") + "</main></body>",
      ),
    );
  add("feed.xml", feed(s.name, base, pages));
  if (media.size > 12)
    fail(400, "Use up to 12 distinct images per release in this preview.");
  for (const id of media) bytes += assets.find((a) => a.id === id)!.bytes;
  const sitemap = (entries: Page[]) =>
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    entries
      .filter((p) => !p.document.noindex && primaryPage(p))
      .map((p) => "<url><loc>" + escape(base + p.slug) + "</loc></url>")
      .join("") +
    "</urlset>";
  add("sitemap.xml", sitemap(pages));
  if (languages.size > 1)
    for (const code of languages) {
      const entries = pages.filter(
        (p) => language(p) === code && !p.document.noindex && primaryPage(p),
      );
      if (entries.length) add("sitemap-" + code + ".xml", sitemap(entries));
    }
  const maps = Array.from(files.keys()).filter((key) =>
    /^sitemap-[a-z]{2}(-[A-Z]{2})?\.xml$/.test(key),
  );
  if (!maps.length) maps.push("sitemap.xml");
  add(
    "sitemap-index.xml",
    '<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      maps
        .map(
          (path) => "<sitemap><loc>" + escape(base + path) + "</loc></sitemap>",
        )
        .join("") +
      "</sitemapindex>",
  );
  add(
    "robots.txt",
    "User-agent: *\nAllow: /\nSitemap: " +
      base +
      (languages.size > 1 ? "sitemap-index.xml\n" : "sitemap.xml\n"),
  );
  for (const file of await checkResources(c, s.id, [], downloads))
    if (!resources.some((r) => r.id === file.id)) resources.push(file);
  bytes += resources.reduce((n, x) => n + x.bytes, 0);
  if (bytes > 7500000) fail(400, "Release exceeds 7.5 MB.");
  const shared = digest(
    JSON.stringify([
      base,
      s.name,
      s.locale,
      ...(verification ? [verification] : []),
      design.version,
      Object.entries(records).sort(([a], [b]) => a.localeCompare(b)),
      plugins.version,
      ...(consent ? ["analytics-opt-in"] : []),
      ...(locked.length
        ? [locked.map((id) => [id, protectedIds.get(id)!.version])]
        : []),
    ]),
  );
  if (baseline && baseline.manifest.shared !== shared)
    fail(
      409,
      "Shared content, design or site settings changed. Review a full release.",
    );
  const peak = Math.max(
    0,
    ...weights.map((w) => w.total),
    ...Array.from(files, ([name, value]) =>
      name.startsWith("pages/_archive")
        ? new TextEncoder().encode(value).length
        : 0,
    ),
  );
  if (peak > guard.budget && weights.every((w) => !w.overBudget))
    warnings.push(
      "A generated archive exceeds the workspace page size budget.",
    );
  if (peak > guard.budget && guard.strict)
    warnings.push("Release blocked by the workspace page size budget.");
  return {
    consent,
    locked,
    shared,
    plugins,
    resources,
    pages,
    media,
    files,
    routes,
    report: {
      guard,
      peak,
      challengeHost: challenge ? new URL(base).host : undefined,
      challengeBlocked,
      blocked:
        challengeBlocked ||
        (guard.strict && peak > guard.budget) ||
        checks.some((check) => check.blocking),
      weights,
      base,
      bytes,
      warnings,
      versions: [
        ...pages.map((p) => p.id + ":" + p.version),
        digest(
          JSON.stringify([shared, baseline?.id, selected, guard, s.workspace]),
        ),
      ],
      count: pages.length,
    },
  };
}
async function recordPublicationIssue(
  c: C,
  site: Site,
  phase: "files" | "database" | "activation",
) {
  await audit(c, "publication.issue." + phase, site.workspace, site.id)
    .run()
    .catch(() => {});
}
async function activate(
  c: C,
  s: Site,
  id: string | null,
  expected: string | null,
  routes: Redirect[] = [],
) {
  const result = await setLive(
    c.env,
    new URL(c.req.url).origin,
    s.id,
    id,
    expected,
    routes,
  ).catch(async (error) => {
    if (error instanceof HTTPException && error.status < 500) throw error;
    await recordPublicationIssue(c, s, "activation");
    if (error instanceof HTTPException) throw error;
    fail(
      503,
      "Could not confirm activation. Check Releases and storage availability before retrying. Your saved drafts are unchanged.",
    );
  });
  if (!result)
    fail(
      409,
      "Another release changed the live site. Refresh before publishing again.",
    );
}
publishing.get("/releases/:release/export", exportRelease);
publishing.get("/releases/:release/compare", compareRelease);
publishing.get("/releases/:release/verify", verifyRelease);
publishing.post("/releases/:release/cancel", cancelSchedule);
async function domainRequest(c: C) {
  const s = await access(c, "manage");
  const host = domainName.safeParse(c.req.query("host")?.trim().toLowerCase());
  if (!host.success)
    fail(
      400,
      "Enter a hostname like www.example.com without a scheme, path or port.",
    );
  const name = host.data,
    map = domainMap(c);
  if (
    name === new URL(c.req.url).hostname ||
    name === c.env.FLOW_ADMIN_HOST?.toLowerCase() ||
    (map[name] && map[name] !== s.id)
  )
    fail(
      409,
      "This hostname is unavailable. Ask the installation owner to review existing mappings.",
    );
  const identity = {
    admin: new URL(c.req.url).hostname,
    site: s.id,
    host: name,
  };
  return { s, map, name, identity };
}
publishing.get("/domains/ownership", async (c) => {
  const { identity } = await domainRequest(c);
  if (
    identity.host.length > 234 ||
    identity.host.endsWith(".workers.dev") ||
    identity.host === "workers.dev"
  )
    fail(400, "Choose a custom hostname that can carry a TXT record.");
  await throttle(c, "domain-proof", 20);
  c.header("Cache-Control", "private, no-store");
  return c.json({ state: await checkControl(identity) });
});
publishing.get("/domains/plan", async (c) => {
  const { s, map, name, identity } = await domainRequest(c);
  const primary = Object.keys(map).find((h) => map[h] === s.id);
  const role =
    reviewMap(c, map)[name] ??
    (!primary || primary === name
      ? "primary"
      : redirectsAlias(primary, name, c.env.FLOW_ALIAS_REDIRECTS)
        ? "redirect"
        : "alias");
  return c.json({
    host: name,
    role,
    proof:
      name.length <= 234 &&
      !name.endsWith(".workers.dev") &&
      name !== "workers.dev"
        ? domainChallenge(identity)
        : null,
    configured: map[name] === s.id,
    entry: JSON.stringify({ [name]: s.id }),
  });
});
publishing.get("/domains/provider", async (c) => {
  const s = await access(c, "manage");
  const host = c.req.query("host") || "";
  if (
    domainMap(c)[host] !== s.id ||
    !(await query(
      c,
      "SELECT 1 FROM installations WHERE owner=?",
      login(c).id,
    ).first())
  )
    fail(404, "Domain unavailable or permission missing.");
  await throttle(c, "domain-provider", 20);
  return c.json(
    await monitor(c.env.FLOW_CLOUDFLARE_READ, (api) => api.inspect(host)),
  );
});
publishing.post("/domains/plans", async (c) => {
  const { s, name } = await domainRequest(c);
  z.strictObject({ confirm: z.literal(true) }).parse(await c.req.json());
  const id = crypto.randomUUID();
  const actor = login(c).id,
    now = Date.now();
  const [result] = await c.env.DB.batch([
    query(
      c,
      `INSERT INTO domains(site,host,id,created) SELECT ?,?,?,?
      WHERE (SELECT count(*) FROM domains WHERE site=?)<50
      AND EXISTS(SELECT 1 FROM sites s JOIN workspace_members w ON w.workspace=s.workspace
        WHERE s.id=? AND s.workspace=? AND w.user=? AND s.archived=0) RETURNING id`,
      s.id,
      name,
      id,
      now,
      s.id,
      s.id,
      s.workspace,
      actor,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,'domain.planned',?,?,? WHERE changes()=1",
      actor,
      s.workspace,
      s.id,
      now,
    ),
  ]);
  if (!result.results.length)
    fail(409, "Check access and the limit of 50 plans per website.");
  return c.json({ id });
});
publishing.post("/domains/plans/remove", async (c) => {
  const s = await access(c, "manage");
  const { id } = z
    .strictObject({ id: z.uuid(), confirm: z.literal(true) })
    .parse(await c.req.json());
  const actor = login(c).id;
  const [result] = await c.env.DB.batch([
    query(
      c,
      `DELETE FROM domains WHERE site=? AND id=? AND EXISTS(
      SELECT 1 FROM sites s JOIN workspace_members w ON w.workspace=s.workspace
      WHERE s.id=? AND s.workspace=? AND w.user=?) RETURNING id`,
      s.id,
      id,
      s.id,
      s.workspace,
      actor,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,'domain.plan.removed',?,?,? WHERE changes()=1",
      actor,
      s.workspace,
      s.id,
      Date.now(),
    ),
  ]);
  if (!result.results.length) fail(409, "Plan unavailable. Refresh domains.");
  return c.json({ ok: true });
});
publishing.get("/domains", async (c) => {
  const s = await access(c, "manage");
  const provider =
    !!c.env.FLOW_CLOUDFLARE_READ &&
    !!(await query(
      c,
      "SELECT 1 FROM installations WHERE owner=?",
      login(c).id,
    ).first());
  const plans = (
    await query(
      c,
      "SELECT host,id,created FROM domains WHERE site=? ORDER BY host LIMIT 50",
      s.id,
    ).all()
  ).results;
  return c.json({ ...(await domainStatus(c, s.id)), provider, plans });
});
publishing.get("/releases", async (c) => {
  const s = await access(c);
  const { value, etag } = await active(c, s.id);
  const releases = (
    await query(
      c,
      "SELECT r.id,r.created,r.files,r.bytes,r.base,e.state AS delivery,j.state,j.due, m.release IS NOT NULL AS verified FROM releases r LEFT JOIN release_events e ON e.site=r.site AND e.release=r.id LEFT JOIN scheduled_publications j ON j.site=r.site AND j.release=r.id LEFT JOIN release_contents m ON m.site=r.site AND m.release=r.id WHERE r.site=? ORDER BY r.created DESC LIMIT 50",
      s.id,
    ).all()
  ).results;
  return c.json({
    active: value?.id ?? null,
    base: siteURL(c, s.id),
    etag: etag ?? null,
    releases,
  });
});
publishing.get("/preview/*", async (c) => {
  const site = await access(c);
  const root = "/api/v1/sites/" + site.id + "/preview/";
  const url = new URL(c.req.url);
  const slug = readPath(url.pathname.slice(root.length));
  if (slug === null) return c.notFound();
  if (
    !url.pathname.startsWith(root) ||
    (!archivePattern.test(slug) && !pagePath.safeParse(slug).success)
  )
    return c.notFound();
  const base = url.origin + root;
  const { files } = await snapshot(c, site, undefined, undefined, base);
  const page = files.get("pages/" + (slug || "_home") + ".html");
  if (!page) return c.notFound();
  c.header(
    "Content-Security-Policy",
    "sandbox allow-same-origin; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; font-src 'self'; media-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("Cache-Control", "private,no-store");
  return c.html(
    page
      .replaceAll(
        base + "_media/",
        url.origin + "/api/v1/sites/" + site.id + "/media/",
      )
      .replaceAll(
        base + "_files/",
        url.origin + "/api/v1/sites/" + site.id + "/files/",
      )
      .replace(
        /<form [^>]*>[\s\S]*?<\/form>/g,
        "<p>Forms are off in this preview.</p>",
      ),
  );
});
publishing.post("/performance-policy", changePolicy);
publishing.get("/search-audit", async (c) => {
  const site = await access(c);
  c.header("Cache-Control", "private, no-store");
  return c.json(await draftSearchAudit(c, site.id));
});
publishing.get("/report", async (c) => {
  const s = await access(c);
  const selected = uuid.optional().parse(c.req.query("page"));
  return c.json((await snapshot(c, s, undefined, selected)).report);
});
const expected = z.string().max(128).nullable();
const publication = z.strictObject({
  etag: expected,
  page: uuid.optional(),
  versions: z.array(z.string()).max(26),
  mode: z.enum(["publish", "stage", "schedule"]).default("publish"),
  due: z.number().int().optional(),
});
publishing.post("/publish", async (c) => {
  const s = await access(c, "publish");
  const input = publication.parse(await c.req.json());
  return publishRelease(c, s, input);
});
export async function publishRelease(
  c: C,
  s: Site,
  input: z.infer<typeof publication>,
) {
  if (
    input.mode === "schedule" &&
    (!input.due ||
      input.due <= Date.now() ||
      input.due > Date.now() + 366 * 86400000)
  )
    fail(400, "Choose a future time within one year.");
  const id = crypto.randomUUID();
  const {
    consent,
    locked,
    media,
    files,
    report,
    routes,
    pages,
    shared,
    resources,
    plugins,
  } = await snapshot(c, s, id, input.page);
  if (JSON.stringify(report.versions) !== JSON.stringify(input.versions))
    fail(409, "A draft changed. Review the current pages before publishing.");
  if (report.blocked)
    fail(
      409,
      report.challengeBlocked
        ? "Configure a mapped website domain and both form Turnstile keys."
        : report.guard.strict && report.peak > report.guard.budget
          ? "Reduce the largest page to the workspace budget before releasing."
          : "Resolve blocking extension checks in release review before building a release.",
    );
  const dir = prefix(s.id, id);
  const manifest: Manifest = {
    peak: report.peak,
    challengeHost: report.challengeHost,
    consent,
    locked,
    shared,
    routes,
    files: Array.from(files, ([key, value]) => ({
      key,
      hash: hashBytes(value),
    })),
    pages: pages.map(({ id, title, slug, version }) => ({
      id,
      title,
      slug,
      version,
    })),
  };
  // Staging uses a new random release prefix. Only clean up before
  // attempting the D1 commit, whose outcome may be unknown on failure.
  const staged: string[] = [];
  const stage = async (
    key: string,
    body: string | Uint8Array,
    options?: R2PutOptions,
  ) => {
    staged.push(key);
    if (!(await c.env.BUCKET.put(key, body, options)))
      throw Error("Storage did not confirm the file.");
  };
  try {
    for (const [name, value] of files)
      await stage(
        dir + name,
        value,
        value.includes("<form ")
          ? { customMetadata: { forms: "yes", base: report.base } }
          : undefined,
      );
    for (const asset of resources) {
      const row = await query(
        c,
        "SELECT data FROM site_resources WHERE site=? AND id=?",
        s.id,
        asset.id,
      ).first<{ data: number[] }>();
      if (!row) fail(409, "File unavailable.");
      const bytes = new Uint8Array(row.data),
        hash = hashBytes(bytes),
        key = "_files/" + asset.id;
      if (hash !== asset.id.slice(0, 64)) fail(409, "File checksum mismatch.");
      manifest.files.push({ key, hash });
      await stage(dir + key, bytes);
    }
    for (const asset of media) {
      const src = await c.env.BUCKET.get(root(s.id) + "media/" + asset);
      if (!src)
        fail(
          409,
          "The selected image is unavailable. Previous release retained.",
        );
      const image = new Uint8Array(await src.arrayBuffer());
      if (hashBytes(image) !== asset)
        fail(409, "Image checksum mismatch. Previous release retained.");
      manifest.files.push({ key: "_media/" + asset, hash: asset });
      await stage(dir + "_media/" + asset, image);
    }
  } catch (error) {
    if (staged.length) await c.env.BUCKET.delete(staged).catch(() => {});
    await recordPublicationIssue(c, s, "files");
    if (error instanceof HTTPException) throw error;
    fail(
      503,
      "Release files could not be saved. Check storage capacity and permissions, then review and retry. This attempt did not change the live website.",
    );
  }
  try {
    await c.env.DB.batch([
      query(
        c,
        "INSERT INTO releases SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sites WHERE id=? AND workspace=? AND archived=0) AND coalesce((SELECT version FROM site_extensions WHERE site=?),0)=? AND coalesce((SELECT version FROM performance_policy WHERE workspace=?),0)=?",
        s.id,
        id,
        Date.now(),
        c.get("user")!.id,
        files.size + media.size + resources.length,
        report.bytes,
        report.base,
        s.id,
        s.workspace,
        s.id,
        plugins.version,
        s.workspace,
        report.guard.version,
      ),
      ...queueRelease(c.env, plugins, s.id, id, Date.now()),
      query(
        c,
        "INSERT INTO release_contents VALUES(?,?,?)",
        s.id,
        id,
        JSON.stringify(manifest),
      ),
      ...pages.flatMap((p) =>
        p.document.blocks
          .filter((b) => b.form)
          .map((b) =>
            query(
              c,
              "INSERT INTO release_forms VALUES(?,?,?,?,?,?)",
              s.id,
              id,
              p.id,
              b.id,
              p.slug,
              JSON.stringify(b.form),
            ),
          ),
      ),
      ...(input.mode === "schedule"
        ? [
            query(
              c,
              "INSERT INTO scheduled_publications VALUES(?,?,?,?,?,?,'pending')",
              s.id,
              id,
              c.get("user")!.id,
              input.etag,
              input.due,
              Date.now(),
            ),
          ]
        : []),
      audit(c, "release." + input.mode + "." + id, s.workspace, s.id),
    ]);
  } catch (error) {
    // Constraint failures roll back the D1 batch. Preserve the conflict
    // response and remove only files from this rejected attempt.
    if (
      error instanceof Error &&
      /UNIQUE constraint|FOREIGN KEY constraint/.test(error.message)
    ) {
      if (staged.length) await c.env.BUCKET.delete(staged).catch(() => {});
      throw error;
    }
    await recordPublicationIssue(c, s, "database");
    fail(
      503,
      "The database did not confirm this release. Check Releases and any schedules before retrying. No immediate activation was attempted.",
    );
  }
  if (input.mode === "publish") await activate(c, s, id, input.etag, routes);
  return c.json({ id }, 201);
}
publishing.post("/activate", async (c) => {
  const s = await access(c, "publish");
  const input = z
    .strictObject({ etag: expected, id: uuid.nullable() })
    .parse(await c.req.json());
  return switchRelease(c, s, input);
});
export async function switchRelease(
  c: C,
  s: Site,
  input: { id: string | null; etag: string | null },
) {
  if (
    input.id &&
    (!(await query(
      c,
      "SELECT 1 FROM releases WHERE site=? AND id=?",
      s.id,
      input.id,
    ).first()) ||
      !(await c.env.BUCKET.head(prefix(s.id, input.id) + "pages/_home.html")))
  )
    fail(404, "Release unavailable.");
  await audit(
    c,
    "activation.requested." + (input.id || "offline"),
    s.workspace,
    s.id,
  ).run();
  const routes = input.id ? await checkedRoutes(c.env, s.id, input.id) : [];
  await activate(c, s, input.id, input.etag, routes);
  return c.json({ ok: true });
}

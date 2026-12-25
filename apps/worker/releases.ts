import { routing } from "./routing";
import { formKeys } from "./formChallenge";
import { policy } from "./guard";
import { protectedPages } from "./pageAccess";
import { createHash } from "node:crypto";
import { zipSync, strToU8 } from "fflate";
import { z } from "zod";
import { fail, access, query, audit, type C, type Bindings } from "./service";
import type { Redirect } from "../../packages/engine/seo";

export const prefix = (site: string, id: string) =>
  "sites/" + site + "/releases/" + id + "/";
export const pointer = (site: string) => "sites/" + site + "/active.json";
export type Manifest = {
  peak?: number;
  challengeHost?: string;
  consent?: boolean;
  locked?: string[];
  shared?: string;
  routes: Redirect[];
  files: { key: string; hash: string }[];
  pages: { id: string; slug: string; title: string; version: number }[];
};
export const hashBytes = (value: string | Uint8Array) =>
  createHash("sha256").update(value).digest("hex");
export async function setLive(
  env: Bindings,
  origin: string,
  site: string,
  id: string | null,
  etag: string | null,
  routes: Redirect[],
  activation: string = crypto.randomUUID(),
) {
  let consent = false;
  if (id) {
    const manifest = await manifestFor(env, site, id);
    if (
      manifest?.challengeHost &&
      (!formKeys(env) ||
        manifest.challengeHost === new URL(origin).host ||
        routing(env.FLOW_DOMAINS, env.FLOW_ADMIN_HOST)[
          manifest.challengeHost
        ] !== site)
    )
      fail(
        409,
        "Check the public form domain and Turnstile keys before activating this release.",
      );
    const guard = await policy(env, site);
    if (
      guard.strict &&
      (manifest?.peak === undefined || manifest.peak > guard.budget)
    )
      fail(
        409,
        "This release exceeds the workspace budget or predates Performance Guard. Review a new release.",
      );
    const protectedIds = await protectedPages(env, site);
    if (!manifest && protectedIds.size)
      fail(409, "Legacy releases cannot verify page protection.");
    if (manifest) {
      consent = manifest.consent === true;
      if (
        manifest.pages.some(
          (p) =>
            protectedIds.has(p.id) !== (manifest.locked ?? []).includes(p.id) ||
            protectedIds.get(p.id)?.ready === 0,
        )
      )
        fail(409, "Page protection changed. Review a new release.");
    }
  }
  try {
    return await env.BUCKET.put(
      pointer(site),
      JSON.stringify({ id, origin, routes, activation, consent }),
      { onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: "*" } },
    );
  } catch {
    // Storage may have committed the pointer before the acknowledgement
    // was lost. Never repeat a conditional write or assume it succeeded.
    const current = await env.BUCKET.get(pointer(site)).catch(() => null);
    const value = await current
      ?.json<{ activation?: string; id?: string | null; origin?: string }>()
      .catch(() => null);
    if (
      value?.activation === activation &&
      value.id === id &&
      value.origin === origin
    )
      return current;
    fail(
      503,
      "Live status is uncertain. Check Releases and the public page before trying again. Your saved drafts are unchanged.",
    );
  }
}
export async function manifestFor(env: Bindings, site: string, id: string) {
  const row = await env.DB.prepare(
    "SELECT manifest FROM release_contents WHERE site=? AND release=?",
  )
    .bind(site, id)
    .first<string>("manifest");
  return row ? (JSON.parse(row) as Manifest) : null;
}
async function readFiles(
  env: Bindings,
  site: string,
  id: string,
  manifest: Manifest,
) {
  const dir = prefix(site, id);
  const files = new Map<string, Uint8Array>();
  for (const file of manifest.files) {
    const source = await env.BUCKET.get(dir + file.key);
    if (!source) fail(409, "Release file missing. No change made.");
    const bytes = new Uint8Array(await source.arrayBuffer());
    if (hashBytes(bytes) !== file.hash)
      fail(409, "Release integrity check failed. No change made.");
    files.set(file.key, bytes);
  }
  return files;
}
export async function checkedRoutes(env: Bindings, site: string, id: string) {
  const manifest = await manifestFor(env, site, id);
  if (manifest) {
    await readFiles(env, site, id, manifest);
    return manifest.routes;
  }
  // Legacy releases were created before checksums were available.
  const legacy = await env.BUCKET.get(prefix(site, id) + "routes.json");
  return legacy ? legacy.json<Redirect[]>() : [];
}
export async function exportRelease(c: C) {
  const original = c.req.query("format") === "recovery";
  const site = await access(c, original ? "manage" : "publish"),
    id = z.uuid().parse(c.req.param("release"));
  const base = await query(
    c,
    "SELECT base FROM releases WHERE site=? AND id=?",
    site.id,
    id,
  ).first<string>("base");
  if (!base) fail(404, "Release not found.");
  const manifest = await manifestFor(c.env, site.id, id);
  if (!manifest) fail(409, "Create a new release to enable ZIP downloads.");
  const files = await readFiles(c.env, site.id, id, manifest);
  const archive: Record<string, Uint8Array> = Object.create(null);
  if (original) {
    const metadata: Record<string, { base: string; forms: string }> =
      Object.create(null);
    for (const [key, bytes] of files) {
      if (
        !/^[a-zA-Z0-9_./-]+$/.test(key) ||
        key.split("/").some((x) => !x || x === "." || x === "..")
      )
        fail(409, "Invalid release path.");
      archive["objects/" + key] = bytes;
      if (
        key.startsWith("pages/") &&
        new TextDecoder().decode(bytes).includes("<form ")
      )
        metadata[key] = { forms: "yes", base };
    }
    const forms = (
      await query(
        c,
        "SELECT * FROM release_forms WHERE site=? AND release=? ORDER BY page,block",
        site.id,
        id,
      ).all()
    ).results;
    archive["manifest.json"] = strToU8(
      JSON.stringify(
        {
          format: 1,
          site: site.id,
          release: id,
          base,
          manifest,
          metadata,
          forms,
        },
        null,
        2,
      ),
    );
    await audit(c, "release.backup." + id, site.workspace, site.id).run();
    return c.body(zipSync(archive, { level: 0 }), 200, {
      "Content-Type": "application/zip",
      "Cache-Control": "private,no-store",
      "Content-Disposition":
        'attachment; filename="flow-recovery-' + id + '.zip"',
    });
  }
  for (const [key, bytes] of files) {
    if (key.startsWith("pages/")) {
      const slug = key.slice(6, -5);
      const root =
        slug === "_home" || slug === "_missing"
          ? ""
          : "../".repeat(slug.split("/").length);
      const protectedPage = manifest.pages.some(
        (p) => (p.slug || "_home") === slug && manifest.locked?.includes(p.id),
      );
      if (protectedPage) {
        archive[(slug === "_home" ? "" : slug + "/") + "index.html"] = strToU8(
          '<!doctype html><meta name="robots" content="noindex"><p>Protected page. Visit the live site to sign in.</p>',
        );
        continue;
      }
      const html = new TextDecoder().decode(bytes);

      // Keep canonical and social references pointing at the public website.
      const relative = html
        .replaceAll('url("' + base + "_files/", 'url("' + root + "_files/")
        .replace(/<(a|img|source|link|video|audio)\b[^>]*>/g, (tag) => {
          if (
            tag.startsWith("<link") &&
            !tag.includes('rel="preload"') &&
            !tag.includes('rel="icon"') &&
            !tag.includes('type="application/rss+xml"')
          )
            return tag;
          return tag
            .replace(
              /srcset="([^"]*)"/g,
              (_, value: string) =>
                'srcset="' +
                value
                  .split(", ")
                  .map((entry) => {
                    const [url, width] = entry.split(" ");
                    if (url.startsWith(base + "_files/"))
                      return root + entry.slice(base.length);
                    return url.startsWith(base + "_media/")
                      ? root + url.slice(base.length) + ".png " + width
                      : entry;
                  })
                  .join(", ") +
                '"',
            )
            .replace(
              /(href|src)="([^"]*)"/g,
              (original: string, attr: string, url: string) => {
                if (
                  !url.startsWith(base) ||
                  url.startsWith(base + "_submit/") ||
                  url.startsWith(base + "_preferences?")
                )
                  return original;
                const [path, fragment] = url.slice(base.length).split("#");
                const relative = path.startsWith("_files/")
                  ? path
                  : path.startsWith("_media/")
                    ? path + ".png"
                    : path === "feed.xml"
                      ? path
                      : (path ? path + "/" : "") + "index.html";
                return (
                  attr +
                  '="' +
                  root +
                  relative +
                  (fragment ? "#" + fragment : "") +
                  '"'
                );
              },
            );
        });
      archive[
        slug === "_missing"
          ? "404.html"
          : (slug === "_home" ? "" : slug + "/") + "index.html"
      ] = strToU8(
        relative.replace(
          /<form id="(b[a-f0-9-]+)"[^>]*>[\s\S]*?<\/form>/g,
          (_, id: string) =>
            '<p><a href="' +
            base +
            (slug === "_home" ? "" : slug) +
            "#" +
            id +
            '">Open this form on the live website</a></p>',
        ),
      );
    } else if (key.startsWith("_files/")) archive[key] = bytes;
    else if (key.startsWith("_media/")) archive[key + ".png"] = bytes;
    else if (
      /^sitemap-[a-z]{2}(-[A-Z]{2})?\.xml$/.test(key) ||
      ["robots.txt", "sitemap.xml", "sitemap-index.xml", "feed.xml"].includes(
        key,
      )
    )
      archive[key] = bytes;
  }
  if (manifest.routes.length)
    archive["_redirects"] = strToU8(
      manifest.routes
        .map((r) => "/" + r.from + " /" + r.to + " " + r.status)
        .join("\n") + "\n",
    );
  const zip = zipSync(archive, { level: 0 });
  return c.body(zip.slice().buffer, 200, {
    "Content-Type": "application/zip",
    "Content-Disposition": 'attachment; filename="flow-' + id + '.zip"',
  });
}

export async function verifyRelease(c: C) {
  const site = await access(c, "publish"),
    id = z.uuid().parse(c.req.param("release"));
  const manifest = await manifestFor(c.env, site.id, id);
  if (!manifest) fail(404, "No integrity data for this release.");
  const files = await readFiles(c.env, site.id, id, manifest);
  return c.json({
    files: files.size,
    bytes: Array.from(files.values()).reduce((n, b) => n + b.byteLength, 0),
  });
}

export async function compareRelease(c: C) {
  const s = await access(c);
  const id = z.uuid().parse(c.req.param("release"));
  const manifest = await manifestFor(c.env, s.id, id);
  if (!manifest) fail(404, "No comparison data for this release.");
  const other = c.req.query("to");
  if (other !== undefined) {
    const target = await manifestFor(c.env, s.id, z.uuid().parse(other));
    if (!target) fail(404, "No comparison data for the selected release.");
    return c.json(compareManifests(manifest, target));
  }

  const current = (
    await query(
      c,
      "SELECT id,title,slug,version FROM pages WHERE site=? AND archived=0",
      s.id,
    ).all<Manifest["pages"][number]>()
  ).results;
  return c.json(comparePages(manifest, current));
}
function comparePages(manifest: Manifest, current: Manifest["pages"]) {
  const changes: { title: string; change: string }[] = [];
  for (const page of current) {
    const old = manifest.pages.find((p) => p.id === page.id);
    if (!old) changes.push({ title: page.title, change: "Added" });
    else if (old.version !== page.version)
      changes.push({
        title: page.title,
        change: "Updated from v" + old.version + " to v" + page.version,
      });
  }
  for (const old of manifest.pages)
    if (!current.some((page) => page.id === old.id))
      changes.push({ title: old.title, change: "Removed" });
  return changes;
}
export function compareManifests(before: Manifest, after: Manifest) {
  const changes = comparePages(before, after.pages);
  for (const p of after.pages) {
    const locked = after.locked?.includes(p.id) ?? false;
    if (locked !== (before.locked?.includes(p.id) ?? false))
      changes.push({
        title: p.title,
        change: locked ? "Password required" : "Password removed",
      });
  }
  if (before.shared !== after.shared)
    changes.push({
      title: "Shared inputs",
      change:
        before.shared && after.shared
          ? "Site settings, design, extensions or collection values changed"
          : "Incomplete comparison data",
    });
  const previous = new Map(before.routes.map((route) => [route.from, route]));
  for (const route of after.routes) {
    const old = previous.get(route.from);
    if (!old || old.status !== route.status || old.to !== route.to)
      changes.push({
        title: "Redirect /" + route.from,
        change:
          (old ? old.status + " /" + old.to + " → " : "Added ") +
          route.status +
          " /" +
          route.to,
      });
    previous.delete(route.from);
  }
  for (const from of previous.keys())
    changes.push({ title: "Redirect /" + from, change: "Removed" });
  const files = new Map(before.files.map((file) => [file.key, file.hash]));
  for (const { key, hash } of after.files) {
    if (files.get(key) !== hash)
      changes.push({
        title: key,
        change: files.has(key) ? "File changed" : "File added",
      });
    files.delete(key);
  }
  for (const key of files.keys())
    changes.push({ title: key, change: "File removed" });
  return changes;
}

export async function cancelSchedule(c: C) {
  const site = await access(c, "publish"),
    id = z.uuid().parse(c.req.param("release"));
  const res = await query(
    c,
    "UPDATE scheduled_publications SET state='cancelled',updated=? WHERE site=? AND release=? AND state='pending'",
    Date.now(),
    site.id,
    id,
  ).run();
  if (!res.meta.changes)
    fail(409, "This schedule is no longer pending. Refresh releases.");
  await audit(c, "schedule.cancelled." + id, site.workspace, site.id).run();
  return c.json({ ok: true });
}
type Job = {
  site: string;
  release: string;
  expected: string | null;
  actor: string;
};
export async function runScheduled(env: Bindings) {
  const now = Date.now(),
    db = env.DB;
  const jobs = (
    await db
      .prepare(
        "SELECT site,release,expected,actor FROM scheduled_publications WHERE (state='pending' AND due<=?) OR (state='running' AND updated<?) ORDER BY due LIMIT 1",
      )
      .bind(now, now - 900000)
      .all<Job>()
  ).results;
  for (const job of jobs) {
    const { site, release, actor, expected } = job;
    const claim = await db
      .prepare(
        "UPDATE scheduled_publications SET state='running',updated=? WHERE site=? AND release=? AND (state='pending' OR (state='running' AND updated<?))",
      )
      .bind(now, site, release, now - 900000)
      .run();
    if (!claim.meta.changes) continue;
    let status = "failed";
    try {
      const access = await db
        .prepare(
          `SELECT i.origin FROM sites s CROSS JOIN installations i
 LEFT JOIN workspace_members w ON w.workspace=s.workspace AND w.user=?
 LEFT JOIN site_members m ON m.site=s.id AND m.user=?
 WHERE s.id=? AND s.archived=0 AND (w.role IN ('owner','admin') OR m.role='publisher' OR EXISTS(SELECT 1 FROM collaborator_roles r WHERE r.site=m.site AND r.user=m.user AND r.role='site_admin'))`,
        )
        .bind(actor, actor, site)
        .first<{ origin: string }>();
      const current = await env.BUCKET.get(pointer(site));
      const active = current
        ? await current.json<{ activation?: string }>()
        : null;
      if (active?.activation === release) status = "published";
      else if (!access) status = "revoked";
      else if ((current?.etag ?? null) !== expected) status = "conflict";
      else {
        const routes = await checkedRoutes(env, site, release);
        status = (await setLive(
          env,
          access.origin,
          site,
          release,
          expected,
          routes,
          release,
        ))
          ? "published"
          : "conflict";
      }
    } catch {
      status = "failed";
    }
    await db.batch([
      db
        .prepare(
          "UPDATE scheduled_publications SET state=?,updated=? WHERE site=? AND release=? AND state='running' AND updated=?",
        )
        .bind(status, Date.now(), site, release, now),
      db
        .prepare(
          "INSERT INTO audit_logs(actor,workspace,site,action,created) SELECT ?,workspace,id,?,? FROM sites WHERE id=?",
        )
        .bind(actor, "schedule." + status + "." + release, Date.now(), site),
    ]);
  }
}

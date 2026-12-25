import { zipSync, strToU8 } from "fflate";
import { z } from "zod";
import type { Site } from "../../packages/core";
import { domainMap, reviewMap } from "./domains";
import { hashBytes, pointer, prefix } from "./releases";
import { access, audit, fail, login, query, throttle, type C } from "./service";

type Row = Record<string, unknown>;
export type Supplement = {
  statements: D1PreparedStatement[];
  receive: (rows: Row[][]) => void;
};
type Capture = (c: C, site: Site, extra: Supplement) => Promise<string>;

const large = () =>
  fail(
    400,
    "This website exceeds the ZIP limits. Use an offline installation export. No files were changed.",
  );
const incomplete = () =>
  fail(
    409,
    "A website file is missing or changed. Check release and backup integrity, then retry. No files were changed.",
  );
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const fileList = z.object({
  files: z.array(z.object({ key: z.string().min(1).max(1024), hash: digest })),
});
const releases = z.array(
  z.object({ id: z.uuid(), files: z.int().positive(), manifest: z.string() }),
);
const backups = z.array(
  z.object({ id: z.uuid(), checksum: digest, bytes: z.int().positive() }),
);

// Static column lists only. A window over a bounded row set caps large text
// before it crosses from D1 into the Worker. Never return a partial history.
function history(c: C, site: Site, inbox: boolean) {
  const tables: Record<string, Row[]> = {};
  const statements: D1PreparedStatement[] = [];
  const readers: ((rows: Row[]) => void)[] = [];
  function add(
    name: string,
    sql: string,
    limit: number,
    payload?: string,
    budget = 1000000,
  ) {
    const rows = sql + " LIMIT " + (limit + 1);
    const bounded = payload
      ? "WITH entries AS (" +
        rows +
        "), bounds AS (SELECT coalesce(sum(length(CAST(" +
        payload +
        " AS BLOB))),0)<=" +
        budget +
        " AS fits FROM entries) SELECT entries.*,bounds.fits FROM entries CROSS JOIN bounds LIMIT CASE WHEN (SELECT fits FROM bounds) THEN " +
        (limit + 1) +
        " ELSE 1 END"
      : rows;
    statements.push(query(c, bounded, site.id));
    readers.push((rows) => {
      if (rows.length > limit || rows.some((row) => row.fits === 0)) large();
      for (const row of rows) delete row.fits;
      tables[name] = rows;
    });
  }
  add(
    "pages",
    "SELECT id,slug,version,updated FROM pages WHERE site=? ORDER BY id",
    25,
  );
  add(
    "pageVersions",
    "SELECT page,version,title,slug,document,created FROM page_versions WHERE site=? ORDER BY page,version",
    500,
    "document",
    3000000,
  );
  add(
    "designVersions",
    "SELECT version,data,updated FROM design_history WHERE site=? ORDER BY version",
    100,
    "data",
  );
  add(
    "records",
    "SELECT collection,id,version FROM collection_items WHERE site=? ORDER BY collection,id",
    40,
  );
  add(
    "recordVersions",
    "SELECT collection,item,version,data,recorded FROM collection_item_versions WHERE site=? ORDER BY collection,item,version",
    500,
    "data",
  );
  add(
    "releases",
    "SELECT r.id,r.created,r.files,r.bytes,r.base,m.manifest FROM releases r LEFT JOIN release_contents m ON m.site=r.site AND m.release=r.id WHERE r.site=? ORDER BY r.created,r.id",
    50,
    "manifest",
  );
  add(
    "publicationSchedule",
    "SELECT release,due,state,updated FROM scheduled_publications WHERE site=? ORDER BY release",
    50,
  );
  add(
    "forms",
    "SELECT release,page,block,slug,definition FROM release_forms WHERE site=? ORDER BY release,page,block",
    500,
    "definition",
  );
  if (inbox)
    add(
      "submissions",
      "SELECT id,release,page,block,submitted,answers FROM form_submissions WHERE site=? ORDER BY submitted,id",
      1000,
      "answers",
    );
  add(
    "retention",
    "SELECT version,days FROM submission_policies WHERE site=?",
    1,
  );
  add(
    "extensions",
    "SELECT version,registry FROM site_extensions WHERE site=?",
    1,
  );
  add(
    "backups",
    "SELECT b.id,b.created,b.bytes,b.checksum,coalesce(k.kind,'manual') AS kind FROM backups b LEFT JOIN backup_kinds k ON k.site=b.site AND k.backup=b.id WHERE b.site=? ORDER BY b.created,b.id",
    100,
  );
  add(
    "backupSchedule",
    "SELECT version,enabled,keep,due,last_success,last_failure FROM backup_schedules WHERE site=?",
    1,
  );
  statements.push(
    query(
      c,
      "SELECT 1 FROM sites s JOIN workspace_members m ON s.workspace=m.workspace WHERE s.id=? AND s.workspace=? AND m.user=? AND m.role IN ('owner','admin')",
      site.id,
      site.workspace,
      login(c).id,
    ),
  );
  return {
    tables,
    statements,
    receive(rows: Row[][]) {
      if (!rows[readers.length]?.length) fail(404, "Website unavailable.");
      readers.forEach((read, i) => read(rows[i]));
    },
  };
}

export async function exportWebsite(c: C, capture: Capture) {
  const site = await access(c, "manage");
  const input = z
    .strictObject({ confirm: z.literal(true), includeSubmissions: z.boolean() })
    .parse(await c.req.json());
  await throttle(c, "site-export:" + site.id, 6);
  const first = await c.env.BUCKET.get(pointer(site.id));
  const live = first
    ? z.object({ id: z.uuid().nullable() }).parse(await first.json()).id
    : null;
  const extra = history(c, site, input.includeSubmissions);
  const portable = await capture(c, site, extra);
  const data = extra.tables;
  const saved = releases.safeParse(data.releases);
  if (!saved.success) return incomplete();
  if (live && !saved.data.some((r) => r.id === live)) return incomplete();
  const copies = backups.parse(data.backups);
  if (saved.data.reduce((n, r) => n + r.files, copies.length) > 96)
    return large();
  const files: Record<string, Uint8Array> = {};
  const index: { path: string; bytes: number; sha256: string }[] = [];
  let remaining = 16000000;
  function add(path: string, bytes: Uint8Array, sha256 = hashBytes(bytes)) {
    remaining -= bytes.length;
    if (remaining < 0) large();
    if (Object.hasOwn(files, path)) incomplete();
    files[path] = bytes;
    index.push({ path, bytes: bytes.length, sha256 });
  }
  add("site.json", strToU8(portable));
  add("history.json", strToU8(JSON.stringify(data)));
  async function read(key: string, hash: string) {
    const obj = await c.env.BUCKET.get(key);
    if (!obj) return incomplete();
    if (obj.size > remaining && !Object.hasOwn(files, "objects/" + hash))
      return large();
    if (obj.size > 8000000) return large();
    const bytes = new Uint8Array(await obj.arrayBuffer());
    if (hashBytes(bytes) !== hash) return incomplete();
    return bytes;
  }
  for (const release of saved.data) {
    const parsed = fileList.safeParse(JSON.parse(release.manifest));
    if (!parsed.success || parsed.data.files.length !== release.files)
      return incomplete();
    const seen = new Set<string>();
    for (const { key, hash } of parsed.data.files) {
      if (
        seen.has(key) ||
        key.includes("\\") ||
        key.split("/").some((part) => !part || part === "." || part === "..")
      )
        return incomplete();
      seen.add(key);
      const body = await read(prefix(site.id, release.id) + key, hash);
      // Store by digest. A published file name never becomes a ZIP path.
      if (!Object.hasOwn(files, "objects/" + hash))
        add("objects/" + hash, body, hash);
    }
  }
  for (const copy of copies) {
    const body = await read(
      "sites/" + site.id + "/backups/" + copy.id + ".json",
      copy.checksum,
    );
    if (
      body.length !== copy.bytes ||
      JSON.parse(new TextDecoder().decode(body)).source !== site.id
    )
      return incomplete();
    add("backups/" + copy.id + ".json", body, copy.checksum);
  }
  const map = domainMap(c),
    reviews = reviewMap(c, map);
  const domains = Object.keys(map)
    .filter((h) => map[h] === site.id)
    .map((host) => ({ host, mode: reviews[host] ?? "production" }));
  const store = c.env.INSIGHTS;
  if (store)
    add(
      "analytics.json",
      strToU8(
        JSON.stringify(await store.get(store.idFromName(site.id)).report(30)),
      ),
    );
  const manifest = {
    format: "flow-website",
    version: 1,
    site: site.id,
    created: Date.now(),
    activeRelease: live,
    domains,
    includesSubmissions: input.includeSubmissions,
    files: index,
  };
  files["index.json"] = strToU8(JSON.stringify(manifest, null, 2));
  const last = await c.env.BUCKET.head(pointer(site.id));
  const current = await access(c, "manage");
  if (
    first?.etag !== last?.etag ||
    current.workspace !== site.workspace ||
    current.name !== site.name ||
    current.archived !== site.archived
  )
    fail(409, "Website or live release changed. Retry the export.");
  const bytes = zipSync(files, { level: 0 });
  await audit(
    c,
    input.includeSubmissions ? "site.export.inbox" : "site.export",
    site.workspace,
    site.id,
  ).run();
  return c.body(bytes, 200, {
    "Content-Type": "application/zip",
    "Cache-Control": "private, no-store",
    "Content-Disposition":
      'attachment; filename="flow-website-' + site.id + '.zip"',
    "X-Flow-SHA256": hashBytes(bytes),
  });
}

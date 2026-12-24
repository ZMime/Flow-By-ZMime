import { exportWebsite, type Supplement } from "./siteArchive";
import { checkTargets, links, attachments } from "./records";
import {
  initial,
  library,
  resolveDocument,
} from "../../packages/engine/design";
import { zipSync, strToU8 } from "fflate";
import { validateLinks } from "./design";
import { Hono } from "hono";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  access,
  audit,
  fail,
  login,
  query,
  throttle,
  type App,
  type Bindings,
  type C,
} from "./service";
import { decode, insertPage, inspectPNG, fields, parseItem } from "./content";
import { name, siteInput, type Site } from "../../packages/core";
import { draft } from "../../packages/engine";

import {
  resourceLimit,
  resourceBackup,
  inspectResource,
  references,
} from "./resources";
import {
  copyLimits,
  snapshotBytes,
  type Capacity,
} from "../../packages/core/capacity";
export const backups = new Hono<App>();
backups.get("/capacity", async (c) => {
  const site = await access(c, "manage");
  const result = await query(
    c,
    `SELECT
 (SELECT count(*) FROM pages WHERE site=s.id) pages,
 (SELECT count(*) FROM pages WHERE site=s.id AND kind='post' AND archived=0) posts,
 (SELECT count(*) FROM pages WHERE site=s.id AND archived=1) archived,
 (SELECT count(*) FROM page_versions WHERE site=s.id) versions,
 (SELECT count(*) FROM assets WHERE site=s.id) images,
 (SELECT coalesce(sum(bytes),0) FROM assets WHERE site=s.id) imagesBytes,
 (SELECT count(*) FROM site_resources WHERE site=s.id) files,
 (SELECT coalesce(sum(length(data)),0) FROM site_resources WHERE site=s.id) fileBytes,
 (SELECT count(*) FROM collections WHERE site=s.id) collections,
 (SELECT count(*) FROM collection_items WHERE site=s.id) items,
 (SELECT count(*) FROM form_submissions WHERE site=s.id) submissions,
 (SELECT coalesce(sum(bytes),0) FROM backups WHERE site=s.id) backups,
 (SELECT coalesce(sum(bytes),0) FROM releases WHERE site=s.id) releases
 FROM sites s WHERE s.id=?`,
    site.id,
  ).first<Capacity>();
  if (!result) fail(404, "Website unavailable.");
  return c.json(result);
});
const checksum = (input: string | Buffer) =>
  createHash("sha256").update(input).digest("hex");
const key = (site: string, id: string) =>
  "sites/" + site + "/backups/" + id + ".json";
const image = z.object({
  id: z.string().regex(/^[a-f0-9]{64}$/),
  name,
  folder: z.string().max(64).optional(),
  alt: z.string().max(300).optional(),
  width: z.number(),
  height: z.number(),
  bytes: z.number(),
  data: z.base64().max(230000),
});
const snapshot = z.object({
  format: z.literal(1),
  design: library.optional(),
  site: siteInput,
  source: z.uuid(),
  pages: z
    .array(
      draft.extend({
        locked: z.literal(1).optional(),
        archived: z.number().int().min(0).max(1),
      }),
    )
    .max(copyLimits.pages),
  images: z.array(image).max(copyLimits.images),
  resources: z.array(resourceBackup).max(copyLimits.files).default([]),
  collections: z
    .array(z.object({ id: z.uuid(), name, fields: z.string() }))
    .max(copyLimits.collections),
  items: z
    .array(
      z.object({
        id: z.uuid().optional(),
        collection: z.uuid(),
        data: z.string(),
      }),
    )
    .max(copyLimits.items),
});
function validate(json: string, site?: string) {
  if (Buffer.byteLength(json) > snapshotBytes)
    fail(400, "Choose a Flow export up to 8 MB.");
  const data = snapshot.parse(JSON.parse(json));
  if (site && data.source !== site) fail(409, "Backup source mismatch.");
  const included = new Set(data.images.map((i) => i.id));
  for (const i of data.images) {
    const bytes = Buffer.from(i.data, "base64");
    const shape = inspectPNG(bytes);
    if (
      shape.width !== i.width ||
      shape.height !== i.height ||
      bytes.length !== i.bytes ||
      checksum(bytes) !== i.id
    )
      fail(409, "Image verification failed.");
  }
  for (const p of data.pages)
    if (
      (p.document.search?.icon && !included.has(p.document.search.icon)) ||
      (p.document.article?.featured &&
        !included.has(p.document.article.featured)) ||
      p.document.blocks.some(
        (b) =>
          (b.image && !included.has(b.image)) ||
          (b.smallImage && !included.has(b.smallImage)),
      )
    )
      fail(409, "Media reference missing from backup.");
  if (!data.pages.some((p) => !p.slug && !p.archived && p.kind === "page"))
    fail(400, "The file needs an active home page.");
  for (const list of [
    data.pages.map((p) => p.slug),
    data.images.map((i) => i.id),
    data.collections.map((c) => c.id),
    data.collections.map((c) => c.name),
  ])
    if (new Set(list).size !== list.length)
      fail(400, "The backup contains duplicate identifiers or paths.");
  const schemas = new Map(
    data.collections.map((col) => [
      col.id,
      fields.parse(JSON.parse(col.fields)),
    ]),
  );
  for (const shape of schemas.values()) checkTargets(shape, schemas);
  const keys = new Set<string>();
  for (const row of data.items) {
    if (!row.id) continue;
    const key = row.collection + "/" + row.id;
    if (keys.has(key)) fail(400, "Duplicate collection item.");
    keys.add(key);
  }
  for (const row of data.items) {
    const schema = schemas.get(row.collection);
    if (!schema) fail(400, "Unknown collection in this file.");
    const parsed = parseItem(schema, JSON.parse(row.data));
    for (const key of attachments(schema, parsed)) {
      if (!included.has(key) && !data.resources.some((file) => file.id === key))
        fail(400, "Missing image or document in a collection.");
    }
    for (const ref of links(schema, parsed))
      if (!keys.has(ref.collection + "/" + ref.id))
        fail(400, "The backup is missing a linked record.");
    row.data = JSON.stringify(parsed);
    if (Buffer.byteLength(row.data) > 240000)
      fail(400, "An item exceeds the editor limit.");
  }
  for (const p of data.pages)
    if (Buffer.byteLength(JSON.stringify(p)) > 256000)
      fail(400, "A page exceeds the editor limit.");
  const design = data.design ?? initial.data;
  try {
    for (const p of data.pages) resolveDocument(p.document, design);
  } catch {
    fail(400, "Invalid linked component in the backup.");
  }
  const blocks = [
    ...data.pages.flatMap((p) => p.document.blocks),
    ...design.components.flatMap((c) => c.blocks),
  ];
  const ids = new Set<string>();
  let resourceBytes = 0;
  for (const file of data.resources) {
    const checked = inspectResource(file);
    resourceBytes += checked.bytes.length;
    if (resourceBytes > resourceLimit) fail(400, "Site files exceed 2.1 MB.");
    if (checked.id !== file.id || ids.has(file.id))
      fail(409, "Invalid file in backup.");
    ids.add(file.id);
  }
  for (const key of references(blocks))
    if (!ids.has(key)) fail(409, "Missing font, document or clip.");
  validateLinks(
    blocks,
    design,
    new Map(Array.from(schemas, ([id, f]) => [id, f.length])),
  );
  if (
    blocks.some(
      (b) =>
        (b.image && !included.has(b.image)) ||
        (b.smallImage && !included.has(b.smallImage)),
    )
  )
    fail(409, "Missing component image.");
  if (Buffer.byteLength(JSON.stringify(design)) > 255000)
    fail(400, "Design library too large.");
  return data;
}
export async function exportWorkspace(c: C) {
  const workspace = z.uuid().parse(c.req.param("workspace"));
  async function inventory() {
    const name = await query(
      c,
      "SELECT w.name FROM workspaces w JOIN workspace_members m ON m.workspace=w.id WHERE w.id=? AND m.user=? AND m.role IN ('admin','owner')",
      workspace,
      login(c).id,
    ).first<string>("name");
    if (!name) fail(404, "Workspace unavailable.");
    const sites = (
      await query(
        c,
        "SELECT id,name,archived,kind,template,locale,timezone FROM sites WHERE workspace=? ORDER BY id LIMIT 11",
        workspace,
      ).all<Site>()
    ).results;
    if (sites.length > 10)
      fail(
        400,
        "Export sites individually for workspaces with more than ten sites.",
      );
    return { name, sites };
  }
  const before = await inventory();
  await throttle(c, "workspace-export:" + workspace, 10);
  const files: Record<string, Uint8Array> = {};
  const index = [];
  let size = 0;
  for (const site of before.sites) {
    const file = z.uuid().parse(site.id) + ".json";
    const json = await capture(c, site);
    size += Buffer.byteLength(json);
    if (size > 12000000)
      fail(400, "Export sites individually for workspaces over 12 MB.");
    files[file] = strToU8(json);
    index.push({
      file,
      name: site.name,
      archived: !!site.archived,
      sha256: checksum(json),
    });
  }
  if (JSON.stringify(await inventory()) !== JSON.stringify(before))
    fail(409, "Workspace changed. Retry the export.");
  files["index.json"] = strToU8(
    JSON.stringify(
      { format: 1, workspace, name: before.name, sites: index },
      null,
      2,
    ),
  );
  await audit(c, "workspace.export", workspace).run();
  return c.body(zipSync(files, { level: 0 }), 200, {
    "Content-Type": "application/zip",
    "Cache-Control": "private, no-store",
    "Content-Disposition": 'attachment; filename="flow-workspace.zip"',
  });
}
backups.post("/export", (c) => exportWebsite(c, capture));
async function capture(c: Pick<C, "env">, s: Site, extra?: Supplement) {
  // A D1 batch reads one consistent snapshot. Media keys are content-addressed.
  const [pages, assets, collections, items, design, resourceNames, ...details] =
    await c.env.DB.batch<Record<string, unknown>>([
      query(
        c,
        "SELECT kind,title,slug,document,archived,(SELECT enabled FROM page_access WHERE page=pages.id AND site=pages.site) locked FROM pages WHERE site=? LIMIT ?",
        s.id,
        copyLimits.pages + 1,
      ),
      query(
        c,
        "SELECT a.id,name,width,height,bytes,coalesce(folder,'') folder,coalesce(alt,'') alt FROM assets a LEFT JOIN media_details m ON a.site=m.site AND a.id=m.asset WHERE a.site=? LIMIT ?",
        s.id,
        copyLimits.images + 1,
      ),
      query(
        c,
        "SELECT id,name,fields FROM collections WHERE site=? LIMIT ?",
        s.id,
        copyLimits.collections + 1,
      ),
      query(
        c,
        "SELECT id,collection,data FROM collection_items WHERE site=? ORDER BY rowid LIMIT ?",
        s.id,
        copyLimits.items + 1,
      ),
      query(c, "SELECT data FROM site_design WHERE site=?", s.id),
      query(
        c,
        "SELECT id,name FROM site_resources WHERE site=? LIMIT ?",
        s.id,
        copyLimits.files + 1,
      ),
      ...(extra?.statements ?? []),
    ]);
  extra?.receive(details.map((row) => row.results));
  if (
    resourceNames.results.length > copyLimits.files ||
    pages.results.length > copyLimits.pages ||
    assets.results.length > copyLimits.images ||
    collections.results.length > copyLimits.collections ||
    items.results.length > copyLimits.items
  )
    fail(
      400,
      "This site exceeds the preview backup limits. Export the database and bucket separately.",
    );
  const images = [];
  for (const asset of assets.results) {
    const obj = await c.env.BUCKET.get("sites/" + s.id + "/media/" + asset.id);
    if (!obj) fail(409, "Media missing. No backup created.");
    images.push({
      ...asset,
      data: Buffer.from(await obj.arrayBuffer()).toString("base64"),
    });
  }
  const { name, kind, template, locale, timezone } = s;
  const resources = [];
  for (const file of resourceNames.results as { id: string; name: string }[]) {
    const row = await query(
      c,
      "SELECT data FROM site_resources WHERE site=? AND id=?",
      s.id,
      file.id,
    ).first<{ data: number[] }>();
    if (!row) fail(409, "File unavailable.");
    resources.push({
      ...file,
      format: file.id.split(".")[1],
      data: Buffer.from(row.data).toString("base64"),
    });
  }
  const obj = {
    format: 1,
    resources,
    design: design.results.length
      ? JSON.parse(String(design.results[0].data))
      : undefined,
    source: s.id,
    site: { name, kind, template, locale, timezone },
    pages: pages.results.map((row) =>
      decode({
        ...row,
        locked: row.locked || undefined,
      } as unknown as Parameters<typeof decode>[0]),
    ),
    images,
    collections: collections.results,
    items: items.results,
  };
  const json = JSON.stringify(obj);
  if (Buffer.byteLength(json) > snapshotBytes)
    fail(400, "Backup exceeds 8 MB. Use independent exports.");
  validate(json, s.id);
  return json;
}
async function verified(
  c: Pick<C, "env">,
  site: string,
  id: string,
  hash: string,
) {
  const record = await c.env.BUCKET.get(key(site, id));
  if (!record) fail(404, "Backup unavailable.");
  const json = await record.text();
  if (checksum(json) !== hash)
    fail(409, "Integrity check failed. Nothing restored.");
  return validate(json, site);
}
export async function backupChunk(
  c: C,
  site: string,
  id: string | undefined,
  offset: number,
) {
  const chunk = 45000;
  if ((offset && !id) || offset % chunk !== 0)
    throw Error("Continue with the backup ID and next byte offset.");
  const row = await query(
    c,
    "SELECT id,bytes,checksum FROM backups WHERE site=? AND (? IS NULL OR id=?) ORDER BY created DESC,id DESC LIMIT 1",
    site,
    id ?? null,
    id ?? null,
  ).first<{ id: string; bytes: number; checksum: string }>();
  if (!row || offset >= row.bytes)
    throw Error("Backup unavailable. Ask the manager to create a backup.");
  const length = Math.min(chunk, row.bytes - offset);
  const object = await c.env.BUCKET.get(key(site, row.id), {
    range: { offset, length },
  });
  if (!object || object.size !== row.bytes)
    throw Error("Backup size mismatch.");
  const data = Buffer.from(await object.arrayBuffer());
  if (data.length !== length) throw Error("Backup incomplete.");
  return {
    backup: row.id,
    bytes: row.bytes,
    sha256: row.checksum,
    offset,
    next: offset + length < row.bytes ? offset + length : null,
    base64: data.toString("base64"),
  };
}
async function lookup(c: C, site: string) {
  const id = z.uuid().parse(c.req.param("backup"));
  const hash = await query(
    c,
    "SELECT checksum FROM backups WHERE site=? AND id=?",
    site,
    id,
  ).first<string>("checksum");
  if (!hash) fail(404, "Backup unavailable.");
  return verified(c, site, id, hash);
}
backups.get("/backups", async (c) => {
  const s = await access(c, "manage");
  return c.json(
    (
      await query(
        c,
        "SELECT b.*,coalesce(k.kind,'manual') kind FROM backups b LEFT JOIN backup_kinds k ON b.site=k.site AND b.id=k.backup WHERE b.site=? ORDER BY b.created DESC,b.id DESC LIMIT 100",
        s.id,
      ).all()
    ).results,
  );
});
async function prepareBackup(env: Bindings, s: Site, id: string) {
  const json = await capture({ env }, s),
    hash = checksum(json);
  await env.BUCKET.put(key(s.id, id), json);
  const checked = await verified({ env }, s.id, id, hash);
  return [
    s.id,
    id,
    Date.now(),
    hash,
    Buffer.byteLength(json),
    checked.pages.length,
    checked.images.length,
    checked.collections.length,
  ];
}
backups.post("/backups", async (c) => {
  const s = await access(c, "manage");
  const { kind = "manual" } = z
    .strictObject({ kind: z.enum(["manual", "pre-update"]).optional() })
    .parse(await c.req.json());
  const id = crypto.randomUUID();
  const values = await prepareBackup(c.env, s, id);
  await c.env.DB.batch([
    query(c, "INSERT INTO backups VALUES(?,?,?,?,?,?,?,?)", ...values),
    ...(kind === "manual"
      ? []
      : [
          query(
            c,
            "INSERT INTO backup_kinds VALUES(?,?,'pre-update')",
            s.id,
            id,
          ),
        ]),
    audit(c, "backup.verified." + id, s.workspace, s.id),
  ]);
  return c.json({ id }, 201);
});
backups.get("/backups/:backup/preview", async (c) => {
  const site = await access(c, "manage");
  const data = await lookup(c, site.id);
  return c.json({
    pages: data.pages.map(({ title, slug, kind, archived }) => ({
      title,
      slug,
      kind,
      archived,
    })),
    items: data.items.length,
    resources: data.resources.length,
    components: data.design?.components.length ?? 0,
  });
});
backups.get("/backups/:backup", async (c) => {
  const s = await access(c, "manage");
  const data = await lookup(c, s.id);
  if (c.req.query("format") === "media") {
    const archive: Record<string, Uint8Array> = Object.create(null);
    const index = [];
    for (const item of [...data.images, ...data.resources]) {
      const { data: encoded, ...metadata } = item;
      const file =
        "format" in item ? "files/" + item.id : "images/" + item.id + ".png";
      archive[file] = new Uint8Array(Buffer.from(encoded, "base64"));
      index.push({ ...metadata, file });
    }
    archive["index.json"] = strToU8(JSON.stringify(index, null, 2));
    await audit(c, "backup.media.export", s.workspace, s.id).run();
    return c.body(zipSync(archive, { level: 0 }), 200, {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="flow-media.zip"',
      "Cache-Control": "private, no-store",
    });
  }
  c.header(
    "Content-Disposition",
    'attachment; filename="flow-' + s.id + '.json"',
  );
  return c.json(data);
});
backups.post("/backups/:backup/restore", async (c) => {
  const s = await access(c, "manage");
  const { name: label, slugs } = z
    .strictObject({
      name,
      slugs: z.array(draft.shape.slug).min(1).max(25).optional(),
    })
    .parse(await c.req.json());
  const data = await lookup(c, s.id);
  if (slugs) {
    data.pages = data.pages.filter((p) => slugs.includes(p.slug));
    if (!slugs.includes("") || data.pages.length !== slugs.length)
      fail(400, "Select the home page and distinct pages from this backup.");
  }
  return restore(c, s.workspace, label, data, "backup.restored");
});
async function restore(
  c: C,
  workspace: string,
  label: string,
  data: z.infer<typeof snapshot>,
  action: string,
) {
  const id = crypto.randomUUID(),
    user = login(c).id;
  const q = [
    query(
      c,
      "INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,created) VALUES(?,?,?,?,?,?,?,?)",
      id,
      workspace,
      label,
      data.site.kind,
      data.site.template,
      data.site.locale,
      data.site.timezone,
      Date.now(),
    ),
  ];
  for (const file of data.resources)
    q.push(
      query(
        c,
        "INSERT INTO site_resources(site,id,name,data,created) VALUES(?,?,?,?,?)",
        id,
        file.id,
        file.name,
        new Uint8Array(Buffer.from(file.data, "base64")),
        Date.now(),
      ),
    );
  for (const asset of data.images) {
    const bytes = Buffer.from(asset.data, "base64");
    await c.env.BUCKET.put("sites/" + id + "/media/" + asset.id, bytes);
    q.push(
      query(
        c,
        "INSERT INTO assets VALUES(?,?,?,?,?,?,?)",
        id,
        asset.id,
        asset.name,
        asset.width,
        asset.height,
        asset.bytes,
        Date.now(),
      ),
    );
    if (asset.folder || asset.alt)
      q.push(
        query(
          c,
          "INSERT INTO media_details VALUES(?,?,?,?,1)",
          id,
          asset.id,
          asset.folder ?? "",
          asset.alt ?? "",
        ),
      );
  }
  for (const p of data.pages) {
    const pageId = crypto.randomUUID();
    q.push(insertPage(c, id, p, user, pageId));
    if (p.locked)
      q.push(
        query(
          c,
          "INSERT INTO page_access(site,page,version,enabled,password) VALUES(?,?,1,1,NULL)",
          id,
          pageId,
        ),
      );
    if (p.archived)
      q.push(
        query(
          c,
          "UPDATE pages SET archived=1,version=2 WHERE site=? AND id=?",
          id,
          pageId,
        ),
      );
  }
  for (const col of data.collections) {
    const cid = col.id;
    q.push(
      query(
        c,
        "INSERT INTO collections VALUES(?,?,?,?)",
        id,
        cid,
        col.name,
        col.fields,
      ),
    );
    for (const item of data.items.filter((it) => it.collection === col.id))
      q.push(
        query(
          c,
          "INSERT INTO collection_items VALUES(?,?,?,?,1)",
          id,
          cid,
          item.id ?? crypto.randomUUID(),
          item.data,
        ),
      );
  }
  if (data.design)
    q.push(
      query(
        c,
        "INSERT INTO site_design VALUES(?,1,?,?,?)",
        id,
        JSON.stringify(data.design),
        user,
        Date.now(),
      ),
    );
  q.push(audit(c, action, workspace, id));
  await c.env.DB.batch(q);
  return c.json({ id }, 201);
}
async function authorizeWorkspace(c: C, id: string) {
  if (
    !(await query(
      c,
      "SELECT 1 FROM workspace_members WHERE workspace=? AND user=?",
      id,
      login(c).id,
    ).first())
  )
    fail(404, "Workspace unavailable.");
}
export async function importSite(c: C) {
  login(c);
  const input = z
    .strictObject({
      workspace: z.uuid(),
      data: z.unknown(),
      name: name.optional(),
      checksum: z.string().length(64).optional(),
    })
    .parse(await c.req.json());
  await authorizeWorkspace(c, input.workspace);
  const json = JSON.stringify(input.data);
  if (!json) fail(400, "Choose a Flow JSON file.");
  const data = validate(json),
    hash = checksum(json);
  if (!input.name)
    return c.json({
      checksum: hash,
      name: data.site.name,
      pages: data.pages.length,
      images: data.images.length,
      collections: data.collections.length,
      items: data.items.length,
    });
  if (input.checksum !== hash)
    fail(409, "The file changed. Preview it again before importing.");
  return restore(c, input.workspace, input.name, data, "site.imported");
}
backups.post("/clone", async (c) => {
  const site = await access(c, "manage");
  const input = z
    .strictObject({ workspace: z.uuid(), name })
    .parse(await c.req.json());
  await authorizeWorkspace(c, input.workspace);
  return restore(
    c,
    input.workspace,
    input.name,
    validate(await capture(c, site), site.id),
    "site.cloned",
  );
});

export async function reviewCopy(c: C, site: Site) {
  const json = await capture(c, site);
  const data = validate(json, site.id);
  return {
    hash: checksum(json),
    pages: data.pages.length,
    images: data.images.length,
    items: data.items.length,
  };
}
export async function approvedCopy(
  c: C,
  site: Site,
  label: string,
  hash: string,
) {
  await authorizeWorkspace(c, site.workspace);
  const json = await capture(c, site);
  if (checksum(json) !== hash)
    fail(409, "Saved content changed. Review a new clone request.");
  return restore(
    c,
    site.workspace,
    label,
    validate(json, site.id),
    "site.clone.approved",
  );
}

backups.get("/backup-schedule", async (c) => {
  const site = await access(c, "manage");
  const schedule = await query(
    c,
    "SELECT version,enabled,keep,due,last_success,last_failure FROM backup_schedules WHERE site=?",
    site.id,
  ).first();
  return c.json(schedule ?? { version: 0, enabled: 0, keep: 7 });
});
backups.post("/backup-schedule", async (c) => {
  const s = await access(c, "manage");
  if (s.archived) fail(409, "Restore this site before scheduling backups.");
  const { version, enabled, keep } = z
    .strictObject({
      version: z.number().int().nonnegative(),
      enabled: z.boolean(),
      keep: z.number().int().min(1).max(30),
    })
    .parse(await c.req.json());
  const actor = login(c).id,
    now = Date.now();
  const [row] = await c.env.DB.batch([
    query(
      c,
      `INSERT INTO backup_schedules(site,actor,version,enabled,keep,due)
 SELECT s.id,w.user,1,?,?,? FROM sites s JOIN workspace_members w ON w.workspace=s.workspace
 WHERE s.id=? AND w.user=? AND s.workspace=? AND s.archived=0 AND w.role IN ('admin','owner')
 AND (?=0 OR EXISTS(SELECT 1 FROM backup_schedules WHERE site=s.id AND version=?))
 ON CONFLICT(site) DO UPDATE SET version=backup_schedules.version+1,enabled=excluded.enabled,keep=excluded.keep,actor=excluded.actor,lease=NULL,
 due=CASE WHEN backup_schedules.enabled=1 AND excluded.enabled=1 THEN backup_schedules.due ELSE excluded.due END
 WHERE backup_schedules.version=?`,
      Number(enabled),
      keep,
      now,
      s.id,
      actor,
      s.workspace,
      version,
      version,
      version,
    ),
    query(
      c,
      "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
      actor,
      "backup.schedule." + (enabled ? keep : "off"),
      s.workspace,
      s.id,
      now,
    ),
  ]);
  if (!row.meta.changes) fail(409, "Schedule changed. Refresh and try again.");
  return c.json({ version: version + 1 });
});

export async function cleanRetired(env: Bindings) {
  const rows = await env.DB.prepare(
    "SELECT site,backup FROM retired_backups LIMIT 20",
  ).all<{ site: string; backup: string }>();
  if (!rows.results.length) return;
  await env.BUCKET.delete(rows.results.map((r) => key(r.site, r.backup)));
  await env.DB.batch(
    rows.results.map((r) =>
      env.DB.prepare(
        "DELETE FROM retired_backups WHERE site=? AND backup=?",
      ).bind(r.site, r.backup),
    ),
  );
}
export async function dailyBackup(env: Bindings, now: number) {
  const c = { env },
    id = crypto.randomUUID();
  const site = await query(
    c,
    `SELECT s.*,p.actor,p.version FROM backup_schedules p JOIN sites s ON s.id=p.site JOIN workspace_members w ON w.workspace=s.workspace AND w.user=p.actor
 WHERE p.enabled=1 AND p.due<=? AND s.archived=0 AND w.role IN ('owner','admin') ORDER BY p.due,s.id LIMIT 1`,
    now,
  ).first<Site & { actor: string; version: number }>();
  if (!site) return;
  const claimed = await query(
    c,
    "UPDATE backup_schedules SET lease=?,due=? WHERE site=? AND enabled=1 AND version=? AND due<=?",
    id,
    now + 1800000,
    site.id,
    site.version,
    now,
  ).run();
  if (!claimed.meta.changes) return;
  try {
    const values = await prepareBackup(env, site, id);
    const [inserted] = await env.DB.batch([
      query(
        c,
        `INSERT INTO backups SELECT ?,?,?,?,?,?,?,? FROM backup_schedules p JOIN sites s ON p.site=s.id JOIN workspace_members w ON w.workspace=s.workspace AND w.user=p.actor
 WHERE p.site=? AND p.lease=? AND s.archived=0 AND s.workspace=? AND p.enabled=1 AND w.role IN ('admin','owner')`,
        ...values,
        site.id,
        id,
        site.workspace,
      ),
      query(
        c,
        "INSERT INTO backup_kinds SELECT ?,?,'daily' WHERE changes()=1",
        site.id,
        id,
      ),
      query(
        c,
        "INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT ?,?,?,?,? WHERE changes()=1",
        site.actor,
        "backup.daily." + id,
        site.workspace,
        site.id,
        now,
      ),
      query(
        c,
        `INSERT INTO retired_backups(site,backup)
 SELECT b.site,b.id FROM backups b JOIN backup_kinds k ON k.site=b.site AND k.backup=b.id
 WHERE b.site=? AND k.kind='daily' AND EXISTS(SELECT 1 FROM backups WHERE site=? AND id=?)
 ORDER BY (b.id=?) DESC,b.created DESC,b.id DESC LIMIT -1 OFFSET (SELECT keep FROM backup_schedules WHERE site=?)`,
        site.id,
        site.id,
        id,
        id,
        site.id,
      ),
      query(
        c,
        "DELETE FROM backups WHERE site=? AND id IN (SELECT backup FROM retired_backups WHERE site=?)",
        site.id,
        site.id,
      ),
      query(
        c,
        "UPDATE backup_schedules SET last_success=?,last_failure=NULL,lease=NULL,due=? WHERE lease=? AND site=? AND EXISTS(SELECT 1 FROM backups WHERE site=? AND id=?)",
        now,
        now + 86400000,
        id,
        site.id,
        site.id,
        id,
      ),
    ]);
    if (!inserted.meta.changes) await env.BUCKET.delete(key(site.id, id));
  } catch {
    // A response can be lost after the commit. Only remove bytes when the lease still belongs to this attempt.
    const failed = await query(
      c,
      "UPDATE backup_schedules SET last_failure=?,due=?,lease=NULL WHERE site=? AND lease=?",
      now,
      now + 3600000,
      site.id,
      id,
    ).run();
    if (failed.meta.changes) await env.BUCKET.delete(key(site.id, id));
  }
}

import { z } from "zod";
import { login, query, fail, type C } from "./service";
import type { Destination, Notice } from "../../packages/core/navigation";

const pageOffset = z.coerce.number().int().min(0).max(100000).default(0);
export async function searchContent(c: C) {
  const user = login(c).id;
  const { term, offset } = z
    .strictObject({
      term: z.string().trim().min(1).max(100),
      offset: pageOffset,
    })
    .parse(await c.req.json());
  const result = await query(
    c,
    `WITH allowed AS MATERIALIZED (
 SELECT id FROM sites WHERE archived=0 AND (workspace IN (SELECT workspace FROM workspace_members WHERE user=?) OR id IN (SELECT site FROM site_members WHERE user=?))
 ), matches(site,kind,id,label,detail) AS (
 SELECT p.site,p.kind,p.id,p.title,'/'||p.slug FROM allowed a JOIN pages p ON p.site=a.id WHERE p.archived=0
 UNION ALL SELECT x.site,'collection',x.id,x.name,'Collection' FROM allowed a JOIN collections x ON x.site=a.id
 UNION ALL SELECT x.site,'image',x.id,x.name,coalesce(m.folder,'')||' '||coalesce(m.alt,'') FROM allowed a JOIN assets x ON x.site=a.id LEFT JOIN media_details m ON m.site=x.site AND m.asset=x.id
 UNION ALL SELECT x.site,'file',x.id,x.name,substr(x.id,66) FROM allowed a JOIN site_resources x ON x.site=a.id
 )
 SELECT * FROM matches WHERE instr(lower(label),lower(?)) OR instr(lower(detail),lower(?))
 ORDER BY lower(label)=lower(?) DESC, label COLLATE NOCASE,site,kind,id LIMIT 21 OFFSET ?`,
    user,
    user,
    term.normalize("NFC"),
    term.normalize("NFC"),
    term.normalize("NFC"),
    offset,
  ).all<Destination>();
  c.header("Cache-Control", "private, no-store");
  return c.json({
    items: result.results.slice(0, 20),
    more: result.results.length > 20,
  });
}

// Operational summaries never include destinations, answers, or private document data.
const summaries = `WITH managed AS MATERIALIZED (
 SELECT s.id,s.name FROM sites s JOIN workspace_members m ON m.workspace=s.workspace
 WHERE m.user=? AND m.role IN ('owner','admin') AND s.archived=0
 ), notices(site,kind,total,stamp) AS (
 SELECT x.site,'forms',count(*),max(x.submitted) FROM managed m JOIN form_submissions x ON x.site=m.id WHERE x.submitted>=? GROUP BY x.site
 UNION ALL SELECT x.site,'backup',1,x.last_failure FROM managed m JOIN backup_schedules x ON x.site=m.id WHERE x.enabled=1 AND x.last_failure>coalesce(x.last_success,0)
 UNION ALL SELECT x.site,'schedule',count(*),max(x.updated) FROM managed m JOIN scheduled_publications x ON x.site=m.id WHERE x.state IN ('failed','conflict','revoked') AND x.updated>=? GROUP BY x.site
 UNION ALL SELECT x.site,'delivery',count(*),max(x.due) FROM managed m JOIN form_delivery x ON x.site=m.id WHERE x.state='failed' GROUP BY x.site
 UNION ALL SELECT x.site,'release',count(*),max(x.due) FROM managed m JOIN release_events x ON x.site=m.id WHERE x.state='failed' GROUP BY x.site
 )`;
export async function notifications(c: C) {
  const user = login(c).id,
    offset = pageOffset.parse(c.req.query("offset"));
  const now = Date.now();
  const result = await query(
    c,
    summaries +
      ` SELECT n.*,m.name,r.acknowledged FROM notices n JOIN managed m ON n.site=m.id
 LEFT JOIN notifications r ON r.site=n.site AND r.user=? AND r.kind=n.kind AND r.stamp=n.stamp AND r.total=n.total
 ORDER BY n.kind='forms',n.stamp DESC,n.site,n.kind LIMIT 21 OFFSET ?`,
    user,
    now - 86400000,
    now - 7 * 86400000,
    user,
    offset,
  ).all<Notice>();
  c.header("Cache-Control", "private, no-store");
  return c.json({
    items: result.results.slice(0, 20),
    more: result.results.length > 20,
    asOf: now,
  });
}

export async function acknowledge(c: C) {
  const user = login(c).id;
  const input = z
    .strictObject({
      site: z.uuid(),
      kind: z.enum(["forms", "backup", "schedule", "delivery", "release"]),
      stamp: z.int().nonnegative(),
      total: z.int().positive(),
    })
    .parse(await c.req.json());
  const now = Date.now();
  // Rebuild the summary under the caller's current permissions in the write itself.
  const saved = await query(
    c,
    summaries +
      ` INSERT INTO notifications(site,user,kind,stamp,total,acknowledged)
    SELECT n.site,?,n.kind,n.stamp,n.total,? FROM notices n WHERE n.site=? AND n.kind=? AND n.stamp=? AND n.total=?
    ON CONFLICT(site,user,kind) DO UPDATE SET stamp=excluded.stamp,total=excluded.total,acknowledged=excluded.acknowledged
    WHERE notifications.stamp<>excluded.stamp OR notifications.total<>excluded.total
    RETURNING acknowledged`,
    user,
    now - 86400000,
    now - 7 * 86400000,
    user,
    now,
    input.site,
    input.kind,
    input.stamp,
    input.total,
  ).first();
  if (!saved)
    fail(
      409,
      "This notification changed or was already read. Refresh notifications.",
    );
  return c.json(saved);
}

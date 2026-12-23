import { z } from "zod";
import { login, query, type C } from "./service";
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
export async function notifications(c: C) {
  const user = login(c).id,
    offset = pageOffset.parse(c.req.query("offset"));
  const now = Date.now();
  const result = await query(
    c,
    `WITH managed AS MATERIALIZED (
 SELECT s.id,s.name FROM sites s JOIN workspace_members m ON m.workspace=s.workspace
 WHERE m.user=? AND m.role IN ('owner','admin') AND s.archived=0
 ), notices(site,kind,total,stamp) AS (
 SELECT x.site,'forms',count(*),max(x.submitted) FROM managed m JOIN form_submissions x ON x.site=m.id WHERE x.submitted>=? GROUP BY x.site
 UNION ALL SELECT x.site,'backup',1,x.last_failure FROM managed m JOIN backup_schedules x ON x.site=m.id WHERE x.enabled=1 AND x.last_failure>coalesce(x.last_success,0)
 UNION ALL SELECT x.site,'schedule',count(*),max(x.updated) FROM managed m JOIN scheduled_publications x ON x.site=m.id WHERE x.state IN ('failed','conflict','revoked') AND x.updated>=? GROUP BY x.site
 UNION ALL SELECT x.site,'delivery',count(*),max(x.due) FROM managed m JOIN form_delivery x ON x.site=m.id WHERE x.state='failed' GROUP BY x.site
 UNION ALL SELECT x.site,'release',count(*),max(x.due) FROM managed m JOIN release_events x ON x.site=m.id WHERE x.state='failed' GROUP BY x.site
 ) SELECT n.*,m.name FROM notices n JOIN managed m ON n.site=m.id ORDER BY kind='forms',stamp DESC,site,kind LIMIT 21 OFFSET ?`,
    user,
    now - 86400000,
    now - 7 * 86400000,
    offset,
  ).all<Notice>();
  c.header("Cache-Control", "private, no-store");
  return c.json({
    items: result.results.slice(0, 20),
    more: result.results.length > 20,
    asOf: now,
  });
}

import { DurableObject } from "cloudflare:workers";
import type { Observation, Report, Count } from "../../packages/core/analytics";
const dayMs = 86400000;
export class SiteInsights extends DurableObject {
  private db = this.ctx.storage.sql;
  private initialized = false;
  private init() {
    if (this.initialized) return;
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,enabled INTEGER,version INTEGER); INSERT OR IGNORE INTO settings VALUES(1,0,0); CREATE TABLE IF NOT EXISTS counts(day INTEGER,path TEXT,dimension TEXT,label TEXT,views INTEGER,forms INTEGER,elapsed INTEGER,PRIMARY KEY(day,path,dimension,label)) WITHOUT ROWID;",
    );
    this.initialized = true;
  }
  private status() {
    this.init();
    const row = this.db
      .exec<{ version: number; enabled: number }>(
        "SELECT version,enabled FROM settings WHERE id=1",
      )
      .one();
    return { version: row.version, enabled: !!row.enabled };
  }
  configure(enabled: boolean, version: number) {
    if (this.status().version !== version) return false;
    this.db.exec(
      "UPDATE settings SET enabled=?,version=version+1 WHERE id=1",
      Number(enabled),
    );
    return true;
  }
  async record(hit: Observation) {
    if (!this.status().enabled) return;
    const day = Math.floor(Date.now() / dayMs);
    const values = hit.form
      ? { total: "all" }
      : {
          total: "all",
          devices: hit.device,
          countries: hit.country,
          sources: hit.source,
          referrers: hit.referrer,
        };
    this.ctx.storage.transactionSync(() => {
      for (const [key, label] of Object.entries(values))
        this.db.exec(
          "INSERT INTO counts VALUES(?,?,?,?,?,?,?) ON CONFLICT(day,path,dimension,label) DO UPDATE SET views=views+excluded.views,forms=forms+excluded.forms,elapsed=elapsed+excluded.elapsed",
          day,
          hit.path,
          key,
          label,
          hit.form ? 0 : 1,
          hit.form ? 1 : 0,
          hit.form ? 0 : hit.elapsed,
        );
    });
    if ((await this.ctx.storage.getAlarm()) === null)
      await this.ctx.storage.setAlarm((day + 1) * dayMs);
  }
  async alarm() {
    this.init();
    const day = Math.floor(Date.now() / dayMs);
    this.db.exec("DELETE FROM counts WHERE day<?", day - 29);
    if (this.db.exec("SELECT 1 FROM counts LIMIT 1").toArray().length)
      await this.ctx.storage.setAlarm((day + 1) * dayMs);
  }
  report(days: number, path?: string): Report {
    const state = this.status();
    const start = Math.floor(Date.now() / dayMs) - days + 1;
    const where =
      " FROM counts WHERE day>=? " + (path === undefined ? "" : "AND path=? ");
    const args = path === undefined ? [start] : [start, path];
    const total = this.db
      .exec<{ views: number; forms: number; elapsed: number }>(
        "SELECT coalesce(sum(views),0) views,coalesce(sum(forms),0) forms,coalesce(sum(elapsed),0) elapsed" +
          where +
          "AND dimension='total'",
        ...args,
      )
      .one();
    const date = (day: number) =>
      new Date(day * dayMs).toISOString().slice(0, 10);
    const previous =
      days <= 15
        ? {
            from: date(start - days),
            through: date(start - 1),
            ...this.db
              .exec<{ views: number; forms: number }>(
                "SELECT coalesce(sum(views),0) views,coalesce(sum(forms),0) forms" +
                  where +
                  "AND dimension='total' AND day<?",
                start - days,
                ...(path === undefined ? [] : [path]),
                start,
              )
              .one(),
          }
        : null;
    const group = (
      dimension: string,
      column = "label",
      order = "views DESC,1 ASC LIMIT 20",
    ) =>
      this.db
        .exec<Count>(
          "SELECT " +
            column +
            " AS label,sum(views) views,sum(forms) forms" +
            where +
            "AND dimension=? GROUP BY 1 ORDER BY " +
            order,
          ...args,
          dimension,
        )
        .toArray();
    return {
      ...state,
      days,
      path: path ?? null,
      from: date(start),
      through: date(start + days - 1),
      previous,
      views: total.views,
      forms: total.forms,
      averageMs: total.views ? Math.round(total.elapsed / total.views) : null,
      pages: group("total", "path"),
      trend: group("total", "date(day*86400,'unixepoch')", "1 ASC"),
      sources: group("sources"),
      referrers: group("referrers"),
      devices: group("devices"),
      countries: group("countries"),
    };
  }
}

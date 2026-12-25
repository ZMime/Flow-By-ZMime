import { DatabaseSync } from "node:sqlite";
import { it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
it("preserves multiple sites and drafts across an interrupted schema upgrade and retry", () => {
  const files = readdirSync("migrations")
    .filter((p) => p.endsWith(".sql"))
    .sort();
  const db = new DatabaseSync(":memory:");
  db.exec(
    "PRAGMA foreign_keys=ON; CREATE TABLE applied (name TEXT PRIMARY KEY)",
  );
  function apply(file: string, interrupt = false) {
    if (db.prepare("SELECT name FROM applied WHERE name=?").get(file)) return;
    db.exec("BEGIN");
    try {
      const migration = readFileSync("migrations/" + file, "utf8");
      // Updates to source rows replace only their own derived index entries.
      // Reject deletion during migration and any unreviewed trigger cleanup.
      const statements = migration.replace(
        /^CREATE TRIGGER (catalog_\w+_update|clear_collaborator_role) AFTER UPDATE(?: OF role)? ON (\w+) BEGIN\n([^]*?)^END;/gm,
        (trigger: string, _name: string, source: string) => {
          const reviewed: Record<string, [string[], string]> = {
            pages: [
              [
                "form_fields",
                "forms",
                "navigation_menus",
                "component_instances",
                "translations",
                "redirects",
                "seo_metadata",
              ],
              "site=OLD.site AND page=OLD.id",
            ],
            collections: [
              ["collection_fields"],
              "site=OLD.site AND collection=OLD.id",
            ],
            site_design: [
              ["components", "design_tokens", "styles"],
              "site=OLD.site",
            ],
            site_resources: [["fonts"], "site=OLD.site AND id=OLD.id"],
            site_extensions: [
              ["plugins", "plugin_settings", "webhooks"],
              "site=OLD.site",
            ],
            site_members: [
              ["collaborator_roles"],
              "site=NEW.site AND user=NEW.user",
            ],
          };
          if (!reviewed[source]) return trigger;
          const [tables, predicate] = reviewed[source];
          for (const table of tables)
            trigger = trigger.replace(
              "DELETE FROM " + table + " WHERE " + predicate + ";",
              "",
            );
          return trigger;
        },
      );
      expect(statements).not.toMatch(/\b(DROP|TRUNCATE|DELETE\s+FROM)\b/i);
      db.exec(migration);
      if (interrupt) throw Error("interrupted");
      db.prepare("INSERT INTO applied VALUES(?)").run(file);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  apply(files[0]);
  db.exec(`INSERT INTO users (id,name,email,password) VALUES ('u','Owner','owner@example.org','unusable');
 INSERT INTO installations VALUES(1,'u','https://admin.example.org',1);
 INSERT INTO workspaces VALUES ('w','Agency');
 INSERT INTO workspace_members VALUES ('w','u','owner');
 INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,archived,created) VALUES('a','w','One','Blog','Studio','en','UTC',0,1),('b','w','Two','Blog','Blank','en','UTC',0,2);`);
  apply(files[1]);
  db.exec(
    `INSERT INTO pages(site,id,kind,slug,title,document,author,updated) VALUES ('a','p','page','','One','{"schema":1,"blocks":[],"description":"original","noindex":false}','u',1),('b','p','page','','Two','{"schema":1,"blocks":[],"description":"other","noindex":false}','u',1)`,
  );
  const before = () =>
    db
      .prepare(
        "SELECT site,id,kind,slug,title,document,version,archived,author,updated FROM pages ORDER BY site",
      )
      .all();
  const snapshot = before();
  expect(() => apply(files[2], true)).toThrow("interrupted");
  expect(
    db.prepare("SELECT name FROM sqlite_master WHERE name='releases'").get(),
  ).toBeUndefined();
  for (const file of files.slice(0, 37)) apply(file);
  db.exec(
    "INSERT INTO collections VALUES('a','c','Data','[]'); INSERT INTO collection_items VALUES('a','c','i','[]',7)",
  );
  expect(() => apply("0038_catalog.sql", true)).toThrow("interrupted");
  expect(
    db
      .prepare("SELECT name FROM sqlite_schema WHERE name='translations'")
      .get(),
  ).toBeUndefined();
  apply("0038_catalog.sql");
  apply("0039_delegation.sql");
  db.exec(`INSERT INTO audit_logs(actor,action,created) VALUES('u','login',10),('u','login.oidc',20);
    INSERT INTO mcp_connections VALUES('g','a','u','https://admin.example.org','g','client','read');
    INSERT INTO oauth_sessions(connection,client,registration,consent,resource,scope,epoch,challenge,code,expires)
    VALUES('g','client','registration','consent','resource','flow:read',0,'challenge','code',100);
    INSERT INTO releases VALUES('a','rel',1,'u',1,1,'base');
    INSERT INTO scheduled_publications VALUES('a','rel','u',NULL,100,5,'pending')`);
  expect(() => apply("0040_operations.sql", true)).toThrow("interrupted");
  expect(
    db
      .prepare("SELECT name FROM sqlite_schema WHERE name='usage_counters'")
      .get(),
  ).toBeUndefined();
  for (let run = 0; run < 2; run++) for (const file of files) apply(file);
  expect(db.prepare("SELECT * FROM accounts").get()).toEqual({
    user: "u",
    last_login: 20,
    method: "login.oidc",
  });
  expect(
    db.prepare("SELECT * FROM usage_counters ORDER BY site").all(),
  ).toEqual([
    { site: "a", pages: 1, records: 1, revisions: 1 },
    { site: "b", pages: 1, records: 0, revisions: 0 },
  ]);
  expect(db.prepare("SELECT site,state FROM publishing_jobs").all()).toEqual([
    { site: "a", state: "pending" },
  ]);
  expect(
    db.prepare("SELECT site,client,scope FROM oauth_authorizations").all(),
  ).toEqual([{ site: "a", client: "client", scope: "flow:read" }]);
  expect(db.prepare("SELECT enabled FROM feature_flags").all()).toEqual([
    { enabled: 1 },
    { enabled: 1 },
  ]);
  expect(before()).toEqual(snapshot);
  expect(
    db.prepare("SELECT site,description FROM seo_metadata ORDER BY site").all(),
  ).toEqual([
    { site: "a", description: "original" },
    { site: "b", description: "other" },
  ]);
  expect(
    db.prepare("SELECT version,recorded FROM collection_item_versions").all(),
  ).toEqual([{ version: 7, recorded: null }]);
  expect(db.prepare("SELECT * FROM page_versions").all()).toHaveLength(2);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  expect(() =>
    db.exec(
      "INSERT INTO audit_logs(actor,workspace,site,action,created) VALUES('u','bad','a','test',1)",
    ),
  ).toThrow();
  db.close();
});

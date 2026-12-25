import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

function installation(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON");
  for (const file of readdirSync("migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    db.exec(readFileSync("migrations/" + file, "utf8"));
  for (const id of ["one", "two"]) {
    db.prepare(
      "INSERT INTO users(id,name,email,password) VALUES(?,?,?,'fixture')",
    ).run(id, id, id + "@example.invalid");
    db.prepare("INSERT INTO workspaces VALUES(?,?)").run(id, id);
    db.prepare("INSERT INTO workspace_members VALUES(?,?,'owner')").run(id, id);
    db.prepare(
      "INSERT INTO sites(id,workspace,name,kind,template,locale,timezone,archived,created) VALUES(?,?,'Home','Blog','Blank','en','UTC',0,1)",
    ).run(id, id);
  }
  return db;
}
test("installation and identity records enforce uniqueness, role scope and membership", (t) => {
  const db = installation(t);
  db.exec(`INSERT INTO installations VALUES(1,'one','https://example.invalid',1);
 INSERT INTO sessions VALUES('first','one',0,2);
 INSERT INTO site_members VALUES('two','one','viewer');`);
  for (const sql of [
    "INSERT INTO installations VALUES(2,'two','https://other.invalid',2)",
    "INSERT INTO users(id,name,email,password) VALUES('other','Other','one@example.invalid','fixture')",
    "INSERT INTO sessions VALUES('first','two',1,3)",
    "INSERT INTO sessions VALUES('other','unknown',0,1)",
    "INSERT INTO workspace_members VALUES('one','two','viewer')",
    "INSERT INTO site_members VALUES('one','two','owner')",
    "INSERT INTO site_members VALUES('two','one','editor')",
    "INSERT INTO audit_logs(actor,action,workspace,site,created) VALUES('one','test','one','two',1)",
    "DELETE FROM workspaces WHERE id='one'",
  ])
    assert.throws(() => db.exec(sql), /constraint failed/i, sql);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
test("two tenants can reuse local identifiers without sharing history, assets, backups or grants", (t) => {
  const db = installation(t);
  for (const site of ["one", "two"]) {
    db.prepare(
      "INSERT INTO pages(site,id,kind,slug,title,document,author,updated) VALUES(?,'home','page','',?,'{}',?,1)",
    ).run(site, site, site);
    db.prepare("INSERT INTO collections VALUES(?,'list','List','[]')").run(
      site,
    );
    db.prepare("INSERT INTO collection_items VALUES(?,'list','item',?,1)").run(
      site,
      site,
    );
    db.prepare("INSERT INTO assets VALUES(?,'image',?,16,16,32,1)").run(
      site,
      site,
    );
    db.prepare("INSERT INTO releases VALUES(?,'live',1,?,1,1,?)").run(
      site,
      site,
      site,
    );
    db.prepare("INSERT INTO backups VALUES(?,'copy',1,?,1,1,1,1)").run(
      site,
      site,
    );
    db.prepare(
      "INSERT INTO mcp_connections VALUES(?,?,?,'https://issuer.invalid','subject','client','read')",
    ).run(site, site, site);
  }
  db.exec(`UPDATE pages SET title='updated',version=2 WHERE site='one' AND id='home' AND version=1;
 UPDATE collection_items SET data='updated',version=2 WHERE site='one' AND collection='list' AND id='item' AND version=1;
 DELETE FROM mcp_connections WHERE site='one';`);
  assert.equal(
    db
      .prepare(
        "UPDATE pages SET title='stale' WHERE site='one' AND id='home' AND version=1",
      )
      .run().changes,
    0,
  );
  const row = db
    .prepare(
      `SELECT v.title,i.data,a.name,r.base,b.checksum,m.user
 FROM page_versions v JOIN collection_items i USING(site) JOIN assets a USING(site)
 JOIN releases r USING(site) JOIN backups b USING(site) JOIN mcp_connections m USING(site)
 WHERE v.site='two' AND v.version=1`,
    )
    .get();
  assert.deepEqual(Object.values(row), Array(6).fill("two"));
  assert.equal(
    db.prepare("SELECT count(*) n FROM page_versions WHERE site='two'").get().n,
    1,
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM page_versions WHERE site='one'").get().n,
    2,
  );
  assert.equal(
    db
      .prepare(
        "SELECT count(*) n FROM audit_logs WHERE site='one' AND workspace='one'",
      )
      .get().n,
    2,
  );
  db.exec(`INSERT INTO collections VALUES('one','private','Private','[]');
 INSERT INTO releases VALUES('one','private',1,'one',1,1,'base');
 INSERT INTO pages(site,id,kind,slug,title,document,author,updated) VALUES('one','private','post','blog/story','Test','{}','one',1);`);
  for (const sql of [
    "INSERT INTO collection_items VALUES('two','private','other','{}',1)",
    "INSERT INTO page_versions VALUES('two','private',2,'Test','story','{}','two',1)",
    "INSERT INTO page_access VALUES('two','private',1,0,NULL)",
    "INSERT INTO release_contents VALUES('two','private','{}')",
    "INSERT INTO scheduled_publications VALUES('two','private','two',NULL,1,1,'pending')",
    "INSERT INTO assets VALUES('missing','image','file',1,1,1,1)",
    "INSERT INTO backups VALUES('missing','copy',1,'checksum',1,1,1,1)",
    "INSERT INTO mcp_connections VALUES('third','missing','one','issuer','subject','client','read')",
  ])
    assert.throws(() => db.exec(sql), /foreign key constraint/i, sql);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("relational indexes follow source revisions without crossing tenant or workspace boundaries", (t) => {
  const db = installation(t);
  const one = (sql, ...params) => db.prepare(sql).get(...params);
  for (const id of ["one", "two"]) {
    const doc = {
      language: "fr",
      translationKey: "group",
      description: id,
      search: { title: id, canonical: "home" },
      redirects: [{ from: "old", status: 301 }],
      blocks: [
        { id: "nav", tag: "nav", label: id },
        { id: "card", instance: { component: "component" } },
        {
          id: "form",
          form: {
            fields: [{ label: "Message", type: "text", required: true }],
          },
        },
      ],
    };
    const lib = {
      components: [{ id: "component", name: id, blocks: [{ tag: "p" }] }],
      tokens: [{ id: "green", name: "Green", color: "#003322" }],
      classes: [{ id: "style", name: id }],
    };
    db.prepare(
      "INSERT INTO pages(site,id,kind,slug,title,document,author,updated) VALUES(?,'home','page','',?,?,?,1)",
    ).run(id, id, JSON.stringify(doc), id);
    db.prepare("INSERT INTO site_design VALUES(?,1,?,?,1)").run(
      id,
      JSON.stringify(lib),
      id,
    );
    db.prepare("INSERT INTO collections VALUES(?,'list','List',?)").run(
      id,
      JSON.stringify([{ type: "text", label: id }]),
    );
    db.prepare(
      "INSERT INTO collection_items VALUES(?,'list','row','[1]',1)",
    ).run(id);
    db.prepare(
      "INSERT INTO workspace_layouts VALUES(?,'template',?,1,?,1)",
    ).run(id, id, JSON.stringify(doc));
    db.prepare(
      "INSERT INTO site_resources VALUES(?,'demo.woff2',?,X'01',1,1)",
    ).run(id, id);
    db.prepare("INSERT INTO assets VALUES(?,'image','Cover',1,1,1,1)").run(id);
    db.prepare("INSERT INTO media_details VALUES(?,'image',?,'Cover',1)").run(
      id,
      id,
    );
    db.prepare("INSERT INTO releases VALUES(?,'release',1,?,1,1,'base')").run(
      id,
      id,
    );
    db.prepare("INSERT INTO release_contents VALUES(?,'release',?)").run(
      id,
      JSON.stringify({ files: [{ key: "index.html", hash: id }] }),
    );
    db.prepare("INSERT INTO site_extensions VALUES(?,1,?)").run(
      id,
      JSON.stringify([
        {
          enabled: true,
          manifest: {
            id: "extension",
            name: id,
            version: 1,
            webhook: "release.built",
          },
        },
      ]),
    );
  }
  db.exec(`UPDATE pages SET document='{"description":"Changed","blocks":[]}',version=2 WHERE site='one';
 UPDATE site_design SET version=2,data='{"components":[],"tokens":[],"classes":[]}' WHERE site='one';
 UPDATE collections SET fields='[]' WHERE site='one';
 UPDATE collection_items SET version=2,data='[2]' WHERE site='one';
 UPDATE site_extensions SET registry='[]',version=2 WHERE site='one';
 UPDATE site_resources SET name='changed' WHERE site='one';
 UPDATE media_details SET folder='new' WHERE site='one';`);
  for (const table of [
    "components",
    "styles",
    "design_tokens",
    "forms",
    "form_fields",
    "navigation_menus",
    "redirects",
    "component_instances",
    "plugins",
    "plugin_settings",
    "webhooks",
    "collection_fields",
  ]) {
    assert.equal(one("SELECT count(*) total FROM " + table).total, 1, table);
    assert.equal(one("SELECT site FROM " + table).site, "two", table);
  }
  assert.equal(
    one("SELECT description FROM seo_metadata WHERE site='one'").description,
    "Changed",
  );
  assert.equal(
    one("SELECT group_key FROM translations WHERE site='two'").group_key,
    "group",
  );
  assert.equal(one("SELECT count(*) n FROM locales WHERE site='two'").n, 2);
  assert.equal(
    one("SELECT count(*) n FROM asset_folders WHERE site='one'").n,
    2,
  );
  assert.equal(
    one("SELECT digest FROM release_files WHERE site='one'").digest,
    "one",
  );
  assert.equal(one("SELECT name FROM fonts WHERE site='one'").name, "changed");
  assert.equal(
    one("SELECT elements FROM page_templates WHERE workspace='two'").elements,
    3,
  );
  assert.equal(
    one("SELECT name FROM component_versions WHERE site='one' AND version=1")
      .name,
    "one",
  );
  assert.equal(
    one(
      "SELECT data FROM collection_item_versions WHERE site='one' AND version=1",
    ).data,
    "[1]",
  );
  assert.equal(
    one("SELECT count(*) n FROM collection_item_versions WHERE site='two'").n,
    1,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO form_fields VALUES('one','home','form',1,'test','text',1)",
      ),
    /foreign key/i,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO component_versions VALUES('two',2,'component','Other',1)",
      ),
    /foreign key/i,
  );
  assert.throws(
    () => db.exec("INSERT INTO plugin_settings VALUES('one','extension',1)"),
    /foreign key/i,
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

test("operations keep OAuth consent, history and counters scoped to the correct site", (t) => {
  const db = installation(t);
  db.exec(`INSERT INTO installations VALUES(1,'one','https://admin.invalid',1);
 INSERT INTO domains VALUES('one','www.example.org','plan',1),('two','www.example.org','plan',1);
 INSERT INTO notifications VALUES('one','one','forms',2,1,3),('two','two','forms',2,1,3);
 INSERT INTO collections VALUES('two','collection','Products','[]');
 INSERT INTO collection_items VALUES('two','collection','item','[]',1);
 UPDATE collection_items SET version=version+1 WHERE site='two';
 INSERT INTO mcp_connections VALUES('c','one','one','https://admin.invalid','c','client','read');
 INSERT INTO oauth_sessions(connection,client,registration,consent,resource,scope,epoch,challenge,code,expires)
 VALUES('c','client','r','consent','resource','flow:read',0,'challenge','code',10);
 INSERT INTO releases VALUES('one','job',1,'one',1,1,'base');
 INSERT INTO scheduled_publications VALUES('one','job','one',NULL,2,3,'pending');
 UPDATE scheduled_publications SET state='cancelled',updated=4 WHERE site='one'`);
  assert.deepEqual(
    db
      .prepare("SELECT records,revisions FROM usage_counters ORDER BY site")
      .all()
      .map((r) => [r.records, r.revisions]),
    [
      [0, 0],
      [1, 2],
    ],
  );
  assert.deepEqual(
    db
      .prepare("SELECT state FROM publishing_jobs WHERE site='one' ORDER BY id")
      .all()
      .map((r) => r.state),
    ["pending", "cancelled"],
  );
  for (const sql of [
    "UPDATE oauth_authorizations SET site='two' WHERE connection='c'",
    "UPDATE oauth_authorizations SET registration='wrong' WHERE connection='c'",
    "INSERT INTO publishing_jobs(site,release,state,due,recorded) VALUES('two','job','pending',0,2)",
    "INSERT INTO notifications VALUES('one','missing','forms',1,1,1)",
    "INSERT INTO domains VALUES('one','www.example.org','another',3)",
    "INSERT INTO accounts(user) VALUES('unknown')",
    "INSERT INTO feature_flags VALUES(1,'publish',1)",
    "INSERT INTO update_history VALUES(1,1,1,'1','stable','local','verified',NULL)",
    "UPDATE usage_counters SET records=-1 WHERE site='one'",
  ])
    assert.throws(() => db.exec(sql), /constraint/i);
  db.exec("DELETE FROM mcp_connections WHERE id='c'");
  assert.equal(
    db.prepare("SELECT count(*) n FROM oauth_authorizations").get().n,
    0,
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});

CREATE TABLE integration_keys (
 id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(id), actor TEXT NOT NULL REFERENCES users(id),
 epoch INTEGER NOT NULL, digest TEXT NOT NULL UNIQUE, label TEXT NOT NULL,
 scope TEXT NOT NULL CHECK(scope IN ('usage','drafts')), expires INTEGER NOT NULL
);
CREATE INDEX integration_site ON integration_keys(site,expires);

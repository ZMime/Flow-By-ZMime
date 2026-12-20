CREATE TABLE releases (
 site TEXT NOT NULL REFERENCES sites(id), id TEXT NOT NULL, created INTEGER NOT NULL, actor TEXT NOT NULL REFERENCES users(id),
 files INTEGER NOT NULL, bytes INTEGER NOT NULL, base TEXT NOT NULL,
 PRIMARY KEY(site,id)
);
CREATE INDEX site_releases ON releases(site,created);

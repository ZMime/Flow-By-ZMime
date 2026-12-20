CREATE TABLE backups (
 site TEXT NOT NULL REFERENCES sites(id),id TEXT NOT NULL, created INTEGER NOT NULL,
 checksum TEXT NOT NULL,bytes INTEGER NOT NULL,pages INTEGER NOT NULL,images INTEGER NOT NULL,
 collections INTEGER NOT NULL, PRIMARY KEY(site,id)
);
CREATE INDEX site_backups ON backups(site,created);

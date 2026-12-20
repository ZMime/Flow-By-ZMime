CREATE TABLE release_contents (
 site TEXT NOT NULL, release TEXT NOT NULL, manifest TEXT NOT NULL,
 PRIMARY KEY(site,release),FOREIGN KEY(site,release) REFERENCES releases(site,id)
);
CREATE TABLE scheduled_publications (
 site TEXT NOT NULL, release TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id),
 expected TEXT, due INTEGER NOT NULL, updated INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','running','cancelled','published','conflict','failed','revoked')),
 PRIMARY KEY(site,release),FOREIGN KEY(site,release) REFERENCES releases(site,id)
);
CREATE INDEX publication_due ON scheduled_publications(state,due);
CREATE UNIQUE INDEX pending_site ON scheduled_publications(site) WHERE state IN ('pending','running');

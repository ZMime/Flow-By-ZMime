CREATE TABLE pages (
 site TEXT NOT NULL REFERENCES sites(id), id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('page','post')), slug TEXT NOT NULL, title TEXT NOT NULL,
 document TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0,
 author TEXT NOT NULL REFERENCES users(id), updated INTEGER NOT NULL,
 PRIMARY KEY(site,id), UNIQUE(site,slug), CHECK(slug<>'' OR archived=0)
);
CREATE TABLE page_versions (
 site TEXT NOT NULL, page TEXT NOT NULL, version INTEGER NOT NULL,
 title TEXT NOT NULL, slug TEXT NOT NULL, document TEXT NOT NULL,
 author TEXT NOT NULL REFERENCES users(id), created INTEGER NOT NULL,
 PRIMARY KEY(site,page,version), FOREIGN KEY(site,page) REFERENCES pages(site,id)
);
CREATE TRIGGER page_create AFTER INSERT ON pages BEGIN
 INSERT INTO page_versions VALUES(NEW.site,NEW.id,NEW.version,NEW.title,NEW.slug,NEW.document,NEW.author,NEW.updated);
 INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT NEW.author,'page.created',workspace,id,NEW.updated FROM sites WHERE id=NEW.site;
END;
CREATE TRIGGER page_save AFTER UPDATE ON pages BEGIN
 INSERT INTO page_versions VALUES(NEW.site,NEW.id,NEW.version,NEW.title,NEW.slug,NEW.document,NEW.author,NEW.updated);
 INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT NEW.author,'page.updated',workspace,id,NEW.updated FROM sites WHERE id=NEW.site;
END;
CREATE TABLE assets (
 site TEXT NOT NULL REFERENCES sites(id), id TEXT NOT NULL, name TEXT NOT NULL,
 width INTEGER NOT NULL,height INTEGER NOT NULL, bytes INTEGER NOT NULL,created INTEGER NOT NULL,
 PRIMARY KEY(site,id)
);
CREATE TABLE collections (
 site TEXT NOT NULL REFERENCES sites(id), id TEXT NOT NULL, name TEXT NOT NULL, fields TEXT NOT NULL,
 PRIMARY KEY(site,id), UNIQUE(site,name)
);
CREATE TABLE collection_items (
 site TEXT NOT NULL, collection TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, version INTEGER NOT NULL,
 PRIMARY KEY(site,collection,id),FOREIGN KEY(site,collection) REFERENCES collections(site,id)
);

CREATE TABLE page_access (
 site TEXT NOT NULL, page TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>=1),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 password TEXT,
 PRIMARY KEY(site,page),
 FOREIGN KEY(site,page) REFERENCES pages(site,id),
 CHECK(enabled=1 OR password IS NULL)
);

CREATE TRIGGER invalidate_page_passwords AFTER UPDATE OF workspace ON sites
WHEN OLD.workspace<>NEW.workspace BEGIN
 UPDATE page_access SET version=version+1,password=NULL WHERE site=NEW.id AND enabled=1;
END;

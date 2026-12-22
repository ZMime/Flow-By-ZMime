CREATE TABLE backup_schedules (
 site TEXT PRIMARY KEY REFERENCES sites(id),
 actor TEXT NOT NULL REFERENCES users(id),
 version INTEGER NOT NULL CHECK(version>0),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 keep INTEGER NOT NULL CHECK(keep BETWEEN 1 AND 30),
 due INTEGER NOT NULL,
 lease TEXT,
 last_success INTEGER,
 last_failure INTEGER
);
CREATE INDEX due_backups ON backup_schedules(enabled,due);
CREATE TABLE backup_kinds (
 site TEXT NOT NULL,
 backup TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('daily','pre-update')),
 PRIMARY KEY(site,backup),
 FOREIGN KEY(site,backup) REFERENCES backups(site,id) ON DELETE CASCADE
);
CREATE TABLE retired_backups (
 site TEXT NOT NULL REFERENCES sites(id),
 backup TEXT NOT NULL,
 PRIMARY KEY(site,backup)
);
CREATE TRIGGER suspend_backups AFTER UPDATE OF workspace,archived ON sites
WHEN NEW.workspace<>OLD.workspace OR NEW.archived=1 BEGIN
 UPDATE backup_schedules SET enabled=0,version=version+1,lease=NULL WHERE site=NEW.id;
END;

CREATE TABLE release_events (
 site TEXT NOT NULL,
 release TEXT NOT NULL,
 version INTEGER NOT NULL,
 destination TEXT NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 due INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sent','failed','cancelled')),
 PRIMARY KEY(site,release),
 FOREIGN KEY(site,release) REFERENCES releases(site,id) ON DELETE CASCADE
);
CREATE INDEX pending_release_events ON release_events(state,due);
CREATE TRIGGER cancel_release_events AFTER UPDATE OF workspace ON sites WHEN OLD.workspace<>NEW.workspace BEGIN
 UPDATE release_events SET state='cancelled' WHERE site=NEW.id AND state='pending';
END;

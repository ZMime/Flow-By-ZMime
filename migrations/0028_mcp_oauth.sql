CREATE TABLE oauth_sessions (
 connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE,
 client TEXT NOT NULL,
 registration TEXT NOT NULL,
 consent TEXT NOT NULL UNIQUE,
 resource TEXT NOT NULL,
 scope TEXT NOT NULL,
 epoch INTEGER NOT NULL,
 challenge TEXT NOT NULL,
 code TEXT NOT NULL UNIQUE,
 access_hash TEXT UNIQUE,
 refresh_hash TEXT UNIQUE,
 access_until INTEGER,
 expires INTEGER NOT NULL
);
CREATE INDEX oauth_expiry ON oauth_sessions(expires);
CREATE TABLE oauth_spent (
 digest TEXT PRIMARY KEY,
 connection TEXT NOT NULL REFERENCES oauth_sessions(connection) ON DELETE CASCADE
);
CREATE INDEX oauth_spent_connection ON oauth_spent(connection);
CREATE TRIGGER oauth_rotate AFTER UPDATE OF refresh_hash ON oauth_sessions
WHEN OLD.refresh_hash IS NOT NULL
BEGIN
 INSERT INTO oauth_spent VALUES(OLD.refresh_hash,OLD.connection);
END;
CREATE TRIGGER oauth_issued AFTER UPDATE OF access_hash ON oauth_sessions
BEGIN
 INSERT INTO audit_logs(actor,action,workspace,site,created)
 SELECT m.user,CASE WHEN OLD.access_hash IS NULL THEN 'oauth.issued.' ELSE 'oauth.rotated.' END || m.id,s.workspace,s.id,unixepoch()*1000
 FROM mcp_connections m JOIN sites s ON m.site=s.id WHERE m.id=NEW.connection;
END;
CREATE TRIGGER oauth_closed BEFORE DELETE ON mcp_connections
WHEN EXISTS(SELECT 1 FROM oauth_sessions WHERE connection=OLD.id)
BEGIN
 INSERT INTO audit_logs(actor,action,workspace,site,created)
 SELECT OLD.user,'oauth.closed.' || OLD.id,workspace,id,unixepoch()*1000 FROM sites WHERE id=OLD.site;
END;

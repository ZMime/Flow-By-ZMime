-- Installation-wide controls. Only local settings live here, never deployment secrets.
CREATE TABLE installation_settings (
 installation INTEGER PRIMARY KEY REFERENCES installations(singleton),
 version INTEGER NOT NULL CHECK(version>0),
 announcement TEXT NOT NULL CHECK(length(announcement)<=240)
);
CREATE TABLE feature_flags (
 installation INTEGER NOT NULL REFERENCES installation_settings(installation),
 feature TEXT NOT NULL CHECK(feature IN ('invitations','connections')),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 PRIMARY KEY(installation,feature)
);
CREATE TRIGGER settings_defaults AFTER INSERT ON installation_settings BEGIN
 INSERT INTO feature_flags VALUES(NEW.installation,'invitations',1),(NEW.installation,'connections',1);
END;
CREATE TRIGGER settings_init AFTER INSERT ON installations BEGIN
 INSERT INTO installation_settings VALUES(NEW.singleton,1,'');
END;
INSERT INTO installation_settings SELECT singleton,1,'' FROM installations;
CREATE TRIGGER pause_invites BEFORE INSERT ON invitations
WHEN EXISTS(SELECT 1 FROM feature_flags WHERE installation=1 AND feature='invitations' AND enabled=0)
BEGIN
 SELECT RAISE(ABORT,'flow_invites_paused');
END;
CREATE TRIGGER pause_connections BEFORE INSERT ON mcp_connections
WHEN EXISTS(SELECT 1 FROM feature_flags WHERE installation=1 AND feature='connections' AND enabled=0)
BEGIN
 SELECT RAISE(ABORT,'flow_connections_paused');
END;

-- Retain only successful sign-in metadata. The original audit log stays authoritative.
CREATE TABLE accounts (
 user TEXT PRIMARY KEY REFERENCES users(id),
 last_login INTEGER, method TEXT CHECK(method IN ('login','login.oidc','login.passkey'))
);
CREATE TRIGGER account_init AFTER INSERT ON users BEGIN
 INSERT INTO accounts(user) VALUES(NEW.id);
END;
CREATE INDEX audit_account_events ON audit_logs(actor,action,id DESC);
INSERT INTO accounts(user,last_login,method)
 SELECT u.id,a.created,a.action FROM users u LEFT JOIN audit_logs a ON a.id=(
 SELECT max(id) FROM audit_logs WHERE actor=u.id AND action IN ('login','login.oidc','login.passkey'));
CREATE TRIGGER account_login AFTER INSERT ON audit_logs
WHEN NEW.action IN ('login','login.oidc','login.passkey')
BEGIN
 UPDATE accounts SET last_login=NEW.created,method=NEW.action
 WHERE user=NEW.actor AND (last_login IS NULL OR last_login<=NEW.created);
END;

-- Site plans are desired hostnames, never a source of routing or proof of ownership.
CREATE TABLE domains (
 site TEXT NOT NULL REFERENCES sites(id), host TEXT NOT NULL,
 id TEXT NOT NULL, created INTEGER NOT NULL,
 PRIMARY KEY(site,host), UNIQUE(site,id)
);
CREATE TABLE notifications (
 site TEXT NOT NULL REFERENCES sites(id), user TEXT NOT NULL REFERENCES users(id),
 kind TEXT NOT NULL CHECK(kind IN ('forms','backup','schedule','delivery','release')),
 stamp INTEGER NOT NULL, total INTEGER NOT NULL, acknowledged INTEGER NOT NULL,
 PRIMARY KEY(site,user,kind)
);
CREATE INDEX notifications_user ON notifications(user,site);

-- One event for every observed job transition, including the state at migration.
CREATE TABLE publishing_jobs (
 id INTEGER PRIMARY KEY, site TEXT NOT NULL, release TEXT NOT NULL,
 state TEXT NOT NULL, due INTEGER NOT NULL, recorded INTEGER NOT NULL,
 FOREIGN KEY(site,release) REFERENCES scheduled_publications(site,release)
);
CREATE INDEX job_events ON publishing_jobs(site,id DESC);
CREATE INDEX job_release ON publishing_jobs(site,release,id DESC);
INSERT INTO publishing_jobs(site,release,state,due,recorded)
 SELECT site,release,state,due,updated FROM scheduled_publications ORDER BY updated,site,release;
CREATE TRIGGER job_start AFTER INSERT ON scheduled_publications BEGIN
 INSERT INTO publishing_jobs(site,release,state,due,recorded)
 VALUES(NEW.site,NEW.release,NEW.state,NEW.due,NEW.updated);
END;
CREATE TRIGGER job_transition AFTER UPDATE OF state ON scheduled_publications
WHEN NEW.state<>OLD.state BEGIN
 INSERT INTO publishing_jobs(site,release,state,due,recorded)
 VALUES(NEW.site,NEW.release,NEW.state,NEW.due,NEW.updated);
END;

-- Managed client registrations identify the exact deployment configuration
-- used at consent. No bearer credentials or redirects are copied.
CREATE TABLE oauth_clients (
 client TEXT NOT NULL, registration TEXT NOT NULL, PRIMARY KEY(client,registration)
);
CREATE UNIQUE INDEX managed_site_connection ON mcp_connections(site,id,client);
CREATE TABLE oauth_authorizations (
 site TEXT NOT NULL, connection TEXT NOT NULL REFERENCES oauth_sessions(connection) ON DELETE CASCADE,
 client TEXT NOT NULL, registration TEXT NOT NULL, scope TEXT NOT NULL,
 PRIMARY KEY(site,connection), UNIQUE(connection),
 FOREIGN KEY(site,connection,client) REFERENCES mcp_connections(site,id,client) ON DELETE CASCADE,
 FOREIGN KEY(client,registration) REFERENCES oauth_clients(client,registration)
);
CREATE INDEX authorizations_registration ON oauth_authorizations(client,registration);
INSERT INTO oauth_clients SELECT DISTINCT client,registration FROM oauth_sessions;
INSERT INTO oauth_authorizations SELECT m.site,o.connection,o.client,o.registration,o.scope
 FROM oauth_sessions o JOIN mcp_connections m ON m.id=o.connection;
CREATE TRIGGER authorization_init AFTER INSERT ON oauth_sessions BEGIN
 INSERT INTO oauth_clients VALUES(NEW.client,NEW.registration) ON CONFLICT DO NOTHING;
 INSERT INTO oauth_authorizations VALUES((SELECT site FROM mcp_connections WHERE id=NEW.connection),
 NEW.connection,NEW.client,NEW.registration,NEW.scope);
END;

CREATE TABLE update_history (
 id INTEGER PRIMARY KEY, installation INTEGER NOT NULL REFERENCES installations(singleton),
 checked INTEGER NOT NULL, installed TEXT NOT NULL, channel TEXT NOT NULL,
 source TEXT NOT NULL CHECK(source IN ('github','local')),
 outcome TEXT NOT NULL CHECK(outcome IN ('verified','empty','failed')),
 candidate TEXT, CHECK((candidate IS NOT NULL)=(outcome='verified'))
);
CREATE INDEX check_history ON update_history(installation,id DESC);

-- Keep totals for all retained rows, including archived pages.
CREATE TABLE usage_counters (
 site TEXT PRIMARY KEY REFERENCES sites(id),
 pages INTEGER NOT NULL CHECK(pages>=0), records INTEGER NOT NULL CHECK(records>=0),
 revisions INTEGER NOT NULL CHECK(revisions>=0)
);
INSERT INTO usage_counters SELECT s.id,
 (SELECT count(*) FROM pages p WHERE p.site=s.id),
 (SELECT count(*) FROM collection_items i WHERE i.site=s.id),
 (SELECT count(*) FROM collection_item_versions v WHERE v.site=s.id)
 FROM sites s;
CREATE TRIGGER counters_init AFTER INSERT ON sites BEGIN
 INSERT INTO usage_counters VALUES(NEW.id,0,0,0);
END;
CREATE TRIGGER count_pages_insert AFTER INSERT ON pages BEGIN
 UPDATE usage_counters SET pages=pages+1 WHERE site=NEW.site;
END;
CREATE TRIGGER count_pages_delete AFTER DELETE ON pages BEGIN
 UPDATE usage_counters SET pages=pages-1 WHERE site=OLD.site;
END;
CREATE TRIGGER count_records_insert AFTER INSERT ON collection_items BEGIN
 UPDATE usage_counters SET records=records+1 WHERE site=NEW.site;
END;
CREATE TRIGGER count_records_delete AFTER DELETE ON collection_items BEGIN
 UPDATE usage_counters SET records=records-1 WHERE site=OLD.site;
END;
CREATE TRIGGER count_revisions_insert AFTER INSERT ON collection_item_versions BEGIN
 UPDATE usage_counters SET revisions=revisions+1 WHERE site=NEW.site;
END;
CREATE TRIGGER count_revisions_delete AFTER DELETE ON collection_item_versions BEGIN
 UPDATE usage_counters SET revisions=revisions-1 WHERE site=OLD.site;
END;

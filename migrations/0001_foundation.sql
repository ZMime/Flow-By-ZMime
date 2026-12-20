CREATE TABLE users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password TEXT NOT NULL, recovery TEXT UNIQUE, epoch INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE installations (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), owner TEXT NOT NULL REFERENCES users(id),
 origin TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE sessions (
 digest TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), epoch INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX session_user ON sessions(user);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE INDEX rate_expiry ON attempts(until);
CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE workspace_members (
 workspace TEXT NOT NULL REFERENCES workspaces(id), user TEXT NOT NULL REFERENCES users(id),
 role TEXT NOT NULL CHECK(role IN ('owner','admin')), PRIMARY KEY(workspace,user)
);
CREATE INDEX workspace_user ON workspace_members(user);
CREATE TABLE sites (
 id TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id), name TEXT NOT NULL,
 kind TEXT NOT NULL, template TEXT NOT NULL, locale TEXT NOT NULL, timezone TEXT NOT NULL,
 archived INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, UNIQUE(workspace,id)
);
CREATE INDEX workspace_sites ON sites(workspace,created);
CREATE TABLE site_members (
 site TEXT NOT NULL REFERENCES sites(id), user TEXT NOT NULL REFERENCES users(id),
 role TEXT NOT NULL CHECK(role IN ('viewer','editor','publisher')), PRIMARY KEY(site,user)
);
CREATE INDEX member_sites ON site_members(user);
CREATE TABLE invitations (
 digest TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(id), role TEXT NOT NULL CHECK(role IN ('viewer','editor','publisher')),
 expires INTEGER NOT NULL, claimed TEXT REFERENCES users(id)
);
CREATE INDEX invitation_site ON invitations(site);
CREATE TABLE audit_logs (
 id INTEGER PRIMARY KEY, actor TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL,
 workspace TEXT REFERENCES workspaces(id), site TEXT, created INTEGER NOT NULL,
 FOREIGN KEY(workspace,site) REFERENCES sites(workspace,id)
);
CREATE INDEX site_logs ON audit_logs(site,id);

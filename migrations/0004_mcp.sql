CREATE TABLE mcp_connections (
 id TEXT PRIMARY KEY, site TEXT NOT NULL REFERENCES sites(id), user TEXT NOT NULL REFERENCES users(id),
 issuer TEXT NOT NULL, subject TEXT NOT NULL, client TEXT NOT NULL, permission TEXT NOT NULL CHECK(permission IN ('read','edit')),
 UNIQUE(site,issuer,subject,client)
);
CREATE INDEX mcp_identity ON mcp_connections(issuer,subject,client);

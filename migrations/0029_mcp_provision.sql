CREATE TABLE mcp_provision_grants (
 connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE
);
CREATE TABLE site_proposals (
 id TEXT PRIMARY KEY,
 connection TEXT NOT NULL REFERENCES mcp_provision_grants(connection) ON DELETE CASCADE,
 request TEXT NOT NULL,
 payload TEXT NOT NULL,
 created INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending',
 UNIQUE(connection,request)
);
CREATE INDEX site_proposals_pending ON site_proposals(connection,state,created);

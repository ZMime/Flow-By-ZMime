CREATE TABLE mcp_publication_grants (
 connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE
);
CREATE TABLE publication_requests (
 id TEXT PRIMARY KEY, connection TEXT NOT NULL REFERENCES mcp_publication_grants(connection) ON DELETE CASCADE,
 request TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending', UNIQUE(connection,request)
);
CREATE INDEX publication_pending ON publication_requests(connection,state,created);

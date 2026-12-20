CREATE TABLE mcp_workflow_grants (
 connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE,
 capability TEXT NOT NULL CHECK(capability IN ('author','analytics'))
);
CREATE TABLE mcp_draft_requests (
 connection TEXT NOT NULL REFERENCES mcp_workflow_grants(connection) ON DELETE CASCADE,
 request TEXT NOT NULL, site TEXT NOT NULL, page TEXT NOT NULL, fingerprint TEXT NOT NULL,
 PRIMARY KEY(connection,request),
 FOREIGN KEY(site,page) REFERENCES pages(site,id)
);

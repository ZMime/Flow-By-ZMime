CREATE TABLE mcp_library_grants (
 connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE
);

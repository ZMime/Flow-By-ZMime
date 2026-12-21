CREATE TABLE mcp_editorial_grants (connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE);

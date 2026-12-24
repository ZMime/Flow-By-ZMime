CREATE TABLE mcp_draft_writes (
  connection TEXT NOT NULL REFERENCES mcp_connections(id) ON DELETE CASCADE,
  request TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  page TEXT NOT NULL,
  element TEXT,
  copy TEXT,
  version INTEGER NOT NULL,
  created INTEGER NOT NULL,
  PRIMARY KEY(connection, request)
);

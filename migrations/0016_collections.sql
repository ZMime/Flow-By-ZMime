CREATE TABLE mcp_collection_grants (
 connection TEXT PRIMARY KEY REFERENCES mcp_connections(id) ON DELETE CASCADE
);
CREATE TABLE collection_imports (
 site TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id), request TEXT NOT NULL,
 collection TEXT NOT NULL, fingerprint TEXT NOT NULL, ids TEXT NOT NULL,
 PRIMARY KEY(site,actor,request), FOREIGN KEY(site,collection) REFERENCES collections(site,id)
);

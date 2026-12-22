CREATE TABLE workspace_libraries (
 workspace TEXT NOT NULL REFERENCES workspaces(id),
 id TEXT NOT NULL,
 title TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 data TEXT NOT NULL,
 created INTEGER NOT NULL,
 PRIMARY KEY(workspace,id),
 UNIQUE(workspace,title,revision)
);

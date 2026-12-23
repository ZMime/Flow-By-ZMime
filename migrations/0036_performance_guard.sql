CREATE TABLE performance_policy (
  workspace TEXT PRIMARY KEY REFERENCES workspaces(id),
  version INTEGER NOT NULL CHECK(version > 0),
  strict INTEGER NOT NULL CHECK(strict IN (0,1)),
  budget INTEGER NOT NULL CHECK(budget BETWEEN 1000 AND 200000)
);

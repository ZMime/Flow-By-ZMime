ALTER TABLE integration_keys ADD COLUMN draft_write INTEGER NOT NULL DEFAULT 0 CHECK(draft_write IN (0,1) AND (draft_write=0 OR (scope='drafts' AND analytics_only=0)));
CREATE TABLE integration_writes (
 credential TEXT NOT NULL REFERENCES integration_keys(id) ON DELETE CASCADE,
 request TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 page TEXT NOT NULL,
 version INTEGER NOT NULL,
 created INTEGER NOT NULL,
 PRIMARY KEY(credential,request)
);

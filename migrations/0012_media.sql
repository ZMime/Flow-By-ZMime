CREATE TABLE media_details (
 site TEXT NOT NULL, asset TEXT NOT NULL, folder TEXT NOT NULL, alt TEXT NOT NULL, version INTEGER NOT NULL,
 PRIMARY KEY(site,asset), FOREIGN KEY(site,asset) REFERENCES assets(site,id) ON DELETE CASCADE
);

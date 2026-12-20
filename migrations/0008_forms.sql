CREATE TABLE release_forms (
 site TEXT NOT NULL, release TEXT NOT NULL, page TEXT NOT NULL, block TEXT NOT NULL,
 slug TEXT NOT NULL, definition TEXT NOT NULL,
 PRIMARY KEY(site,release,page,block),
 FOREIGN KEY(site,release) REFERENCES releases(site,id)
);
CREATE TABLE form_submissions (
 site TEXT NOT NULL, id TEXT NOT NULL, release TEXT NOT NULL, page TEXT NOT NULL,
 block TEXT NOT NULL, submitted INTEGER NOT NULL, answers TEXT NOT NULL,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site,release,page,block) REFERENCES release_forms(site,release,page,block)
);
CREATE INDEX form_inbox ON form_submissions(site,submitted DESC,id DESC);

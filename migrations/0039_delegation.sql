-- Existing binaries see custom collaborators as viewers.
CREATE TABLE invitation_roles (
 digest TEXT PRIMARY KEY REFERENCES invitations(digest) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('site_admin','designer','content','seo','client'))
);
CREATE TABLE collaborator_roles (
 site TEXT NOT NULL, user TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('site_admin','designer','content','seo','client')),
 PRIMARY KEY(site,user),
 FOREIGN KEY(site,user) REFERENCES site_members(site,user) ON DELETE CASCADE
);
CREATE TRIGGER clear_collaborator_role AFTER UPDATE OF role ON site_members BEGIN
 DELETE FROM collaborator_roles WHERE site=NEW.site AND user=NEW.user;
END;
CREATE TABLE super_admins (
 user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 granted_by TEXT NOT NULL REFERENCES users(id),
 created INTEGER NOT NULL,
 CHECK(user<>granted_by)
);
CREATE TABLE review_notes (
 site TEXT NOT NULL, page TEXT NOT NULL, revision INTEGER NOT NULL,
 id TEXT NOT NULL, author TEXT NOT NULL REFERENCES users(id),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 created INTEGER NOT NULL, resolved INTEGER,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site,page,revision) REFERENCES page_versions(site,page,version)
);
CREATE INDEX review_page ON review_notes(site,page,created DESC,id DESC);
CREATE INDEX review_author ON review_notes(site,author,page,created DESC,id DESC);

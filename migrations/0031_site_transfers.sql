CREATE TABLE site_transfers (
 id TEXT PRIMARY KEY,
 site TEXT NOT NULL REFERENCES sites(id),
 source TEXT NOT NULL REFERENCES workspaces(id),
 sender TEXT NOT NULL REFERENCES users(id),
 recipient TEXT NOT NULL REFERENCES users(id),
 expires INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','cancelled','declined')),
 destination TEXT,
 CHECK(sender<>recipient)
);
CREATE UNIQUE INDEX pending_transfer ON site_transfers(site) WHERE state='pending';

CREATE TRIGGER transfer_member_removed AFTER DELETE ON site_members BEGIN
 UPDATE site_transfers SET state='cancelled' WHERE site=OLD.site AND recipient=OLD.user AND state='pending';
END;
CREATE TRIGGER transfer_archived AFTER UPDATE OF archived ON sites WHEN NEW.archived=1 BEGIN
 UPDATE site_transfers SET state='cancelled' WHERE site=NEW.id AND state='pending';
END;

-- The site and its composite audit references move in the same statement.
CREATE TRIGGER transfer_accepted AFTER UPDATE OF state ON site_transfers
WHEN OLD.state='pending' AND NEW.state='accepted' BEGIN
 INSERT INTO workspaces(id,name) SELECT NEW.destination,name FROM sites WHERE id=NEW.site;
 INSERT INTO workspace_members(workspace,user,role) VALUES(NEW.destination,NEW.recipient,'owner');
 UPDATE invitations SET expires=0 WHERE site=NEW.site AND claimed IS NULL;
 UPDATE sites SET workspace=NEW.destination WHERE id=NEW.site;
 UPDATE audit_logs SET workspace=NEW.destination WHERE site=NEW.site AND workspace=NEW.source;
 INSERT INTO audit_logs(actor,action,workspace,site,created)
 VALUES(NEW.recipient,'transfer.accepted.' || NEW.id,NEW.destination,NEW.site,unixepoch()*1000);
 INSERT INTO audit_logs(actor,action,workspace,created)
 VALUES(NEW.sender,'transfer.completed.' || NEW.id,NEW.source,unixepoch()*1000);
END;

CREATE TABLE site_design (
 site TEXT PRIMARY KEY REFERENCES sites(id), version INTEGER NOT NULL, data TEXT NOT NULL,
 author TEXT NOT NULL REFERENCES users(id), updated INTEGER NOT NULL
);
CREATE TABLE design_history (
 site TEXT NOT NULL REFERENCES sites(id), version INTEGER NOT NULL,
 data TEXT NOT NULL, author TEXT NOT NULL REFERENCES users(id), updated INTEGER NOT NULL,
 PRIMARY KEY(site, version)
);
CREATE TRIGGER design_create AFTER INSERT ON site_design BEGIN
 INSERT INTO design_history VALUES(NEW.site,NEW.version,NEW.data,NEW.author,NEW.updated);
 INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT NEW.author,'design.created',workspace,id,NEW.updated FROM sites WHERE id=NEW.site;
END;
CREATE TRIGGER design_save AFTER UPDATE ON site_design BEGIN
 INSERT INTO design_history VALUES(NEW.site,NEW.version,NEW.data,NEW.author,NEW.updated);
 INSERT INTO audit_logs(actor,action,workspace,site,created) SELECT NEW.author,'design.updated',workspace,id,NEW.updated FROM sites WHERE id=NEW.site;
END;

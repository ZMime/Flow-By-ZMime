CREATE TABLE authenticators (
 user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 sealed TEXT NOT NULL, last_step INTEGER NOT NULL
);
CREATE TRIGGER authenticator_enabled AFTER INSERT ON authenticators
BEGIN
 UPDATE users SET epoch=epoch+1 WHERE id=NEW.user;
END;
CREATE TRIGGER authenticator_disabled AFTER DELETE ON authenticators
BEGIN
 UPDATE users SET epoch=epoch+1 WHERE id=OLD.user;
END;

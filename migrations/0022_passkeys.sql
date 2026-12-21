CREATE TABLE passkeys (
 id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 label TEXT NOT NULL, public_key TEXT NOT NULL, counter INTEGER NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX passkey_owner ON passkeys(user);
CREATE TABLE passkey_challenges (
 id TEXT PRIMARY KEY, challenge TEXT NOT NULL, purpose TEXT NOT NULL,
 session TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX passkey_expiry ON passkey_challenges(expires);

CREATE TABLE login_requests (
 state TEXT PRIMARY KEY,
 browser TEXT NOT NULL,
 config TEXT NOT NULL,
 nonce TEXT NOT NULL,
 verifier TEXT NOT NULL,
 expires INTEGER NOT NULL
);
CREATE INDEX login_requests_expiry ON login_requests(expires);

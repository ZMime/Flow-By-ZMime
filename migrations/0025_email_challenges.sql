CREATE TABLE verified_addresses (
  user TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  verified INTEGER NOT NULL
);
CREATE TABLE address_challenges (
  user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),
  epoch INTEGER NOT NULL,
  digest TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL,
  PRIMARY KEY(user,purpose)
);

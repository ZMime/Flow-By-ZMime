# Security model

Report suspected vulnerabilities privately to the installation owner or repository maintainers. Omit keys, cookies, content and sensitive logs. No production release is supported yet.

Setup requires a deployment secret and a unique installation transaction. D1 stores salted scrypt records (N=16384, r=8, p=5), SHA-256 digests of random session, recovery and invitation tokens and an account epoch. Production cookies are Secure, host-only, HttpOnly, SameSite=Lax with a one day lifetime. Loopback uses an insecure development cookie. Mutations require the exact Origin and JSON. D1 counters limit sign-in, claim, recovery and writes. Protect the edge against distributed abuse separately.

Invitations are bearer links for new accounts. Keep them private. Email addresses are unverified labels. Workspace owners manage their sites. Editors and publishers have separate grants. Verify identity out of band before sharing. No administrator bypass across workspaces. Revoke access from People. Rotate lost codes in Account. If both password and code are lost, preserve the database and escalate to the infrastructure owner. Do not reopen setup.

Review CPU use, concurrency, host isolation, denial of service, supply chain and backup recovery before production. MFA, passkeys, Turnstile, verified email, custom roles, full session inventory and independent penetration testing remain open.

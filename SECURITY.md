# Security model

Report suspected vulnerabilities privately to the installation owner or repository maintainers. Omit keys, cookies, content and sensitive logs. No production release is supported yet.

Setup requires a deployment secret and a unique installation transaction. D1 stores salted scrypt records (N=16384, r=8, p=5), SHA-256 digests of random session, recovery and invitation tokens and an account epoch. Production cookies are Secure, host-only, HttpOnly, SameSite=Lax with a one day lifetime. Loopback uses an insecure development cookie. Mutations require the exact Origin and JSON. D1 counters limit sign-in, claim, recovery and writes. Protect the edge against distributed abuse separately.

Invitations are bearer links for new accounts. Keep them private. Email addresses are unverified labels. Workspace owners manage their sites. Editors and publishers have separate grants. Verify identity out of band before sharing. No administrator bypass across workspaces. Revoke access from People. Rotate lost codes in Account. If both password and code are lost, preserve the database and escalate to the infrastructure owner. Do not reopen setup.

Review CPU use, concurrency, host isolation, denial of service, supply chain and backup recovery before production. MFA, passkeys, Turnstile, verified email, custom roles, full session inventory and independent penetration testing remain open.

## External access and backup boundaries
Remote MCP is opt-in. Pin an independent trusted authorization server and its public keys, require a dedicated audience, limit grants to named clients and subjects, and verify revocation. See MCP_SPECIFICATION.md. Tokens are not issued by Flow. Keep private issuance keys outside this deployment.

Treat downloaded backup JSON as private data. The per-site restore endpoint only accepts stored snapshots whose checksum matches the site's D1 record. It creates a new private website. A compromise of both DB and BUCKET is outside this integrity check. Keep independent recovery copies off-account.

Import accepts untrusted versioned JSON separately from stored restore requests. The server revalidates permissions, document trees, paths, item types, PNG structure, dimensions and image hashes. Preview digests detect changes between review and submission. They do not authenticate the file author. Use trusted exports only. Each operation creates a new site. PNG validation is structural and does not perform a full image decode.

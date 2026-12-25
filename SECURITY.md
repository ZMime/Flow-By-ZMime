# Security model

Report suspected vulnerabilities privately to the installation owner or repository maintainers. Omit keys, cookies, content and sensitive logs. No production release is supported yet.

Setup requires a deployment secret and a unique installation transaction. D1 stores salted scrypt records (N=16384, r=8, p=5), SHA-256 digests of random session, recovery and invitation tokens and an account epoch. Production cookies are Secure, host-only, HttpOnly, SameSite=Lax with a one day lifetime. Loopback uses an insecure development cookie. Mutations require the exact Origin and JSON. D1 counters limit sign-in, claim, recovery and writes. Protect the edge against distributed abuse separately.

Invitations are bearer links for new accounts. Keep them private. Email addresses are unverified labels. Workspace owners manage their sites. Editors and publishers have separate grants. Verify identity out of band before sharing. No administrator bypass across workspaces. Revoke access from People. Rotate lost codes in Account. If both password and code are lost, preserve the database and escalate to the infrastructure owner. Do not reopen setup.

Review CPU use, concurrency, host isolation, denial of service, supply chain and backup recovery before production. Live validation of MFA, passkeys, Turnstile, verified email and organization login remains open alongside custom roles and independent security review. Review identity mappings, MFA policy and email delivery controls before enabling any account integrations. Never log OAuth codes, login cookies, reset codes or webhook bodies.

## External access and backup boundaries
Remote MCP is opt-in. Pin an independent trusted authorization server and its public keys, require a dedicated audience, limit grants to named clients and subjects, and verify revocation. See MCP_SPECIFICATION.md. Tokens are not issued by Flow. Keep private issuance keys outside this deployment.

Treat downloaded backup JSON as private data. The per-site restore endpoint only accepts stored snapshots whose checksum matches the site's D1 record. It creates a new private website. A compromise of both DB and BUCKET is outside this integrity check. Keep independent recovery copies off-account.

Import accepts untrusted versioned JSON separately from stored restore requests. The server revalidates permissions, document trees, paths, item types, PNG structure, dimensions and image hashes. Preview digests detect changes between review and submission. They do not authenticate the file author. Use trusted exports only. Each operation creates a new site. PNG validation is structural and does not perform a full image decode.

## Form data
Public form endpoints accept untrusted anonymous input. They never read a login cookie. The Worker matches the site, active release, page and form, checks field types, lengths and consent, and rejects unexpected and repeated keys. A hidden honeypot and a limit of 12 attempts per site and client address per ten-minute window provide basic abuse controls. These controls cannot stop distributed spam. Requests require a Content-Length and allow up to 32 KiB of URL-encoded data. The form page CSP permits submission to its configured origin and blocks scripts.

Site managers can access, export and delete submissions. Exports and deletion requests are logged without answers. Consent records describe the checked statement, not a verified visitor identity. Protect CSV downloads, treat input as untrusted text and disable spreadsheet formula execution. Messages remain in D1 until manual deletion or scheduled cleanup under a manager-approved retention policy. Independent infrastructure backups may retain deleted data. Define a retention procedure and privacy notice before collecting personal data. No provider sends email or forwards submissions.

## Analytics boundary
The optional analytics class uses one namespace ID per site. Only site managers can view counts and change collection settings. Workspace summaries require membership as owner or administrator. Event processing receives only the public path, day, coarse source and device classifications, country code, response preparation time and event kind. No query strings, raw referrer, visitor identifiers, user-agent strings, IP addresses or submitted fields are stored by analytics. Usage data may be sensitive on small sites. Disable counting to stop new writes. The reporting window is 30 UTC days, with physical expiration subject to alarm delivery.

## Update trust
Store the pinned release public key and channel policy outside upstream control. Isolate release signing from installation and CI. Updates do not require a Worker API token. Only the installation owner can inspect release notices. The Worker can verify metadata with a separately pinned public key. It has no signing, checkout, installation or deployment capability. Never run candidate validation with private signing keys or production credentials accessible to the process. Treat a production signing key change as a separate, independently reviewed operation.

## Integration keys
The integration API stores a digest for each random bearer credential. Each key authorizes one site and scope. Only newly issued editor keys allow writes. They can read, create and replace private drafts. Keep these keys separate from reporting clients. Revoking a key prevents future edits and leaves prior changes intact. Requests check the issuing user's account epoch, workspace role, site archive state and key expiry. Archiving suspends access. Revoke unwanted keys before restoring a site. Password recovery and signing out all devices invalidate the issuer's keys. Keep tokens out of logs, frontend code, shared documents and query strings.

## Authenticator enrollment
OTPAuth handles six-digit time-based codes. The Worker stores a JWE-encrypted secret bound to the account, checks the adjacent 30-second periods and conditionally advances the last accepted counter. Setup tickets expire in ten minutes and are tied to one account, epoch and session. Enabling or disabling a factor signs out existing browser sessions and invalidates integration keys. It does not revoke OAuth connections. Account recovery uses a separate single-use secret and removes the authenticator. Active sessions retain their permissions until revoked or expired. Production hardening and independent review remain necessary.

Design references include [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html) and the [OWASP MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).

Managed MCP is optional. Limit the public client registry to independently verified callback addresses and minimum permission sets. A public client ID is not a secret. Check the callback and selected website before approving. Revoke a managed connection from its website before decommissioning or changing the client. Keep authorization codes, verifiers and token responses out of logs. The provider-specific setup above still applies to independent issuers.

## Protected page boundary

Site managers set page passwords. The database stores a salted verifier separately from draft documents. Use a unique password for each audience. Team members with site read permission can still view the draft. People with draft export or backup access can obtain its contents. Restrict access to backups and original release archives.

A protected release contains a public password prompt and a separate private HTML object. A password submission must match the active release and current page verifier. Successful responses are sandboxed and marked private and no-store. No unlock cookie is issued. Requests are throttled by address, site and page. Public prompts and site links may reveal the path or title. The feature does not retract copies of older public pages.

Only text and layout content can be protected. Media and form delivery operate under separate permission rules. Copies and restored sites retain the protection requirement without copying a password. Workspace transfers invalidate page passwords. Set replacements before publishing again. Team preview URLs require a signed-in session for the site and do not grant access by themselves.

Public form protection adds a third-party trust boundary on the dedicated form page. Cloudflare's widget script executes alongside the form fields. Keep it on a separate mapped hostname from the administration interface and disclose the integration to visitors. Siteverify receives the secret and response token. Flow removes the token before checking or storing answers. A failed verification or provider outage prevents submission. Keep the optional Worker analytics token read-only, account-scoped and independent of deployment credentials.

## Customized static sites

Treat snippets and imported settings as trusted publisher source. Syntax checks and warnings cannot prove code safe. The admin handles snippets as text and provides no running preview. Keep customized downloads on a separate origin with no shared admin cookies or credentials. Audit external resources and scripts before hosting. Custom scripts can read visitor input on the exported site. Never put private data or credentials in an export.

## Domain operator boundary

Only the installation owner with site management rights can request provider checks for a hostname already mapped to that site. No endpoint accepts Cloudflare credentials or changes provider state. Keep write tokens strictly local. The operator CLI relies on a trusted current mapping and a single writer across machines. Its lock and fresh checks cannot make separate API requests atomic against other dashboards or deployments. Verify live state after ambiguous responses. Review hosts are public. Do not use them for private drafts.

## Password sign-in limits

After the existing network check, password sign-in reserves one of eight attempts per normalized email over a ten-minute window. This preview default applies before user lookup. Failed password checks and incomplete second factors retain a slot. A successful session releases its own reservation. A 429 response includes Retry-After and repeated blocked requests do not postpone the reset. The attempts table stores a domain-separated email digest. Treat these identifiers as sensitive.

Someone who knows an email can temporarily delay password sign-in. Passkeys and recovery remain separately available, subject to their own checks. Verified recovery clears the email limit. Existing sessions remain usable during throttling.

## Deployment and recovery data

Only use the rollout controller in an isolated trusted owner checkout. The controller passes a scoped token to the Wrangler upload process and uses it for fixed Cloudflare API requests. The release toolchain and any processes running as the same user must be trusted. Keep approvals, backup mounts and logs inaccessible to untrusted jobs. Treat all installation exports as private and protect the inventory separately. Use the [operator policy](UPDATE_POLICY.md#verified-worker-rollout) for failed and uncertain switches.

### Operator and client credentials

Keep the optional D1 expansion credential separate from Worker deployment credentials. Both belong only on the trusted operator runner. Remove them after the approved run. Confirm the database identity, backup and expected migration statements. Treat any unexpected schema or ledger as a stop condition.

MCP setup examples contain an endpoint and, for Codex, an environment variable name. Supply a short-lived scoped access token through the client environment. Never paste it into client configuration, diagnostics, a screenshot or a support ticket. Discovery probes omit credentials, refuse redirects and stay on the administration origin.

## Website data and operational diagnostics

Website archives include private drafts, revisions and potentially sensitive content. Responses require explicit inclusion. Retention settings on a site cannot remove previously downloaded copies. Limit access to authorized recipients, encrypt storage and dispose of old downloads. SHA-256 comparisons detect changes relative to the supplied manifest. They cannot establish who created a ZIP. Only import from a trusted source. Flow uses an allowlist of stored paths, rejects compression and limits both the input and combined entry sizes. A separate server check validates portable content before creating a private copy.

DNS control checks reveal the proposed TXT lookup name to the resolver. A matching public record is evidence of DNS control at verification time. Never use it for user authentication, authorization, or unattended transfers. Shared deployments still require exact tenant and route checks. Build results omit commands, variables and author metadata. Store optional provider read access in Worker secrets. Never supply that token to the hosting planner.

Only the loopback test harness in tests/website/worker.ts interprets the fault injection header. The shipped Worker entry point does not load this harness.

## Delegated access

The installation owner controls monitoring delegates under Super Admins. Infrastructure reports include operational counts, build outcomes and deployment allocations. This grant cannot install software, read provider tokens or manage content. Only a workspace owner can add or remove Workspace Admins. Check the account ID and email directly with the intended recipient. A workspace admin can access all current and future websites in the workspace. Review separate site grants, invitations and issued integrations when revoking privileges.

Site roles use a viewer membership plus a scoped role for the additional capabilities introduced in 0039. Changes compare the previous effective role and reject conflicting updates. Removing membership deletes the attached role. More privileged workspace membership takes precedence. Site Admins can delegate website permissions. A client can read drafts and submit feedback. Do not invite people who should only see the public site.

Scoped copy and metadata changes use strict input schemas, the existing server-side draft and reference checks and an expected revision. Clients cannot resolve notes or retrieve other reviewers' notes. Notes and older values can contain sensitive material. Installation backups include both.

Run `pnpm check:dependencies` on a trusted checkout with registry access to scan production dependencies for published advisories. The command sends dependency metadata to the configured registry and fails on high or critical findings. Review lower severities and development dependencies separately. No automated dependency upgrades are enabled.

## Installation controls and operator files

The owner announcement reaches every signed-in dashboard. Keep sensitive data out of it. Pausing invitations or connections only blocks new grants. Revoke existing invitations, sessions and MCP access separately. Monitoring access does not authorize policy changes or reading owner-only update history.

Private recovery copies may include custom code in addition to account and site data. Encrypt them, restrict access and keep an independent trusted inventory. A matching hash detects changed bytes relative to that inventory. Always review imported code before use. Process trusted, licensed fonts and static releases on an isolated operator machine.

The optional domain TXT and page purge commands require separate short-lived zone credentials. Never put these credentials in Flow, in shell arguments or in a deployment. Read-only previews and local hostname locks cannot prevent races with other machines or external changes.

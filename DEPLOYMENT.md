# Installation guide

## Before distributing the public template

Maintainers can run `pnpm check:template` in an unprovisioned checkout. The upstream Verify workflow checks the reviewed Worker settings, placeholder resource names, binding-based deploy command and [Deploy to Cloudflare](https://developers.cloudflare.com/workers/platform/deploy-buttons/) links. It prints no configuration values and contacts no deployment service. Treat any mismatch as a reason to inspect the upstream template before distributing it. The check is specific to the public repository. Preserve the generated IDs in provisioned copies.

## Preview only
Use an empty test account. The button asks Cloudflare to copy the repository into your Git account, build the admin and provision resources in your Cloudflare account. Git access lets Workers Builds read and deploy that copy. Use a unique Worker name, fresh D1 database and fresh R2 bucket. Never select a production database for a trial. Review [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [R2 pricing](https://developers.cloudflare.com/r2/pricing/) first. Stop if billing or storage activation needs approval.

Supply FLOW_SETUP_KEY as a secret from a password manager with 32–256 random characters. If no prompt appears, add it in Worker Settings → Variables and Secrets and deploy the new settings. Check that Cloudflare saved provisioned IDs, build runs pnpm build and deploy runs pnpm deploy. The latter applies pending migrations to DB before uploading code. Never use a raw template to update an installation.

Open the assigned HTTPS workers.dev address. Flow verifies its services. Choose Get started and supply the deployment key and a unique account password. Choose your workspace, website, language, time zone and template. Review details before creating the workspace. Reopening the same tab restores non-secret fields. If a connection drops after submission, refresh and sign in if setup finished. Generate a recovery code under your name. Remove the deployment key after successful setup. The installation row prevents further setup.

## Troubleshooting
A missing database table means provisioning or migrations failed. Inspect Workers Builds logs and verify DB before rerunning only pending migrations. If file storage fails check BUCKET. Wrong address yields 404 by design. Do not rename a claimed Worker. A host change requires an authenticated migration plan. No domain writer, unrestricted deployment credential or mandatory external telemetry is installed.

![Installation system checks](docs/welcome.png)

![Website dashboard](docs/websites.png)

## Host the landing page separately
For flow.zmime.com, create a separate static project in Workers & Pages. Serve the landing directory, with no build command or secrets. It contains a standalone index.html and does not install Flow. Check the generated preview before assigning a domain you control. Do not attach the marketing hostname to the private CMS. For the CMS itself use the root Worker project with its D1 and R2 bindings. Static Pages alone cannot run the administration API.

## Manual website domains for operators
An advanced optional FLOW_DOMAINS variable contains a JSON object mapping lowercase hostnames to exact site UUIDs from their temporary URLs. Use only verified domains you own. Verify there is no existing website or conflicting record. Never include the admin hostname. Configure the mapping before manually attaching the corresponding Worker Custom Domain in Cloudflare. Wait for TLS issuance, then explicitly publish to write canonical URLs using the first matching hostname. Verify the public page, missing URLs, and rejection of /api/v1/state. Remove the domain binding before removing the mapping. For optional provider checks and explicit binding changes see [operator commands](#domain-operator-commands).

## Scheduled publishing
Deployment includes a five-minute [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/). Each tick invokes the Worker and checks D1 even without pending jobs. Review plan limits and usage before deployment. Verify the trigger after provisioning. Live activation timing and CPU limits are untested. When migrating an existing installation retain its account, DB, BUCKET and domain configuration. Apply migrations through 0040 before starting the updated Worker. No dashboard action grants deployment permissions.

## Optional analytics
The default Worker does not bind analytics. To opt in, merge the INSIGHTS binding and the new, uniquely tagged SQLite class migration from [the fragment](config/analytics.json) into the existing Wrangler configuration. Preserve all earlier bindings and migrations. Review [class migrations](https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/), [SQLite storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) and [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) first. Do not delete a class on rollback. Local QA merges this fragment into a disposable local template.

After provisioning, eligible HTML responses and accepted forms invoke a per-site Durable Object even if counting is off. Visits can incur requests and storage operations. A site manager must separately enable counting in Analytics. Each measured page increments five aggregate rows. A daily alarm expires old counts. The default Worker keeps public reads independent of both D1 and Durable Objects. Monitor usage and verify alarms before enabling on busy sites.

A release containing a consent element skips analytics calls unless the request includes the visitor’s site-specific permission cookie. Review the consent setting before activating older releases. See [visitor analytics permission](docs/GUIDE.md#visitor-analytics-permission).

## Optional update notices
Only the installation owner sees Updates. The feature requires an independently pinned release public key. Network checks are disabled by default. Review the [notice settings](UPDATE_POLICY.md#installation-owner-notices) before enabling GitHub requests. Do not add deployment or signing credentials to the Worker.

## Domain diagnostics and aliases
Use Sites → Domains to compare the primary hostname with the active release. FLOW_DOMAINS keys must be lowercase ASCII hostnames without protocol, slash, wildcard, port or credentials. Use punycode for international names. Keep the admin host out of this map. Invalid configuration can block routing. The first host per site is primary. Optional FLOW_ALIAS_REDIRECTS=true redirects public GET and HEAD requests on secondary hosts to the same site's primary over HTTPS using status 308. Set FLOW_ALIAS_REDIRECTS=www to redirect only an explicitly mapped www counterpart of the primary (in either direction). Other aliases continue serving the site. Configure and verify the primary before enabling redirects. Mapped HTTP GET and HEAD requests receive an HTTPS redirect. Other non-local HTTP requests are rejected. HTTPS form submissions are processed at their existing target.

## Optional authenticator app sign-in
Apply migration 0017 before using this build. For enrollment, set FLOW_MFA_KEY as a separate Worker secret containing 32 randomly generated bytes encoded as 64 lowercase hexadecimal characters. Use an independent value per installation. Preserve this value securely outside the database and Git. Test setup and recovery with a disposable account first. An installation without a key cannot enroll new authenticators.

Do not rotate or delete the key while accounts depend on it. A missing or changed key blocks authenticator verification. Restore the original secret or recover individual accounts using their single-use recovery codes. Do not roll back to a Worker that predates authenticator support after enabling it. Older Workers do not enforce the second factor.

## Optional submission notifications
FLOW_FORM_DELIVERY is a Worker secret containing one JSON object keyed by exact site UUID. Omit it to disable delivery. Configure either or both channels per site. Use only trusted HTTPS destinations. Keep tokens, URLs and recipient addresses out of source and browser configuration.

- webhook requires url and secret. Use 32 random bytes encoded as 64 lowercase hex characters per destination. The JSON POST contains type form.submitted, site, submission, submitted, page, block and release. Verify X-Flow-Signature with a constant-time comparison against sha256= followed by the lowercase HMAC-SHA256 hex digest using the decoded key over X-Flow-Timestamp, a literal dot and the exact body bytes. Check the Unix millisecond timestamp for freshness and deduplicate using Idempotency-Key.
- email requires url, token, from and to. Use a provider or relay accepting bearer authorization and JSON with from, to as a one-element array, subject and text. The token must be 16–1024 printable non-space ASCII characters. Email contains site and submission identifiers. No submission answers are forwarded.

The existing scheduled handler processes up to eight jobs per tick. HTTP 2xx means accepted. Redirects are blocked. Retries follow failures after 5, 10, 20 and 40 minutes with five attempts total under normal execution. A crash can cause redelivery. Changing destinations cancels old jobs on the next attempt. Secret rotation at the same endpoint keeps them eligible. Invalid configuration disables alerts for that site. Check the Submissions panel after setup. Inbox retention also governs delivery history. Provider billing and live delivery are operator responsibilities.

## Optional external reporting

Set the Worker secret `FLOW_REPORT_PROVIDERS` to one JSON object keyed by exact Flow site UUID. Omit unused providers. Keep real values out of Git, browser settings, logs and build variables. For example, the following shape uses placeholders.

```json
{
  "<site UUID>": {
    "google": {
      "clientId": "<client ID>",
      "clientSecret": "<secret>",
      "refreshToken": "<offline refresh token>",
      "property": "123456789",
      "searchSite": "https://example.org/"
    },
    "verification": "<public Google verification token>",
    "cloudflare": {
      "account": "<32 lowercase hex digits>",
      "siteTag": "<32 lowercase hex digits>",
      "token": "<read-only API token>"
    },
    "crux": {"key": "<API key>", "origin": "https://example.org"}
  }
}
```

- Obtain [Google offline authorization](https://developers.google.com/identity/protocols/oauth2/web-server#offline) for the connected properties. Use the analytics.readonly scope for the numeric [Google Analytics Data API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) property. Use webmasters.readonly for the [Search Console API](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) URL prefix ending in a slash or domain property such as `sc-domain:example.org`. Either field may be omitted.
- For HTML tag verification, enter only the public token in `verification`. Publish the whole site, check the homepage source and finish verification in Search Console. Remove the token and republish to remove the tag. Invalid JSON or invalid site settings can block publishing until corrected.
- Match the account and site tag to an existing [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/about/) site. Restrict the [GraphQL](https://developers.cloudflare.com/analytics/graphql-api/getting-started/querying-basics/) token to reading analytics for that account.
- Restrict the key to the [Chrome UX Report API](https://developer.chrome.com/docs/crux/api) and set an HTTPS origin without a path. Field data may be unavailable.

These integrations read existing reports on demand. They add no tracking scripts and do not authorize new data collection. Check the site mapping carefully because its managers will be able to read the configured totals. Test each provider with your own account before relying on its reports.

## Optional account services

Apply migrations 0025–0027 first. Existing password, passkey and recovery-code flows remain available with these services disabled. Keep account settings separate from MCP issuer settings.

### Account email

Set `FLOW_ACCOUNT_EMAIL` as a Worker secret containing JSON with an HTTPS `url` and a random `token` of 32–512 printable non-space ASCII characters. Use a private mail relay you control. It receives a JSON POST authenticated with a Bearer token. Fields are `to`, `purpose` (verify or reset), `origin`, `code` and `expires` in Unix milliseconds. Require authentication, send the single-use code only to the supplied recipient, avoid logging bodies and return a 2xx response on acceptance. Flow does not supply the relay. This is independent of form delivery.

In Account, request and enter a verification code before relying on emailed resets. [Password reset](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) requests return the same acknowledgement for unknown and known addresses. Codes expire after 15 minutes. A second request during that period leaves a delivered code valid. Reset requires an enabled authenticator's current code and revokes sessions, recovery codes and integration keys. Passkeys and authenticator enrollment remain intact.

### Organization login

Register a confidential [OpenID Connect](https://openid.net/specs/openid-connect-core-1_0.html) web client for the exact installation origin with a trailing slash as its only redirect URI. Use authorization code flow, query response mode, S256 PKCE and client_secret_post. Set the Worker secret `FLOW_LOGIN_OIDC` to JSON with these fields.

- `issuer`, `authorization` and `token` are the exact issuer identifier and authorization and token endpoints. Use HTTPS with no query or fragment.
- `clientId` and `clientSecret` are the client credentials.
- `keys` is an array of pinned public signing JWKs for ES256 or RS256. Rotate keys with the provider. Never include private key material.
- `accounts` maps provider subject strings to existing Flow user UUIDs. Verify both ends independently before linking. Obtain the user's own UUID from the authenticated state response. A mapped identity can sign in to that account, including an administrator account. Remove a mapping and revoke active sessions when offboarding.

Flow uses five-minute single-use login requests and checks the issuer, audience, authorized party, nonce and subject. Local MFA still applies. This integration does not create accounts or issue MCP tokens. See [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700.html).

### Turnstile

Register the installation host and configure both `FLOW_TURNSTILE_KEY` (public site key) and `FLOW_TURNSTILE_SECRET` (private Worker secret). The account form loads the [explicit widget](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/) only when configured. The Worker [validates the response](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) against the admin hostname and flow_account action on password login, invitation acceptance, recovery, emailed reset requests and completion, and organization login initiation. API callers must supply a fresh token in X-Flow-Challenge. A partial configuration blocks protected requests. Remove both settings to disable the integration. Passkey challenges and public website forms use separate controls.

## Installation branding and capacity warnings

Set the optional public variable FLOW_BRAND to a name of up to 32 characters for the loaded admin header, generated monogram, setup welcome and browser title. The source link and AGPL attribution remain available. This setting applies to every workspace on the installation.

Set FLOW_DATABASE_BUDGET and FLOW_STORAGE_BUDGET to positive integer byte counts for the installation. The owner Infrastructure panel displays a warning at 80 percent. Database size uses D1 query metadata. Recorded storage sums original images, release sizes and backup sizes from the database. It can omit untracked objects and count reused content more than once. Compare with the provider dashboard for actual billed usage. Budgets do not enforce limits or enable paid services.

## Managed MCP connections

Apply migrations through 0040 before using this build. Migration 0030 stores workspace library revisions in the existing D1 database. Set FLOW_MCP_CLIENTS only if you want Flow to authorize pre-registered public clients. Start with read access and follow the [registration and authorization guide](MCP_SPECIFICATION.md#flow-authorization-server). No cloud credentials or signing key are required for this option. Keep the existing scheduled trigger for expired grant cleanup. Review active grants before changing client registrations.

## Release build events

Apply through migration 0032. Optional signed delivery requires both an enabled extension with permission `webhook.release` and the operator secret `FLOW_RELEASE_WEBHOOKS`. Store a JSON object keyed by site UUID. Each value contains a webhook object with an HTTPS url and a secret of 64 lowercase hexadecimal characters generated independently for that site. Keep these credentials outside source control.

Each completed build queues at most one event per site and release, including staged and scheduled builds. A build event does not confirm public activation. The JSON body contains type `release.built`, site, release and created (Unix milliseconds). Verify X-Flow-Signature as `sha256=` followed by the hex HMAC-SHA256 of X-Flow-Timestamp, a period and the raw body, using the decoded secret bytes. Reject stale timestamps and deduplicate Idempotency-Key values. Return a 2xx response to acknowledge.

The existing scheduled handler claims up to six events per invocation and retries up to five attempts with increasing delays. Delivery pauses during archival. Changes to the registry revision or destination cancel pending deliveries. Disconnect the mapping before transferring a site. Check status in website releases. No new runtime binding is required for installations that leave webhooks off.

## Recovery checkpoints

Apply migration 0033 before starting this Worker. It adds schedule, backup kind and cleanup records to the existing database. Use the existing five-minute trigger. Each tick can process one due site and remove up to 20 retired objects. Check D1, R2 and CPU usage before enabling daily copies. Each content snapshot supports up to 25 pages and posts, 12 images, 12 resources, 10 collections, 40 items and 8 MB of JSON. A failed verification leaves previous checkpoints available.

### Offline operator drill

Use Node 24 on a trusted recovery machine. Take a consistent offline SQLite copy of the installation database and a matching directory of actual bucket object bytes named by key. A SQL text dump, a Wrangler storage directory and an object listing are not interchangeable with these inputs. Pause changes during capture. Store private directories outside the checkout on encrypted storage. They contain user data, credential records and active sessions.

```sh
pnpm recovery create /private-copy/flow.sqlite /private-copy/bucket /external/checkpoint
pnpm recovery verify /external/checkpoint
pnpm recovery restore /external/checkpoint /rehearsal/new-copy
```

Use fresh destination directories with existing parents. Restore verifies the source, writes a separate copy and verifies it again. Only trust a successful exit. An interrupted attempt may leave a partial directory. Verification checks database integrity and foreign keys, embedded resources, media, saved backups, release hashes and any active pointers present. Legacy releases without manifests require independent preservation. The inventory includes hashes for extra files and reconstructs the form metadata needed when restoring release pages. It cannot identify omitted unreferenced objects or a missing active pointer. Compare the source inventory independently and protect the manifest from tampering.

This tool does not fetch or replace live D1 or R2 data. Preserve deployment configuration, secrets, provider metadata and separate analytics storage independently. Review recovery targets, invalidate old session credentials and test on isolated infrastructure before any live cutover.

## Page access upgrade

Migration 0035 adds page_access and an ownership transfer trigger in the existing D1 database. No additional Worker bindings are needed. Apply it before running the updated Worker. Keep the bucket private. Access controls depend on requests going through the Worker. Check CPU limits during a password submission on the owner's test installation.

After enabling protection, review and publish a full release. Check the public address in a signed-out browser, test a wrong password, then use the correct one. Verify the page is absent from the sitemap and feed. A previous public release can still be served until replaced. Do not downgrade to code that lacks page access checks while protected content is present.

## Workspace performance policy

Apply migration 0036 to the existing D1 database before starting this Worker. It creates performance_policy with one optional row per workspace. Existing workspaces start with an advisory 200,000-byte page budget. No public request reads this table. Site backups inherit the destination workspace's policy on restore.

Before enabling strict mode, review existing release and schedule requirements. A release created before this migration has no peak byte count. Strict workspaces must review and rebuild those releases or explicitly return to advisory mode before reactivation. Failed scheduled activation leaves the live pointer unchanged. Taking a site offline is always possible with publish permission.

Public assets addressed by a content hash now use a one-year immutable cache lifetime. New bytes get a different URL. Previously published copies can remain in browser caches after unpublishing. Keep private files out of public releases.

### Public form protection

This optional feature requires a mapped public HTTPS domain separate from the installation host. Register the public hostname with [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/), including any aliases where the widget should work. Set the public Worker variable `FLOW_FORM_TURNSTILE_KEY` and store its matching private key as the Worker secret `FLOW_FORM_TURNSTILE_SECRET`. Keep the account widget settings separate. No migration or new resource binding is required.

Enable protection in the form editor and review the release. Live visitors follow a link to a dedicated form page. The widget needs JavaScript and submissions are accepted only after server verification. Check the provider's terms, usage limits and privacy requirements before enabling. Missing settings or an unmapped site block new protected releases. Removing the keys disables existing protected forms until restored. To discontinue use, turn protection off on each form and republish first. A static export still links to the running Worker.

### Optional installation metrics

To enable the owner report, store a JSON object as a single Worker secret named `FLOW_WORKER_METRICS`. Set `account` to the 32-character lowercase hexadecimal account ID, `script` to the deployed Worker name, `plan` to `free` or `paid` and `token` to a dedicated account-scoped token with Account Analytics Read only. Keep the entire value out of the repository, browser and logs. Remove the secret to stop requests. Each owner refresh makes one [Workers Analytics query](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/) and consumes Worker and provider quota.

The [Workers Free reference](https://developers.cloudflare.com/workers/platform/limits/) was checked on 2026-12-23 at 100,000 daily requests per account. The warning compares one Worker's estimated requests since midnight UTC to 80% of that allowance. Other Workers can exhaust it earlier. Sample delays, missing rows and permission changes can affect reports. Review the provider dashboard for account-wide consumption, [pricing](https://developers.cloudflare.com/workers/platform/pricing/) and any charges before enabling extra traffic. D1 and R2 warning thresholds remain operator-defined.

## MCP draft receipts

Migration 0037 adds mcp_draft_writes and requires no backfill or new binding. The signed source-only updater excludes schema changes. Use the operator migration path for this release. Preserve the new table on a code rollback. Avoid retrying pending edits against an older Worker that does not implement receipts.

## Domain operator commands

Tested with simulated API and DNS responses only. Use Node 24 and a trusted operator checkout. These tools support full Cloudflare zones with assigned nameservers. They do not transfer domains, change nameservers, overwrite existing DNS records or provision billing. Attaching or detaching a Worker Custom Domain **can change DNS and live traffic**. Schedule changes with the account owner. Use a single writer across all checkouts, including dashboard sessions.

### Read access

For optional dashboard monitoring, set the Worker secret `FLOW_CLOUDFLARE_READ` to a JSON object with string fields `account` (32 hexadecimal characters), `script` (exact production Worker name) and `token` (read-only scoped API token). Scope Workers Scripts Read to the installation account. Limit DNS Read, Workers Routes Read and SSL and Certificates Read to the relevant zones. No Global API key is needed. Leave the secret unset to disable provider calls. To use deployment history alone, only grant Workers Scripts Read. Domain checks need the zone permissions too.

The installation owner can open Infrastructure to view the last five returned [Worker deployments](https://developers.cloudflare.com/api/workers/deployments/methods/list/) and version allocations. In Domains a site manager who is also the installation owner can check a configured host against the [zone](https://developers.cloudflare.com/api/zones/methods/list/), [DNS records](https://developers.cloudflare.com/api/dns/records/methods/list/), [Worker routes](https://developers.cloudflare.com/api/workers/routes/methods/list/), [Worker domains](https://developers.cloudflare.com/api/workers/domains/methods/list/) and [certificate packs](https://developers.cloudflare.com/api/ssl/certificate-packs/methods/list/). Certificate pack dates are provider metadata. Confirm the served hostname and active release with **Check HTTPS route**. A permission error leaves website configuration unchanged.

### Operator workflow

1. Set local environment variables `FLOW_DOMAIN_ACCOUNT`, `FLOW_DOMAIN_SCRIPT` and `FLOW_DOMAIN_TOKEN` using a secret manager. Start with the same read permissions. Keep the token out of shell arguments, Git, browser forms and logs. Use `pnpm domains zones` to review accessible zones. For an external registrar, compare all records including MX, SPF, DKIM and DMARC before making any changes. Coordinate DNSSEC and nameserver changes with the owner. Wait until the intended zone is active.
2. Run `pnpm domains check HOST` with one lowercase hostname. Compare the zone, assigned nameservers, delegation, DNS results, existing bindings, routes and certificates. The operator's resolver sees NS, A and AAAA queries. A conflicting record, unexpected delegation or inconclusive lookup blocks a new attachment. Resolve discrepancies with the owner. Never delete an existing record to force approval.
3. Set local `FLOW_ADMIN_HOST` and `FLOW_DOMAINS` to the actual installation hostname and current mapping JSON (use `{}` for an empty map). Include the current `FLOW_REVIEW_HOSTS` if configured. Use `pnpm domains map HOST - SITE_ID` to print a proposed mapping. For reassignment use `pnpm domains map HOST OLD_SITE_ID NEW_SITE_ID`. For removal use `pnpm domains map HOST SITE_ID -`. Compare the entire output, especially the first hostname of each site. The command only prints JSON. Check the destination website ID in Flow, stage the proposed values locally and run `pnpm domains validate` before applying them through your deployment process. Verify the live configuration separately.
4. For a new attachment, first deploy the verified mapping. With owner approval, supply a separate short-lived CLI token scoped to this account with Workers Scripts Write and the required read permissions. Run `pnpm domains attach HOST SITE_ID CONFIRMATION` using the exact attach confirmation from the check. The command rechecks provider state and delegation before [attaching](https://developers.cloudflare.com/api/workers/domains/methods/update/). Only the explicitly selected production Worker is supported. No override flags are sent.
5. To [disconnect](https://developers.cloudflare.com/api/workers/domains/methods/delete/), keep the old mapping until `pnpm domains detach HOST SITE_ID CONFIRMATION` has verified removal of the exact binding ID. Disconnect before reassignment to avoid serving the wrong site's content. Apply the new map, review canonical URLs and get a fresh confirmation before reattaching.
6. Restore read-only access. Inspect the result again after propagation. Check the website, TLS, aliases, canonical URLs and admin API rejection. Publication remains a separate decision. After a timeout or failed post-check, inspect remote state before repeating any operation. A local lock under `.wrangler` guards simultaneous changes to the same hostname from this directory only. Confirm no command is running before removing a stale lock.

### Isolated preview and staging

Use a dedicated website with a separate site ID and only content approved for public review. Map its hostnames normally. In `FLOW_REVIEW_HOSTS` label **every** hostname for that site, for example `{"preview.example.org":"preview","stage.example.org":"staging"}`. Use separate site IDs for independent releases. Validate both maps together. Inconsistent mappings can interrupt routing.

These addresses serve the site's active public release. The same restrictions cover its temporary URL. Crawlers receive noindex directives, feeds and sitemap requests are rejected, and form submissions, password unlocks, consent changes and Flow page measurements are disabled. Review hosts bypass primary alias redirects. Absolute links in releases may still point to the site's primary hostname. Review mode provides no access control. Keep confidential drafts in the authenticated designer.

## Full offline installation export

Start with a trusted, verified Flow recovery checkpoint containing a standalone SQLite database and actual object bytes. Use a clean Git checkout corresponding to that installation with its tracked owner wrangler.jsonc. Keep the checkpoint, checkout and new output directory separate. Use private encrypted storage. These commands neither fetch Cloudflare data nor modify a running site.

1. Run `pnpm recovery export CHECKPOINT CHECKOUT NEW_DIRECTORY`. The destination must be new. The command verifies the checkpoint, copies its data and selected tracked application files, checks the copies and writes installation.json. It fails if a second writer owns the destination. Treat interrupted output as incomplete.
2. Run `pnpm recovery verify-export NEW_DIRECTORY` after any transfer. Store the checksum of installation.json separately through a trusted channel. The inventory detects changes relative to that file. It does not authenticate an untrusted export.
3. Rehearse with `pnpm recovery rehearse NEW_DIRECTORY/data` and restore data to a fresh local folder with `pnpm recovery restore NEW_DIRECTORY/data EMPTY_DESTINATION` where the destination path does not yet exist. Follow the offline operator drill for the independent data copy.
4. The application directory includes source, migrations, dependency manifests, license and the tracked operator configuration. Reinstall dependencies with the frozen lockfile in an isolated environment. Compare with a trusted source revision before executing restored code. Test using isolated resources. Never deploy an exported configuration blindly.

This is a private installation copy. The database and object bytes can contain credentials, sessions and customer information. The export excludes Git history, ignored and untracked files, local environment files, generated builds and external provider state. Back up Worker secrets, signing material, DNS configuration and service credentials independently. The exported wrangler.jsonc is copied verbatim. Never store secret values there. No installation export belongs in a public source archive.

### Verify control of a custom domain

Use Domains → Check mapping to obtain a TXT record for a custom host. Alternatively set `FLOW_ADMIN_HOST` to the administration hostname and `FLOW_DOMAINS` to the current mapping JSON, then run `pnpm domains challenge HOST SITE_ID`. Publish the exact displayed TXT name and value through the DNS operator. Use Check TXT record or `pnpm domains prove HOST SITE_ID` to check the answer. Neither CLI command needs a Cloudflare token. The browser action sends the record name to [Cloudflare's DNS over HTTPS resolver](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/). The CLI uses local DNS resolution.

The challenge binds the hostname, site ID, administration hostname and UTC day. The current and previous UTC days are accepted. Allow for DNS caching and use a fresh challenge after expiry. Set `FLOW_REQUIRE_DOMAIN_PROOF=true` in the operator environment to require a fresh matching answer during attach. Keep the record through that check. Remove it afterwards. This check demonstrates DNS control only. All existing zone, route, approval and mapping checks still apply.

### Optional Workers Builds monitoring

For installations using Workers Builds, supply `FLOW_WORKER_TAG` as the 32-character lowercase hexadecimal external script ID alongside the existing `FLOW_CLOUDFLARE_READ` configuration. Use a scoped read permission supported by [List builds](https://developers.cloudflare.com/api/builds/methods/list/), such as Workers CI Read. Omit the tag to disable this query. Infrastructure shows up to ten results for the owner, separately from deployment allocations. Check the relevant build logs for details. Failed deployments from third-party pipelines may only appear in the pipeline itself. No live provider call was made during local verification.

## Upgrading to the relational catalog and delegated roles

An existing installation needs **all pending migrations through 0040 before the new Worker starts**. Use the operator migration path for this baseline. The signed single-expansion controller remains limited to its generated SQL grammar. Preserve the existing database, bucket, domain configuration, secrets and other bindings. No new binding or service is required.

1. Pause competing deployments. Save a verified checkpoint and test `pnpm recovery rehearse /external/checkpoint` on an isolated populated copy. Check database size, row counts, quotas and available time. Migration 0038 reads existing content, designs, media descriptors, templates, extension registries and release manifests and creates additional records. It runs as a normal [D1 migration](https://developers.cloudflare.com/d1/reference/migrations/). Large installations need a separate maintenance plan if a single migration cannot fit their limits.
2. Apply pending migrations to the intended DB binding in order. Check the ledger through 0040 and foreign keys before switching the Worker. If an interruption occurs, inspect which migrations committed. Preserve all successful entries and retry the first pending file. Stop for a schema mismatch.
3. Validate the dashboard, permissions, site usage counts and a private draft on the target installation. Check a previously published URL and verify its active release stayed unchanged. The installation owner can optionally assign monitoring access. No new roles are assigned by default.
4. A code rollback keeps these tables and triggers. An older Worker sees specialized site roles as viewers and cannot manage the additional grants. Ordinary workspace administrators keep their existing rights. Revoke delegated access before rollback if needed. Older bulk editors may report a conflict after a successful change because they count history writes. Inspect the latest record before retrying.

Migration 0040 initializes settings, sign-in metadata, usage totals, managed authorizations and current publication job states. Review rehearsal write counts, database growth and trigger costs before switching. Historical job transitions before migration cannot be reconstructed. Both creation switches start enabled. If you pause new invitations or connections, the database continues to enforce the pause after a code rollback. Review the desired policy before rolling back because earlier dashboards lack these switches.

### Optional zone changes from a trusted operator machine

These two commands have simulated provider coverage only. Use the domain read configuration above with the exact current mapping. Pin `FLOW_DOMAIN_ZONE` to the intended zone ID. Keep write credentials off the Worker and outside source control. Each preview reads the provider and checks delegation. Review the account, zone, site, hostname and target with the owner. The confirmation covers that operation for up to ten minutes. It is a guard against mistakes, not a credential. Serialize operator actions across machines and check DNS or the cache after any timeout before retrying.

- For a mapped host, preview `pnpm domains txt HOST SITE_ID`. To [create the verification TXT record](https://developers.cloudflare.com/api/dns/records/methods/create/), use a separate short-lived DNS Write token limited to that zone in `FLOW_DOMAIN_TXT_TOKEN`. Run `pnpm domains txt HOST SITE_ID CONFIRMATION` with the returned confirmation. Flow leaves an identical record alone and refuses to replace other records. After propagation, run `pnpm domains prove HOST SITE_ID`. Review expired records manually with the zone owner.
- For an attached production hostname, preview `pnpm domains purge HOST SITE_ID /news/`. For [single-file invalidation](https://developers.cloudflare.com/api/cache/methods/purge/), provide a separate Cache Purge token for that zone in `FLOW_CACHE_PURGE_TOKEN`. Run `pnpm domains purge HOST SITE_ID /news/ CONFIRMATION`. This requests exactly one HTTPS URL with the default cache key. The command accepts slash-terminated paths with ASCII letters, digits, underscores and hyphens. Custom cache keys and site-wide invalidation are outside its scope.

Remove temporary credentials after the operation. None of these commands changes the deployed map or publishes a draft.

### Include static code in a private recovery copy

Save each project's settings from Customize ZIP into a dedicated directory. Use the generated `flow-code.SITE_ID.RELEASE_ID.json` filenames. Include 1 to 100 files, up to 256,000 bytes each. Use a checkpoint containing the corresponding verified releases.

```sh
pnpm recovery export-projects CHECKPOINT CHECKOUT SETTINGS_DIRECTORY NEW_DIRECTORY
pnpm recovery verify-export NEW_DIRECTORY
```

The optional version 2 inventory covers the exact settings bytes in `projects/`. The regular `export` command still creates a version 1 copy. Keep both private. To recover edits, verify the copy and load the corresponding file from Customize ZIP on the restored release. Review the code again before using it. Verification never executes or publishes it.

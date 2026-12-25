# Flow architecture decisions

## Deployment boundary
One customer-owned Worker routes all traffic before static assets. Serve administrative UI, cookie API and future OAuth resources only on the installation origin. Require HTTPS outside loopback. Before setup allow the default workers.dev host or explicitly configured admin host. Reject unknown hosts. Serve a restricted, scriptless release dialect under /s/{site}/ for temporary addresses. Production custom domains need independent verification. Never enable arbitrary code on the privileged origin.

## Persistence and trust
Use D1 relational keys, foreign keys and unique constraints for identity and site membership, Drizzle SQL for bound reads and D1 batches for transactional writes. A singleton installation row arbitrates concurrent bootstrap attempts. Use deployment-provided entropy, salted password hashes, expiring opaque session cookies, hashed tokens, same-origin writes, server-enforced permissions and audit records. Recovery must require a second possession proof. Restrict site-only grants independently of workspace membership. Resolve the authorized parent on every read and write. No automatic garbage collection.

## Content path
Version and validate a bounded JSON tree. Use the same schema for starter documents, editing and rendering. Save a new revision conditionally against a base version. Compile escaped semantic HTML before activation. Write immutable objects under site and release prefixes, then atomically replace one pointer. Include the release in cache keys. Preserve all previous objects for rollback. D1 and R2 do not share transactions. Failed staging can leave orphan files. Never expose a draft as a fallback.

## Constraints
Worker CPU, request memory, D1 row size, batch limits, R2 operations and provider billing constrain site sizes. Benchmark password cost on the target plan before launch. Split expensive jobs before lifting limits. Reserve Durable Objects for coordinated collaboration, Queues for long jobs, and separate privileged CI for upgrades. No update credentials in the Worker. No vendor callback. Add normalized tables as services land. One deployable TypeScript root avoids orchestration dependencies. Keep the browser bundle separate from Worker code.

## Risks and release blockers
Test hostname confusion, session replay, bootstrap races, malicious markup, stale saves, cross-site references, broken activation, cache isolation and restore into populated databases. External host authorization, signed upgrades, OAuth grants and live quota tests need separate evidence. See SECURITY.md and TESTING.md.

## Preview realization
The same renderer generates the sandboxed designer iframe and standalone pages. The admin sets only validated style properties and the renderer escapes all user text. Manual publication stages files under the site release ID. R2 conditional writes guard one pointer and the edge cache keys isolate host, site, release and file. Cache reads do not require D1. Public HTML, XML and text use a weak ETag derived from the immutable site, release and file key. An If-None-Match hit returns HTTP 304 only after routing and file existence checks. Review hosts stay private and bypass revalidation. Content-addressed media retain their immutable policy. Admin requests bind to the original setup origin. FLOW_DOMAINS is a manual operator trust boundary, not proof of domain ownership.

The MCP resource server accepts independently verified external JWTs and optionally opaque Flow tokens bound to a registered client and one site. Individual D1 grants bind issuer, subject, client, granting account and site. Changing a draft uses the same version check and document service as the editor. Role, release and infrastructure management are omitted from the MCP surface.

Backups batch reads of current pages, media descriptors, collections and items, then copy content-addressed image bytes into a versioned JSON envelope. Verify before recording success and again before restoration. Write images into a new site prefix before committing a new private site and its content in one database batch. No activation follows a restore.

## Release-specific inputs
A review includes page versions plus a digest of origin, design revision and selected collection data. Publishing compiles bounded HTML, CSS, RSS, robots and sitemap output and records an immutable file manifest in D1. Versioned redirect rules switch with the R2 pointer. Staging skips activation. The scheduled handler checks permissions again and uses a conditional pointer write against the observed ETag. Failed activations can leave private release files. Operators should account for retained R2 storage.

Anonymous contact submissions use an explicit public POST route. Each action identifies the release, page and block. A composite foreign key keeps the submitted answers tied to the exact field names and consent version. Public reads use the cached static response. Only submission and administration touch D1 for form processing.

## Interaction, reporting and update boundaries
Linked instances store component references with local overrides. Rendering expands nested definitions with bounded depth and element counts. Cycles and missing references fail validation. The design revision participates in release review, so editing a shared definition invalidates pending reviews and leaves activated files unchanged.

Typed animation settings generate bounded CSS transitions and keyframes. Native details elements handle toggling without scripts. Effects are omitted on the editable canvas and respect reduced motion in preview and exported HTML.

The optional INSIGHTS binding routes successful page reads and form accepts asynchronously to a separate SQLite-backed Durable Object per site. Public delivery does not wait on analytics. The object serializes opt-in changes by revision and increments dimension counters together. Workspace reports page through managed sites. No D1 read is required for view counting.

Author, analytics, library and design permissions extend a connection with an explicit extra grant. Tokens must carry the corresponding scope. A foreign-keyed request ledger commits a draft and its retry key together. The MCP release check invokes the dashboard compiler without activation.

Owner-only update notices use a pinned public key. The Worker revalidates cached signatures from private R2 storage and contacts GitHub only when the operator enables online checks. The source installer runs outside the Worker. Signed manifests bind a managed base tree to a target tree and patch. The controller checks an independent public key, expected source, policy, version and local tests before a fast-forward. Hosted automation separates candidate execution from the runner that verifies the exact tested tree and pushes it. See [update policy](UPDATE_POLICY.md).

## Account integrations and backup access
Email challenges bind a digest to one user, purpose, address, expiry and account epoch. A successful email reset advances the epoch in a conditional write. Organization login uses a separate code exchange and a single-use D1 record bound to a browser cookie and provider configuration. The login issuer cannot grant MCP permissions. The optional Turnstile check is independent of password and local factor checks.

MCP export requires both a dedicated grant and scope. Each call resolves authorization for the current site, audits access and reads a bounded range from a saved backup. The caller verifies the assembled bytes against the snapshot checksum. This interface never creates or publishes a site.

## Managed MCP authorization

An optional operator registry defines public MCP clients, exact redirects and permission ceilings. Browser consent creates one connection and one short-lived code in a D1 batch. Access and refresh credentials are random opaque values stored as digests. Token exchange and rotation use conditional writes. A trigger retains spent refresh digests until the connection is removed. A replay removes that connection and cascades to dependent grants and requests. The resource endpoint checks registration, audience, account epoch, expiry and workspace membership. It also limits a managed identity to the exact granting connection. External JWT grants use the independent configured issuer.

Provisioning requests require an explicit grant, matching scope and a manager's one-time decision. A clone compares an immutable content digest before copying. Private site creation shares the normal dashboard creation path. Authorization and administrative review never activate a public release.

## Workspace design libraries

Shared classes reference typed variables by ID. Class values resolve before local overrides. The renderer emits dark token variants under the system color preference. Workspace owners and admins with site management access can capture a portable copy of the saved design. A conditional D1 insert checks the source version, next revision per title and workspace capacity together. Reads require workspace membership with the same management rights. Import uses the destination site's existing versioned design write.

## Site transfer and import boundaries

An owner offers one active website to a current collaborator. Acceptance rechecks both memberships, expiry, originating workspace and scheduling state. A D1 trigger creates the destination workspace and moves the site and composite audit references together. The same batch revokes credentials and memberships conditional on the unique destination. Removing a recipient or archiving cancels open offers. Custom domains and form delivery must be disconnected before acceptance.

A dedicated browser worker retrieves individually approved WordPress media. Its connection policy allows the selected HTTPS origin only. Requests omit credentials and reject redirects. The browser enforces CORS and the importer checks the size during streaming. The server never acts as a URL proxy.

## Declarative review and delivery

The SDK validates exact capability declarations and bounds manifests to 16 KB. Component insertions and collection options become ordinary site data. Release review and MCP resolve linked content before evaluating checks. Each build checks the extension version and workspace again when writing the release. D1 records a pending event in the release transaction only when the installation and site have both opted in. A conditional lease limits concurrent sends. The scheduled handler signs metadata with the site-specific key and suppresses redirects. Pending events are cancelled on transfer.

## HTTPS routing checks

A manager can test an active custom host from a dedicated browser worker. The worker issues an anonymous HEAD to /.well-known/flow-route with a fresh UUID and rejects redirects. The mapped host checks the request Origin against the activation origin and returns an uncached digest of the HTTPS origin, site ID, release ID and nonce. The browser compares this diagnostic before alias redirects. The digest identifies configuration mismatches. It provides no proof of domain ownership or certificate expiry. Domain checks do not contribute page views.

## Recovery scheduling

The existing cron claims one due site with a conditional 30-minute lease. Capture uses the same bounded format as manual backups. A verified R2 read precedes the D1 batch that checks current membership, lease and workspace, records success and retires only older daily copies. An independent cleanup queue retries retired object removal. Archiving or moving the site invalidates the lease and disables scheduling. Restore always creates a separate private site.

The offline recovery command uses SQLite's backup API and verifies actual files against database hashes. It has no network client. Optional pre-update capture runs under the source installer lock before the fast-forward.

## Responsive style compilation

The strict style schema accepts bounded numeric values, enumerated selectors and a small grammar for CSS dimensions and gradients. Component, class and local styles use the same renderer. State properties merge in class order before local overrides. Container thresholds emit stacking rules, and transitions appear only under the reduced-motion preference for normal animation. Class usage counts saved and archived documents through a site-scoped query. Hiding a style is reversible and keeps its ID valid for previously saved documents.

## External draft changes

Migration 0034 preserves read grants and adds an explicit editor flag for draft credentials. The Worker validates the site, issuer membership, account epoch, expiry and scope again in the mutation. A D1 batch guards updates by page version and records the credential, request UUID, input digest, resulting page ID and version alongside an audit event. Matching retries return the recorded receipt even after subsequent revisions. Preview reads never acquire a write reservation.

## Collection relationships and release review

References are scoped by site, collection and record ID. Immutable column definitions select one scalar display field. The dashboard, imports and MCP use the same field validation and check linked IDs against D1. No record deletion endpoint exists. Rendering resolves one level of references and uses the same escaped text renderer as other fields. The shared release fingerprint includes resolved labels. Site snapshots preserve composite keys and reject dangling references. Earlier snapshots without row IDs still restore with newly assigned IDs.

Release comparisons read two site-scoped manifests without loading draft values or modifying the live pointer. Publisher verification reads the stored file bytes separately and checks every listed hash. This does not verify external domain configuration or live delivery.

## Media, previews and page access

Collection records retain scalar cells. The Worker validates rich document JSON using the designer schema. Image IDs and file IDs resolve against the owning site's library. Display rows carry typed metadata for the renderer. The renderer records selected files after applying row limits and language fallback. Publication copies only referenced bytes and verifies their digests. Signed-in draft previews compile in memory, use the installation's authenticated media endpoints and disable forms.

Migration 0035 stores page access separately from editable documents. Versioned changes require the current workspace manager. Restores, duplicates and workspace transfers retain a locked state with no usable verifier. The new manager must set a password. The release fingerprint includes protection versions. Activation checks the site's current protected page IDs against the release manifest before replacing the R2 pointer. D1 changes and R2 pointer replacement remain separate operations.

Protected HTML is a private release object. Only the generic prompt is served through the public page cache. The unlock endpoint checks the active release and current verifier before returning uncached content. Original recovery archives are private. Ordinary static ZIPs omit protected bodies. Custom 404 responses use a separate release object and missing media requests never receive the HTML fallback.

## Addresses, record drafts and clips

Draft paths are lowercase NFC text with Unicode letters, marks and decimal digits. Each segment is bounded by 250 UTF-8 bytes for static export. The Worker accepts UTF-8 escapes once and rejects escaped ASCII separators. Public keys remain scoped by site and release. Canonical overrides refer to another active path within the same publication. Compilation rejects missing targets, chains, cycles and non-indexable targets.

The collection page generator copies selected scalar values to regular drafts. A single insert checks all record versions, remaining capacity, redirects and existing paths. The database enforces unique paths and stores initial page revisions. RETURNING counts inserted pages independently of history trigger writes. The audit entry is in the same batch.

Hosted MP4 clips reuse site_resources and the existing site, release and backup limits. Container checks require a supported file brand, video handler and media data. They cannot establish codec compatibility or file safety. The release cache holds whole objects. A single byte range is sliced after cache lookup. Private requests require site membership. Release reports count full clip sizes.

## Dashboard discovery and reporting

Search checks active site membership inside the database query. Results include draft titles and paths, collection names, file names, image folder names and alternative text. Document contents, collection cells and submission answers stay out of the index. Search uses literal SQLite substring matching and NFC input. SQLite lowercasing is limited for non-ASCII text. The query is sent in the request body. Search and notification responses use private no-store caching. Notifications query current workspace management grants and return aggregate counts on demand.

Workspace analytics aggregates the same UTC window across up to ten active sites per page. A date mismatch across reports requires a refresh. CSV downloads are manager-only and audited. No visitor identity or tracking script is added.

Video elements reference site-owned MP4 IDs and can include a plain-text transcript. Only the site files endpoint accepts the larger upload envelope. The 1,000,000-byte clip limit and aggregate 2,100,000-byte file budget are checked on upload and recovery. The insert checks count and bytes in one statement. Protected releases continue to reject media.

## Structured elements and recordings

Audio and video share storage, transcript rendering, range handling and release accounting. The document validator matches each media tag to its file type. PCM WAV inspection checks RIFF size, format, sample rates, frame alignment, chunk boundaries and data presence. The Worker serves audio with audio/wav. Static exports rewrite audio sources and retain fallback download links.

Lists use one plain-text entry per line. Table cells are bounded rectangular arrays containing a header and one or more body rows. The shared renderer escapes all labels and values, emits scoped column headers and uses native markup without client JavaScript.

## Visitor preferences

A consent block anywhere in the expanded page tree adds an opt-in flag to the review digest, immutable manifest and active pointer. Scheduled activation and rollback read the target manifest. Legacy manifests omit the flag. Public HTML remains cacheable and identical for everyone. Each eligible request checks permission before invoking analytics. The separate preferences response is private and uncached. It accepts only same-origin form posts and returns to a validated site path. The site-scoped HttpOnly cookie stores a shared affirmative value for up to 180 days. A missing flag on a request to a gated release suppresses metrics without changing form delivery.

## Release size policy

Migration 0036 adds an optional versioned policy per workspace. The API checks workspace membership and the current site assignment in the write statement. The audit entry and policy update share a D1 transaction. Review digests include the policy and workspace. Release insertion checks the policy version again. The immutable manifest records the maximum estimated size. Activation, including rollback and scheduled activation, reads the current site's workspace policy before the conditional R2 write. This prevents a stale release from evading a stricter current budget. D1 and R2 remain separate services, so a policy change after that read can race with activation. No policy change takes an existing site offline.

## Shared page landmarks

Site design records can reference a header and footer component by ID. The component root must match its chosen landmark. Whole-page compilation inserts temporary instances with deterministic IDs outside the authored tree and runs the usual component expansion limits. The renderer places those roots before and after main. Linked component and layout changes increment the existing design revision, which requires a full release. Library merges preserve existing assignments. Generated archive pages and system screens keep separate templates.

### Public form challenges and infrastructure telemetry

Protected forms use the release form registry on a mapped public origin. Published HTML links to a dedicated no-store, noindex page with its own script and frame policy. A digest of the release, page and block path binds the widget action. The Siteverify response must match both action and hostname. Keys remain installation settings. The release manifest records the required host for activation checks.

Only the installation owner can request aggregate Worker metrics. The fixed GraphQL endpoint receives the configured account, script and UTC time bounds. The response exposes aggregate counts and a bounded status to the dashboard. An optional provider failure leaves local D1 and R2 checks available.

### Task navigation and operator checks

The dashboard and command palette share a role-filtered task list. Each shortcut opens an existing tool, with authorization repeated on the Worker. Optional setup actions are held in memory for the first website. The domain planner reads the existing mapping and returns only the requested site's proposed entry. The public cache separates origin, site, release and file. A cache read failure falls back to the current release in R2.

The manager capacity endpoint aggregates counts and recorded sizes in one read. It shares its thresholds with the backup parser and capture code. Credentials, form answers and raw documents stay out of the response. The offline migration rehearsal runs separately from the Worker and the signed installer.

### Designer navigation and release review

The page chooser and revision history read existing site-scoped endpoints. Switching to a new page remounts the editor for that page ID. Comparison uses stable block IDs and ignores object key ordering. The collection picker inserts a single schema-validated block into the existing undo history. Pointer reordering is limited to siblings in the editable same-origin sandbox and shares the navigator move operation.

The dashboard and designer use the same release controls. The designer requires its saved page ID and version in the returned review, checks the editor is still mounted and rejects changes made while the report was loading. Confirmation uses the existing Worker permission, version and active-release checks.

## Published image alternatives

A draft image may pair its PNG asset with a site-scoped WebP or AVIF file ID. This uses the existing content-addressed file store and release manifest. The browser checks decodability during upload. The Worker checks container structure, dimensions and size without decoding compressed pixels. The static exporter rewrites picture sources and matching preload URLs while keeping canonical references absolute. Backups include the file in the existing resource list. Older versions may reject the new file formats or discard the optional block fields when editing, so keep a backup before rolling back.

## Retryable MCP draft edits

Migration 0037 keys each receipt by connection and request UUID. Hash the tool name and parsed input, then store only the fingerprint, page, revision, timestamp and relevant element IDs. A connection deletion cascades to its receipts. Every tool invocation still checks the site, user and scope. Read the draft before checking the receipt so a concurrent commit is visible either in that lookup or in the guarded update. The database batch records a receipt only when the versioned page update succeeds. A losing writer rereads the receipt and rejects a fingerprint mismatch. This mechanism is limited to draft revisions and does not authorize publication.

## Static export customization

The admin requests a verified ZIP through the existing publisher export route and fetches it again at build time. A lazy Monaco editor and a separate browser worker keep source editing and compilation local. The worker parses markup with parse5, checks styles with css-tree and minifies classic scripts with Terser. It emits hashed assets and relative links for eligible public pages. It never evaluates the supplied code. Settings travel as local JSON files. No extra bindings, migrations or changes to stored releases are involved.

## Domain monitoring and review sites

Optional provider checks use fixed Cloudflare API paths, scoped bearer credentials, bounded listings and validated response fields. No provider call runs in public request routing. The operator CLI shares parsing and inspection code and uses local DNS and a per-host directory lock. No new database tables or required bindings are introduced. Review mode is assigned per hostname on separate website IDs, applies to temporary routes and enforces read-only responses after cache lookup. Release storage and publishing permissions are unchanged.

## Operator rollout and offline export

The rollout CLI and signed installer share a checkout lock. The CLI replays the signed patch against the parent commit, checks the resulting tree and requires a separately approved plan. Offline recovery and schema checks precede version upload. Traffic switches use the Workers deployment API. A switch with unknown ownership is never automatically reversed. Health probes omit credentials and reject redirects. The existing anonymous state response includes the application version. No deployment credential is bound to the public Worker.

The recovery export joins a verified data checkpoint with an allowlist of tracked application files and private configuration. Verification compares the application inventory, data manifest and actual object contents. Distribution of AGPL source uses a separate allowlist that excludes the owner configuration and recovery data.

### Expansion boundary

The installed source verifier admits a single append-only, reproducible migration. The offline rehearsal checks the pinned history, candidate schema and data on a disposable copy. The separate rollout process uses the resulting before and after schemas to gate a D1 batch and checks the old Worker again before moving traffic. No D1 management token is available to the application. See [migration policy](DATA_MIGRATION_POLICY.md).

## Website archive and private import

A workspace manager can request a bounded ZIP at `POST /api/v1/sites/:id/export` with `{"confirm":true,"includeSubmissions":false}`. The portable content and site history share a D1 batch including the manager check. Immutable objects are read by site prefix and verified. An optional 30-day analytics report is read independently. The exporter checks membership, site metadata and the active pointer again before returning the archive. There is no distributed lock across D1, R2 and analytics. A missing object, invalid digest, changed pointer or capacity error prevents a completed export.

The browser checks the size, paths, site identity, reference graph and file digests. Only the portable snapshot enters the existing import preview and private-site creation flow. Recorded backups, responses and releases stay local. The JSON backup and workspace ZIP formats remain available.

## Publication recovery

Every attempt stages immutable files under a fresh release ID. On a staging failure or rejected uniqueness or foreign-key constraint the Worker attempts to remove only that attempt's files. If the database outcome is unknown, files are retained for reconciliation. A conditional pointer write that throws is reconciled by reading the exact activation identifier, release ID and origin. No automatic second write occurs. Infrastructure reads recent redacted publication issue events where audit storage was available.

## Hosting boundaries

Shared hosting remains the runtime. `GET /api/v1/workspaces/:workspace/hosting?site=UUID&site=UUID` is a read-only proposal for one to ten active websites. One query checks workspace management and every selected site. The response uses the versioned `flow-hosting-plan` schema in packages/core/hosting.ts. Each entry provides distinct proposed resource names derived from the complete site UUID, stable across transfers, the existing binding names and an independent manual rollout and rollback scope. Compare each target against existing provider resources and check quotas before allocation. The plan contains no credentials or live resource IDs and grants no authority to provision resources.

A future operator adapter must map each proposal to an independently approved account and resource set. Provision a separate administration origin, fresh setup key, independent repository configuration and checkpoint per target. Initialize the target, import the private copy, establish permissions again and verify release bytes, forms and DNS before any traffic switch. Preserve the source and its route until cutover is confirmed. For recovery restore prior routing and reconcile writes made during cutover. The dashboard never accepts arbitrary deployment credentials or proxies requests to proposed Workers.

## Catalog and record history

The 0038 migration adds 21 tables. Pages produce search metadata, translation membership, navigation menus, redirects, component references, forms and fields. Design documents produce components, token and style records. Component version rows point to the corresponding design revision and position. Other indexes cover workspace layouts, collection field definitions, release files, fonts and extension settings including webhook event subscriptions. Folder and locale lists retain previously observed names. Provider destinations and credentials stay in deployment configuration.

Page lists join the translation table and layout lists use page_templates. Site usage reads the indexed counts. Replacing an editable document updates only its derived entries in the same transaction. The source documents keep their previous format, including for theme palettes, which reuse linked color tokens and shared styles.

Record version history includes each committed revision from direct, bulk and MCP edits. The read API uses a descending version cursor with 25 results per page. Restoration fetches the selected historical row by site, collection, item and version, validates it against the current field definitions and references, then checks both the expected item version and field definitions during the write. A successful restore adds a new revision and audit entry. The active public release stays unchanged. Full website archives include bounded record history. Installation checkpoints remain the recovery mechanism for collaboration data and access grants.

## Installation and site operations

Migration 0040 gives the installation owner a versioned announcement and two creation switches. A conditional owner write, both flag updates and the audit entry share one D1 batch. Database triggers also enforce the switches at insertion time. Sign-in metadata derives from successful authentication events. Managed OAuth authorizations join the site, connection, client registration and session. Operator configuration remains authoritative for allowed clients and hostnames.

Domain plans are site-local intentions. Replacing a plan changes its identifier so stale removals cannot erase a newer plan. Read receipts refer to one user's site summary, timestamp and count. Scheduled publication transitions and owner-only release check results use descending event IDs for pagination. Usage counters include all retained rows. These histories add database writes and require capacity planning. Public release routing has no dependency on the saved plans or read receipts.

The operator tools for static compression, font preparation and private project recovery run locally. Saved static project files are outside the Worker asset tree. Browser customization and offline verification share the same settings schema.

# Development record

## Current preview
Apply migrations through 0040 for record history, delegated roles, MCP authorization, workspace site proposals, shared design libraries, ownership transfers, page protection and workspace performance policy. The preview includes linked components, CSS keyframe sequences, private page reports and CSV exports, signed Git source upgrades, owner release notices and 76 MCP tools. The owner retains Cloudflare deployment and testing.

[The inventory](docs/INVENTORY.md) tracks the broader requirements. Open work includes live report validation, additional MCP client compatibility testing, expanded publisher tools, official release operations, live verification of remote deployment and rollback, field tests and independent security review. Earlier entries below are historical.

## Installation controls, activity and offline recovery

Local acceptance coverage now stands at 1,022 of 1,121 entries (91.2%). The 99 remaining entries include hosted setup and ownership checks, broader MCP retry and approval coverage, three additional clients, usability and assistive technology trials, field performance and independent security testing. This measure counts inventory entries equally. It does not certify production readiness. The owner handles Cloudflare testing and deployment.

- After checkpoint and rehearsal, apply pending migrations through 0040 before the new Worker starts. Ten new tables support sign-in details, owner settings, site domain plans, notification read state, retained usage totals, publication transitions, managed client grants and update checks. No deployment binding changes.
- The owner can pause new invitations and connections. Pauses survive source rollback. They leave existing grants active. Domain plans have no effect on routing. The operator CLI supports explicit creation of a verification TXT and purging one page with separate zone credentials. Tests use simulated responses.
- MCP page duplication now supports optional retry UUIDs. The copy, audit record, receipt and inherited protection share one transaction.
- Offline installation copies can include saved static CSS and JavaScript settings. Local tools prepare WOFF2 subsets and compressed static files. Migration rehearsal compares table layouts and retries and flags more than 10,000 row changes for separate maintenance review.
- See [verification evidence](TESTING.md#installation-controls-operator-commands-and-recovery). No live release, account, DNS, cache or billing changes were made.

## Published page validation

The inventory has 1,001 of 1,121 entries checked locally (89.3%). The three new checks cover starter metadata, render-blocking resources and HTTP responses. The 120 open entries include broader MCP approvals and retries, additional data models, field and provider testing, security review, accessibility and performance goals.

All 13 default starters load in Chrome with scripting disabled at 320 and 1280 pixels, without linked stylesheets or additional network requests. Tests check language, visible headings, canonical and social metadata, indexing directives and horizontal overflow. Published pages, feeds, sitemaps and robots files support conditional reads. Validators change on publication and are isolated by site and file. Real-device performance and user-authored content still require separate review.

## MCP collection retries

Collection creation, renaming and single or bulk record updates support retry UUIDs. These four tools recheck the active connection, workspace authority and site in the write statement. A single D1 batch commits the change, audit entry and receipt. The existing collection import ledger stores only a fingerprint and affected IDs under a separate key for the connection. No migration or binding change is required beyond 0039. Broader MCP idempotency remains open.

## Role delegation, draft review, themes and collection history

The inventory has 998 of 1,121 entries checked locally (89.0%). The 45 new checks include coverage of existing controls. The 123 open entries include ten additional data models, broader MCP retry and approval coverage, hosted MCP clients, accessibility, performance and security checks, provider trials and field testing. These counts measure checklist coverage, not production readiness.

- Installation owners can delegate monitoring through Super Admin. This grant alone provides no website access or update rights. Workspace owners can delegate workspace administration separately. Site Admin, Designer, Content Editor, SEO Manager and Client have distinct site permissions. Clients can leave revision-specific feedback for staff.
- Themes saves named color pairs for linked styles after contrast checks. Saving a theme or restoring a collection record changes the draft only.
- Migration 0038 adds 21 relational tables, including collection record versions. It backfills existing data and maintains derived rows as sources change. History can be browsed and restored. Website exports include bounded record history.
- Migration 0039 adds delegation and review data. Existing installations need a verified checkpoint and operator application of both migrations before the new Worker starts. The signed source-only updater cannot install these migrations. Bindings are unchanged.
- Local checks and upgrade rehearsal passed. See [test evidence](TESTING.md). Cloudflare deployment and live verification remain with the owner.

## Website archives, administration and recovery

The inventory now has 953 of 1,121 entries checked locally (85.0%). The 56 newly checked items include regression coverage of existing functionality and five planning interfaces for future isolated hosting. They do not measure production readiness. The 168 open entries include provider and usability trials, normalized data models, more granular roles, cross-client MCP checks, accessibility and security review and performance targets.

- Website managers can export a bounded ZIP with current content, history and verified release files. A private import reads only the editable snapshot. Responses require explicit inclusion. Keep larger installation exports restricted to trusted operators.
- Components, Localization and Templates are available from website tabs and Find and open. Workspace managers can download a proposed dedicated resource and manual deployment plan from Review websites. Shared infrastructure remains active.
- Domains supports expiring TXT challenges. Optional Workers Builds monitoring reports unsuccessful builds. Both were tested with fixtures. Live DNS, resource allocation, Cloudflare credentials and deployment verification remain with the owner.
- Publication errors distinguish staging, database acknowledgement and activation uncertainty. Duplicate schedules still return conflicts. Update checks retain the last verified metadata on network failure.
- Signed expansions support resumable literal fills of new nullable fields on eligible tables. Installation migrations remain at 0037. No release was signed for distribution.

See [test evidence](TESTING.md) and the [user guide](docs/GUIDE.md#take-a-website-copy-offline).

## Deployment template and upgrade continuity

The upstream deployment check validates both links on the landing page, the README button, binding-based deployment commands and the unprovisioned configuration. Owner deployments keep their own configuration. Cloudflare provisioning remains unverified.

The signed upgrade test now runs the Worker from three temporary source snapshots. It confirms that owner login, MFA, an OAuth grant with token rotation and analytics settings survive an additive local D1 update and code rollback. The test uses generated credentials, isolated storage and a simulated management transport. The database keeps the expansion after rollback.

## Signed expansions and MCP clients

The [signed update path](DATA_MIGRATION_POLICY.md) accepts a single generated additive migration with a verified checkpoint and default migration ledger. Operator approval covers the SQL. Apply uses a separate D1 credential and verifies the previous Worker after expansion. Local tests use a temporary fixture. No new migration, remote deployment or provider credential was added.

The MCP dialog now generates client settings and checks anonymous OAuth discovery. The installed Codex CLI discovered all 76 tools with a temporary read grant and none after revocation in a fresh profile. Hosted authentication, vendor tool invocation and additional client trials remain open.

## Signed rollout and installation recovery

The [rollout controller](UPDATE_POLICY.md#verified-worker-rollout) checks the signed installed tree, deployment identity, existing bindings and a verified data checkpoint. The optional owner workflow is inactive. Simulated tests cover activation, monitoring, automatic code rollback, provider rejection and competing traffic changes. This first controller required a baseline with version reporting and rejected all pending migrations. No live rollout, official release or credential provisioning was performed.

The [installation export](DEPLOYMENT.md#full-offline-installation-export) copies tracked application files and owner configuration alongside verified offline data. Provider secrets and live account settings need independent protection. See TESTING.md for evidence.

## Password sign-in limits

A temporary account-level limit complements existing network throttling. The same gate applies before looking up a user and covers invalid passwords and failed second factors. Verified recovery clears the limit. No additional migration or service is required.

## Domain operations and deployment monitoring

- The installation owner can inspect Cloudflare deployment allocations and check zone, DNS, Worker binding, route and certificate information for sites they manage. Monitoring is opt-in via a separate read-only secret.
- Operator commands can preview mapping changes, compare public delegation, verify zone membership and attach or detach an explicitly confirmed binding. Changes run only on the operator machine. Configuration deployment and final verification remain with the owner.
- Isolated preview and staging sites serve public active releases with noindex headers, disabled form actions and no Flow page measurements. Existing bindings and migration 0037 remain unchanged.
- See [deployment instructions](DEPLOYMENT.md#domain-operator-commands) and [local evidence](TESTING.md). Remote credentials, DNS propagation, issued certificates and live routing are untested.

## Dialog focus

Deferred dialog cleanup now preserves a new focus target when the user has already moved on. The original trigger still receives focus when focus falls back to the document.

## Customized exports and accessible forms

Publishers can edit and validate custom code for a verified release in Releases → Customize ZIP. Shared and individual page snippets compile locally into a separate static archive. Protected placeholders and the error page stay unchanged. Hosted releases still use the standard renderer. Save a settings file to reuse edits across sessions.

The form designer supports help text and text field autofill purposes. The renderer associates instructions with controls and identifies follow-up questions. Local evidence is in TESTING.md. Manual assistive technology testing and live hosting remain open. Migration 0037 remains current.

## MCP retries, validation and pagination

- Added migration 0037 for connection-scoped revision receipts and extended the installation report and offline recovery rehearsal. Existing draft history, bindings and published output stay unchanged.
- All registered tools use strict argument objects. Added page size controls and continuation offsets to resource lists, including a smaller response when UTF-8 records would exceed the output budget.
- Versioned draft text, styling, component insertion, SEO and editorial changes accept a retry UUID. The draft change and receipt commit in one database batch. Other mutation families retain their own concurrency and approval behavior.
- Activity now filters MCP and OAuth events and shows saved draft receipts with older and newer controls. Each successful keyed revision writes one audit entry, even when clients retry.
- Rate-limited requests now tell clients how long to wait. Live provider connections, non-draft workflow retry coverage, remote upgrades and field performance remain open.

## Validated page customization

The designer accepts CSS declarations for the current element and breakpoint as one undoable edit. The page head editor accepts four named metadata fields. Both show validated syntax and convert input into structured data. Body embeds highlight source and continue rebuilding allowed tags. Site-wide snippets, unrestricted stylesheets and executable website scripts remain open. Added regression checks for all six example URL shapes as authored page paths.

## Image delivery, keyboard controls and domain routing

- Media accepts WebP and AVIF alternatives through upload or browser conversion. The designer links an alternative to a PNG, or uses a smaller PNG or phone crop. Previews, publication, budget reports and static exports use the selected resources.
- Page authors can choose a priority image. The renderer skips headers, footers, closed panels and inactive tabs for automatic selection. It emits matching responsive preload attributes and omits base styles for absent tags. Actual LCP remains a field measurement.
- Mapped public HTTP reads upgrade to HTTPS. The optional www mode redirects only the mapped counterpart of the primary for the same site. The domain planner and status list use the same decision.
- Generated menus, accordion groups and dialogs have keyboard and focus regression coverage. Independent assistive technology testing and live provider checks remain open.

## Designer drafts, release review and document comparison

- The designer can switch between saved pages and posts, insert a CMS list with an explicit field selection, and reorder unlocked siblings with a mouse or pen. The navigator remains available for keyboard and touch input.
- Draft release review shares the dashboard's permission checks, scope control and final confirmation. Unsaved drafts and mismatched page revisions cannot open the release report from the designer.
- Version history compares changes to layers and page settings by ID. Loading a version still requires saving the draft. The renderer now includes accessible labels on sections, articles and named groups.
- Extended regression coverage across the shared document schema, editor, compiled pages, template fixtures and existing integration paths. Custom script execution, remote deployment, field metrics and third-party client verification remain open.

## Guided management, capacity and migration rehearsal

- Added a role-aware task guide and palette actions. Setup now offers optional domain and MCP steps on the first website. Added keyboard tab controls, a dashboard skip link, focus return and mobile navigation controls.
- Managers can check usage, portable backup limits and proposed hostname mappings without changing provider state. Duplicate mappings are rejected. If a cache read fails, public requests can read the active release from R2.
- Added offline schema rehearsal against a verified checkpoint and a full configuration comparison across signed upgrade and rollback. See DATA_MIGRATION_POLICY.md for scope and TESTING.md for evidence.
- Updated the acceptance inventory to reflect new tests and previously implemented features with local evidence. Cloudflare provisioning and real client validation remain open.

## Public forms, infrastructure and release discovery

- Added per-form Turnstile with a dedicated mapped-domain page, host and action validation, release checks and isolated script permissions. Ordinary forms keep their existing workflow.
- Extended the owner report with migration checks through 0036, backup schedule health, recent and upcoming integration key expiry, and optional Workers Analytics. This adds no mandatory configuration.
- Added duplicate body copy warnings, direct redirects across hostname and path changes, and explicit loop and chain diagnostics. The dashboard and MCP share draft audit results.
- Extended signed update discovery to three GitHub pages and exact approved tags. Verified MCP access and approval expiry using a deterministic clock and migrated SQLite.
- Cloudflare widget, quota data, live deployment and external client checks remain with the operator. See TESTING.md for local evidence.

## Planning
Empty directory inspected. Initialized main and retained the complete requirements. Owner approved AGPL-3.0-or-later. Initial decisions and acceptance matrix recorded. No remote repository, authorized fresh account or release signing identity selected. All ten phases open.

## Phase 1 · local foundation
Strict checks, three Vitest tests, Vite build, Wrangler dry-run, first local D1 migration and two isolated Playwright runs passed. Tested Chrome on local workerd with real emulated D1/R2 bindings. Verified setup resume, invalid key, missing Origin, simultaneous claims with loser rollback, dashboard, multiple workspaces, invitation replay, site permissions, archive/restore, login, recovery replay, logout. Axe found no violations on welcome and dashboard during the run. Production dependency audit reported no known advisories. CI definition added, remote execution unverified.

Open gates include fresh-account provisioning, hosted CI/CD, free-plan CPU suitability (especially scrypt), real user walkthroughs, deeper role and authentication options, optional domain and MCP steps. No remote actions taken.

## Phases 2–3 · editable drafts
Local workerd + Chrome suite passed with two additive migrations, duplicate slug protection, conditional revisions, cross-site page denial, collection type checks, heading edits on a sandboxed canvas, undo/redo, loading and re-saving an older version, and Tiptap post creation. Four unit tests passed. The first designer test exposed ambiguous Text labels, now separated. The requested GitHub project supersedes the proposed name. Preserved its initial commit. Owner will run live Cloudflare checks.

Open work includes full media validation and variants, full collection relationships, dynamic binding, taxonomy, schedules, custom classes, components, tokens, advanced elements and interactions. Only new sites get a starter. Designer controls beyond the listed tests require further coverage.

## Phases 4–5 · static releases
The Chrome and local Worker suite passed publish review, public HTML without scripts, blog HTML, sitemap, 404, stale version rejection, unchanged bytes on failure, new content on activation, stale pointer conflict, byte-identical rollback and foreign release denial. Axe passed on an isolated copy of the public home HTML. Production CSP correctly blocked script injection by axe on the served page itself. Cache hits and custom domains need remote checks. No Lighthouse score or field measurements yet.

Host mappings are an explicit operator configuration pending verified DNS automation. Temporary URLs are under /s/{site}/. Scope is 25 active pages and 12 distinct images per release. No scheduler, redirect manager or per-page activation yet. Phases 6–10 remain open. Do not rely on this build for live client work.

## Repository and marketing preview
Added standalone landing/index.html for flow.zmime.com. Fixed a skipped heading level found by axe. Tests passed at 1440 and 375 pixels with no horizontal overflow. Current local run passed strict TypeScript, six unit tests, the production build, the main Playwright and landing scenarios and a separate setup race.

## Phase 6 · scoped MCP preview
Initial hosted Verify workflow passed on c5ab259. Added optional OAuth-protected Streamable HTTP using the official SDK, pinned issuer signing keys and site grants. Local Chrome/workerd integration passed wrong-audience rejection, scope and foreign-site denial, dry run, versioned draft text change, revocation, public CSP and isolated HTML axe checks. The public HTML axe assertion was missing in the earlier committed regression file and is now explicitly exercised. See MCP_SPECIFICATION.md for external issuer requirements and remaining client trials.

## Phase 7 · site snapshots
Local D1/R2 tests passed PNG retrieval, invalid upload rejection, cross-site image denial, verified backup with image bytes and collection item, denied viewer backup, foreign restore denial, restoration to a fresh unpublished website, and unchanged live HTML. See docs/GUIDE.md for limits. This covers a manual content snapshot, not full disaster recovery. Daily runs, file import, release copies, installation export, retention management, signed updates and hosted migration trials remain open.

## Hardening and measurement
Seven unit tests passed including interrupted populated migration and retry. Three Playwright scenarios passed including official MCP client initialization, tool discovery and document retrieval. Lighthouse CI recorded 9 ms Journal median TBT with concurrent browser work and 3.5 ms on an isolated run, above the 0 ms target. Both are local lab measurements. Changed the new Journal starter to use the generic serif family and initialized starter descriptions from editable text. Existing sites and releases are untouched. Phases 8–10, production acceptance and remote Cloudflare checks remain open.

## Final local test record for 30725a9
The production build, Worker dry run and three template size and script checks passed. The separate Lighthouse performance assertion suite failed the zero blocking time target on all three starters. See PERFORMANCE_BUDGETS.md for the medians and limitations. No Cloudflare deployment, customer resource provisioning or DNS changes were performed. The owner selected GitHub delivery and will run live trials.

[Hosted verification of 30725a9](https://github.com/ZMime/Flow-By-ZMime/actions/runs/50600408308) passed frozen install, strict checks, unit tests, production build, dry run and Playwright end-to-end tests. Lighthouse is a separate local command.

## Portable snapshots and cloning
Added JSON import preview and direct cloning across authorized workspaces. Each copy starts private without grants, members or releases. The original snapshot limits still apply. Local build, strict TypeScript and all three Playwright scenarios passed. Tested a downloadable backup in Chrome, content counts, media restoration, denied guest actions, malformed collection data, duplicate paths, edited files and preservation of the original public bytes.

## Designer and CMS binding
Local strict checks, ten unit tests, Vite build and all three Playwright scenarios passed with migration 0006. Exercised saving and applying a token and style, inserting a component and undoing it, choosing fields, blocking stale publication after a record change, escaped publication, cloning the design library, cross-site denial and optimistic conflict handling. Components insert as detached copies. Global class deletion, live synchronized instances and conditional layouts remain open. Versioned design data is included in new snapshot files. Older files still import.

## Editing, blog and SEO
Local TypeScript, production build, thirteen unit tests and the complete three-scenario Playwright run passed. Tested duplicate draft and stale duplicate denial, canvas text editing, a query-preserving 301, RSS category escaping, rendered byline, structured data escaping, feed exclusion and contrast detection. The shared canvas uses an approximation of inherited sizes for contrast. Manual keyboard, assistive technology and live crawler testing remain open.

## Release controls
Added private staging, per-page revision comparison, scheduled site activation with cancellation and static ZIP export. Fresh local migrations through 0007 and both Playwright runs passed with fflate 0.8.4. Covered authorization, conflict on a changed pointer, activation via a simulated Cron Trigger, ZIP contents and cancellation. Production dependency audit passed. Actual trigger timing, plan limits and cross-region consistency need live tests.

## Contact forms and submissions
Local checks, all sixteen unit tests, the production build and three browser scenarios passed with eight migrations. Verified concurrent draft edits, designer field insertion and undo, JavaScript-disabled public submission, validation, stale releases, rollback, role and site boundaries, throttling, CSV handling and deletion. The static export points back to the live page. Messages require manual retention management. Conditional flows, Turnstile, provider notifications and webhooks are open.

## Designer loading
The initial designer JavaScript chunk went from 501.8 KB to 87.63 KB minified in the local Vite build. The 414.16 KB rich-text editor chunk loads on first use. The admin entry is separate. Strict checks, sixteen unit tests and all three local browser scenarios passed including Tiptap editing and publication.

## MCP draft tools
Added eight tools and migration 0009. Design access is independent of text access. Tested browser-driven setup and real SDK calls against the local Worker with generated keys. Verified active site grants, draft discovery, history, metadata and link checks, style previews, base and mobile changes, stale writes, invalid style rejection, cross-site denial, unchanged published bytes and revocation. External OAuth and full client trials remain pending.

## CSS interactions
The designer, preview and published compiler support a native disclosure and four motion triggers with adjustable timing. TypeScript, 17 unit tests, build and four Playwright scenarios passed locally, including keyboard activation, focus, reduced motion, timeline parsing and preview undo. No script is required. Cross-browser testing and multi-step sequences remain open.

## Optional analytics
Local bindings exercised SQLite Durable Object counters with simultaneous setting writes, parallel views, form submissions, privacy signals, cached traffic, cross-site and workspace denial and disabling via the dashboard. TypeScript, 18 unit tests, build and four browser scenarios passed. The default configuration keeps analytics unbound. No external analytics or hosted object was provisioned. Verify retention alarms, capacity and billing before adoption.

## Signed source update automation
Implemented an external Git installer, release packaging and an opt-in scheduled workflow template. Three Node test cases cover signature, artifact and policy checks, stale or customized source, parallel locks, failure recovery and rollback. A disposable full application upgrade completed its own install, type check, test suite, build, Worker dry run and exact tree rollback. Temporary test keys only. The optional CI template, official key distribution, real release discovery and remote deployment are unverified. Schema changes require operator review.

## MCP workflow grants
Migration 0010 adds separate author and analytics grants with per-connection draft request deduplication. Tested scope separation, cross-site rejection, simultaneous create retries, request conflicts, preview, post path, SEO version conflict, release validation without publication, aggregate-only reports and revocation. Local TypeScript, build and four Playwright scenarios passed. Hosted clients and the rest of the target tool inventory are outstanding.

## Verification after the workflow changes
Strict checking, 18 Vitest unit tests, three update-manager tests, four Playwright scenarios, three starter checks, the production build, the Worker dry run and the production dependency audit passed locally. The default setup race also verifies that analytics is unavailable without the optional binding. Both nine-run Lighthouse measurements missed the Studio zero blocking time threshold while all three performance scores were 100. See [the lab log](PERFORMANCE_BUDGETS.md). CI and installer action references are pinned. The scheduled update workflow is distributed as an opt-in template only.

## Motion sequences
Added up to five editable intermediate keyframes per effect. Existing single effects still work. Strict types, 19 Vitest checks, three installer tests, the production build and all four Playwright scenarios passed. Chrome checked the intermediate pose, keyframe offsets, undo and reduced motion. Cross-browser validation remains open.

## Linked site components
Added nested linked components, text and root style overrides, detachment, editing and restoration from a library revision. The saved page contains references. Publication resolves the current library before collection, image, form and SEO checks. TypeScript, 21 Vitest cases, three installer tests, the production build and four Playwright scenarios passed. Verified stale reviews, concurrent library writes, missing references, cycle rejection, undo, history access and unchanged public bytes until publication. Property schemas, variants, slots and cross-workspace libraries remain open.

## Library workflow access
Added migration 0011 and six MCP tools under a distinct library grant. Existing permissions stay unchanged. Local strict checks, unit and installer tests, build and all browser scenarios passed. Tested explicit shared-write confirmation fields, missing scope, foreign access, competing component edits, invalid colors, linked and copied insertion, stale library versions and revocation. External provider testing remains with the operator.

## Detailed traffic reports
Site managers can filter by published path, compare short windows and download aggregate CSV reports. Verified path persistence, invalid path rejection, CSV scope and absence of private fields, leap-day rows and unavailable comparisons outside retention. Local production build, strict checking, 22 Vitest checks, three installer cases and all four Playwright scenarios passed.

## Signed release notices
The owner dashboard verifies an uploaded manifest and detached signature offline. Optional manual and daily checks use the same verifier as the Git updater. All four local Playwright scenarios passed with both a temporary pin and the default no-key setup. Verified tampering, wrong source version, non-owner denial, disabled network checks and persistence across reload. Installer tests mock release discovery and check that metadata queries skip the patch. Official keys, hosted downloads and deployed cron execution remain untested.

## Verification after the notice changes
Local TypeScript, 24 unit tests, three installer tests, four Playwright scenarios, three static starter checks, the production dependency audit, build, Worker dry run and signed upgrade and rollback smoke test passed. The scheduled check tests cover disabled modes, timing, setup and failure retention using simulated GitHub responses. All three Lighthouse mobile scores reached 100. Blank and Studio failed the [zero blocking time assertion](PERFORMANCE_BUDGETS.md). No Cloudflare deployment or official release was attempted.

## Localization
Implemented per-draft language and translation groups, alternate links, static navigation, RTL rendering, localized sitemaps and author MCP metadata. Local checks covered hostile access, concurrent edits, fallback and duplicate validation, English and Arabic output, ZIP navigation and French Canadian metadata. An initial setup 503 did not recur on fresh local bindings. All four browser scenarios passed. Collection translation, comprehensive script direction support and translator review queues remain open.

## Owner infrastructure checks
Added on-demand Worker, D1 and R2 read checks, aggregate backup coverage, logical file sizes and recent unsuccessful scheduled publication states. All 24 unit tests, three installer tests, four browser scenarios, strict TypeScript, production build and local Worker dry run passed. Browser tests checked two concurrent requests, guest denial, refresh, recorded file sizes and a scheduling conflict. The previous setup error did not recur. These checks do not measure billing, capacity, TLS expiry, deployment state or external availability. No deployment changes.

## Organize media
Migration 0012 adds site-scoped media details. Local strict checks, unit and installer tests, build, dry run and four browser scenarios passed. Verified concurrent saves, guest and cross-site denial, backup restoration, folder filtering and square crop output. Responsive formats and vector uploads remain open.

## Form presets, redirects and retention
Migration 0013 adds explicit manager-controlled retention. Local strict checks, 26 unit tests, three installer tests, build, Worker dry run and four Playwright scenarios passed. Tested successful 303 redirects, disallowed paths, expiry boundaries, isolation, guest denial, simultaneous saves and resetting retention. External provider delivery remains open.

## Workspace review
Added cross-site draft SEO checks, per-site logical bytes and backup dates, private staging and confirmed publication. Tested two disposable clones through both modes with local bindings. Verified simultaneous usage reads and guest denial. Strict types, 26 unit tests, three updater tests, build, local Worker dry run and all four Playwright scenarios passed. Batch operations are independent per site. No customer drafts were accessed or published.

## Static page sizes and MCP
Added six read tools and browser review of per-page HTML and image bytes. Local checks passed for authorized and foreign sites, analytics scope, UI size details and newsletter and lead presets. All four browser scenarios, strict TypeScript, 26 unit checks, three installer checks, build and local dry run passed. No field performance is inferred from static bytes.

## Read-only API access
Migration 0014 adds expiring single-site API keys. Strict checks, 28 unit tests, three installer tests, all four browser scenarios, build and dry run passed. Real local HTTP SDK tests covered access scopes, foreign sites, simultaneous creation and revocation, session-only denial, pagination, filtering, invalid parameters and dashboard key display. Integration writes and webhooks are not provided.

## Account sessions
Added individual session revocation and authenticated password changes. Verified another user's denial, simultaneous revocations, secondary browser logout, dashboard refresh after revocation, recovery invalidating integration keys, rejection of the old password and reauthentication. Local strict checking, 28 unit tests, three updater cases, build, dry run and all four browser scenarios passed. MFA, passkeys and external login remain open.

## Site extensions
Migration 0015 adds a per-site registry. Version 1 allows editable designer presets and release review checks. Verified editor insertion and undo, guest rejection, schema and permission mismatch rejection, UI installation, explicit enabling, review notes, concurrent upgrades, disabled updates and removal. All 30 unit tests, three installer tests, four browser scenarios, build, type check and Worker dry run passed locally. Executable plugins, external delivery, custom field types and new MCP registrations remain open.

Verification of 34aa635 also included the production dependency audit, signed source upgrade and rollback, three transfer tests, nine Lighthouse runs and hosted Verify. All passed. See [lab results](PERFORMANCE_BUDGETS.md) for individual variations. The upgrade test uses a synthetic compatible source change. Installations must apply schema upgrades separately.

## Import collection records
Migration 0016 enables batch imports and seven collection tools under a separate grant. Strict types, 30 unit and three installer tests, build, dry run and all four local browser scenarios passed. Tested UI preview, cross-site rejection, missing scope, malformed rows, concurrent retries, stale revisions and revocation. Schema changes are limited to collection renaming.

## Blog publication
Added featured images, share metadata, heading navigation, related articles and grouped archives. Verified excluded posts, category escaping, linked headings, related items and cover output. Integration checks covered archive URLs, ZIP fragment rewriting, revision conflicts and publication permission denial. Strict checks, 31 unit tests, three installer tests, four browser scenarios, build and dry run passed locally.

## Operator domain diagnostics
Added hostname validation, optional permanent same-site alias redirects, a manager panel and four read-only MCP tools. Strict TypeScript, 33 unit checks, three updater cases, build, dry run and all browser scenarios passed. Verified malformed host rejection, redirect isolation and paths, concurrent reads, guest and cross-site denial, current release comparison and MCP tool authorization. No live DNS, TLS checks or connection automation.

## Authenticator app
Migration 0017 adds optional encrypted TOTP enrollment. Local strict checks, 34 unit tests, three installer cases, build, Worker dry run and all four browser scenarios passed. Checked default no-key settings, enrollment, password-only rejection, duplicate codes, simultaneous use of a fresh code, security action checks and single-use recovery. Local tests used generated keys. Independent security review and hosted sign-in remain open.

## Conditional form fields
Unit and local browser tests passed, including script-free visibility and discarding a callback number when the request is withdrawn.

## Editorial and media tools
Migration 0018 records a separate editorial grant. Isolated local integration passed across 18 new MCP tools, including read-only and cross-site denial, competing revisions, redirects, simultaneous duplicate PNG uploads and conflicting metadata edits.

Local verification passed with strict types, 35 unit tests, three installer tests, build, Worker dry run and all four Playwright scenarios. The editorial tests use the isolated setup-race installation to stay within the MCP request budget.

## Starter layouts, media and localization
Ten additional starters bring the total to 13. Added version-labelled portable layouts and translation coverage, plus atomic bulk folder changes. Tested fresh block IDs, isolated page and post groups, missing locales, file rejection, browser export, reimport and undo. Bulk moves reject viewers, stale selections and missing assets, preserve alt text and allow only one competing revision.

## MCP preview and text patches
Added private paginated HTML and a single-revision text patch for up to 20 elements. Tested wrong site, missing scope, invalid continuation, duplicate edits, concurrent saves and unchanged public visibility. Local verification passed with strict TypeScript, 51 unit and three installer tests, production build, Worker dry run and all four browser scenarios. No schema or binding changes. Removed the five-page Lighthouse discovery limit after the first run omitted eight templates.

## Workspace template history
Migration 0019 adds workspace layout history without changing bindings. The local integration suite exercises manager access, rejected viewer reads and writes, two competing first revisions, a skipped revision, another workspace requesting an existing ID, historical content and designer undo.

All four local browser scenarios passed after isolating competing writes in the setup-race Worker to respect request limits. Strict types, 51 unit tests, three installer cases, build and dry run passed. The expanded mobile run covered all 13 script-free starters across 39 loads. Each had median 100 performance, accessibility and SEO scores and zero layout shift. Five missed the strict zero median blocking-time target during concurrent local test work. Agency measured 9 ms, Blog 0.5 ms, Business 10 ms, Journal 4.5 ms and Product 8 ms.

## Form delivery
Migration 0020 stores per-submission jobs. SQLite tests with mock HTTP verified concurrent claims, HMAC signatures, omission of answers, retries, maximum attempts, tenant isolation, destination changes and deletion. No provider contacted.

## Publish one page and review connected requests
Migration 0021 adds separately scoped publication requests. Local race coverage verified a private edit stayed off the public site, one winning activation, single-post scheduling, preview-only calls, repeated request IDs, competing approvals, rollback, rejection, revocation and stale review failures.

Strict checking, 55 unit tests, three update-manager cases, build, Worker dry run and all four local Playwright scenarios passed for migrations 0020–0021.

## Passkey sign-in
Migration 0022 adds passkey credentials and short-lived single-use challenges. SimpleWebAuthn verifies user presence and verification on the installation origin. Account recovery and password changes clear credentials in the same transaction. Strict checking, 55 unit cases, three installer cases, build, dry run and production dependency audit passed. Local Chromium exercised registration, login, replay rejection and competing removals with a virtual authenticator. Physical devices and hosted domains remain untested.
All four browser scenarios passed on the resumed run, including passkey removal after recovery.

## Shared components and library transfers
Added named properties, linked leaf slots, up to eight visual variants per component, search and portable library merges. The existing design version guard and editor permission checks protect imports. No new database tables or bindings. Strict types, 56 unit tests, three installer tests, build, Worker dry run and four browser scenarios passed. Coverage includes variant rendering, linked slot expansion, detach, circular references, invalid asset dependencies, duplicate imports and the existing competing design saves and permission checks.

## Responsive images and browser conversion
The image picker supports replacement and a smaller source. Page and component validation, usage counts, release size checks, backup validation and static exports include both image IDs. Media can save narrower PNGs and download browser-encoded WebP or AVIF. SVG import rebuilds simple geometry before rasterization. Local checks passed with strict types, 57 unit tests, three installer cases, build, Worker dry run and four browser scenarios. Chromium tested blocked script markup, SVG rasterization, WebP download and crop. The isolated suite tested missing references, competing edits and both paths and files in a staged ZIP. AVIF encoding depends on browser support and was not verified here. No schema or binding changes.

## Hosted fonts and document downloads
Migration 0023 adds immutable file bytes and versioned library labels. Editors can attach local WOFF2 fonts and downloadable PDF or UTF-8 documents. File headers are checked without scanning for malware. Library files count toward storage and backups. Only referenced files enter releases. The initial suite passed with 57 unit cases, three installer cases, strict types, build, Worker dry run and all four browser scenarios, including concurrent uploads and renames, blocked viewer uploads, invalid file formats, ZIP paths, download headers and backup capture.

## Analytics connector
Migration 0024 adds a dedicated read-only scope and distinct credential prefix to isolate reporting keys from usage and draft access, including when an older Worker is restored. The OpenAPI description and server SDK now expose aggregate reports for the previous 1–30 days including today. Specific vendor integrations remain pending.
Full local verification passed for both migrations. Tested analytics scope and tenant denial, zero-filled reports, disabled reporting, manager-only key creation, and restored file bytes in a separate installation fixture. The suite preserves production throttling.

## External reports and search verification
Added manager-only, on-demand Google Analytics 4, Search Console, Cloudflare Web Analytics and Chrome UX Report totals. A site-specific public verification token can be included on the homepage during publication. Four simulated provider tests and local permission checks passed. Live provider credentials, data and ownership verification remain untested.

## Portable content
Added typed CSV import and spreadsheet-safe export, editor JSON attachments and media ZIP downloads from verified backups. Two CSV unit tests and local browser checks passed. HTML and WordPress XML imports create editable text drafts through the existing page API. Browser checks cover malformed XML, script omission and post metadata. WordPress media still requires manual upload. Complex themes, arbitrary redirects and SEO plugins are outside this converter.

## Workspace content export
Added bounded workspace ZIP downloads for workspace owners and administrators with independent site backups, archive flags and per-file checksums. Two concurrent downloads returned only the expected site and a guest was denied. The complete local pass covered strict checks, 63 unit tests, three update-manager tests, the production build, Worker dry run, three browser cases and the separate installation race. No migrations or required bindings changed.

## WordPress and HTML media
The import preview matches local images by filename, handles WordPress resized filenames and featured attachment IDs, preserves alt text in image blocks and imports HTML, Yoast and Rank Math descriptions. WordPress path redirects are opt-in. Chromium verified image matching, the description, alt text and both old and manually added redirects in a static release. Remote retrieval, perfect theme conversion and unsupported SEO fields remain outside this importer.

## Release distribution
Added offline release verification and separate GitHub draft and publication commands. A disposable Git test with a simulated remote covers tag mismatch, exact version approval, staged bytes and tampering. No release was signed with production credentials, uploaded or published.

## Account services
Migrations 0025 and 0026 add email challenges and single-use organization sign-in requests. Added optional Turnstile checks. Tests exercise isolated SQLite and simulated network responses for competing password resets, MFA, invalid and stale codes, rejected hostnames, wrong subjects, signatures, issuer, audience, browser binding and nonce. Live mail relay, identity provider and challenge accounts remain untested.

## MCP workspace and export workflows
Migration 0027 adds a separate export capability. The resource server offers list_workspaces and export_site, checks current membership and token scope, and pages over immutable backup bytes. Local integration verified grant isolation, missing scope, invalid continuation, assembled backup contents and revocation. The first combined scenario reached the write throttle at logout. Moving export checks to the second isolated installation preserved all assertions and production limits. Strict checks, 67 unit tests, four installer tests, build, dry run, three browser cases and the separate setup race passed.

## Published-page measurements
Ran three local Lighthouse checks for each of 13 static starters on e273c06. All 39 measurements are summarized in PERFORMANCE_BUDGETS.md. Each starter had median performance 100 and zero median layout shift. Seven failed the strict zero blocking time budget. The new summary script checks fixture coverage and prints per-metric medians without changing the assertions.

## Collection translations and installation controls
Added explicit language-specific field mappings with regional, base-language and default fallbacks. Tests cover escaping, private fields, invalid mappings and preserving zero and false. Added optional agency branding and owner-only D1 size and recorded storage budget warnings. Verified a custom installation name and budget warning in the second installation and checked guest denial and concurrent owner reads. The complete strict check, 69 unit tests, four update-manager tests, production build, Worker dry run and both local browser installations passed.

## Managed MCP authorization and workspace proposals
Migrations 0028 and 0029 add registered client consent, rotating credentials and a dedicated private website proposal capability. Exercised the consent screen with a loopback test client and verified invalid redirects, wrong PKCE verifier, audience and scope denial, single-site access, duplicate consent, simultaneous code and refresh exchanges, replay invalidation, revocation and audit events. Tests cover concurrent creation requests and approvals, rejection, revocation and private clone isolation. External issuers remain supported. Named third-party clients still require live compatibility tests.

## Media and collaboration
Added optimize_asset with bounded lossless PNG recompression, preview and content-addressed writes. Two unit cases check malformed input, dimensions, exact scanlines and unchanged output. Local Worker tests cover missing scope, foreign site, concurrent saves and original bytes. Existing users can review site invitations. Simultaneous acceptance, revocation and role changes produced one winner, with guest denials checked.

## Responsive design
The page schema, linked styles, designer, MCP style tool, contrast audit and renderer support a landscape layout between tablet and phone. Added descending custom page breakpoints and bounded fluid text. Browser checks cover the resized landscape canvas and actual computed font size. The SDK returned all 70 required tool names and 72 distinct tools. Strict checks, 72 unit tests, four installer cases, production build, dry run and both isolated browser installations passed.

## Design variables and workspace libraries

Migration 0030 adds immutable workspace snapshots of portable components, classes, colors and variables. Designers can bind compatible properties to named values and set optional dark colors. Shared styles respect local overrides. Workspace managers can review a revision before importing it into another site. Changes do not propagate automatically.

Local formatting, type checks, 73 unit tests, four installer tests, production build, Wrangler dry run, three Chromium scenarios and the isolated installation suite passed. The new concurrency check observed one successful insert and one conflict. It also covered denied access, skipped revisions, retrieval from another site and destination isolation.

## Website handoff and WordPress images

Migration 0031 adds expiring offers and atomic handoff to a new workspace on the installation. Verified denial, cancellation, decline, competing offers, competing acceptances, old invitation invalidation, lost source access and preserved design and audit history. WordPress downloads require explicit confirmation per eligible image. Chromium exercised a simulated CORS host and local file fallback. Unit tests cover URL restrictions, request options, disallowed types and oversized streams.

Formatting, strict checks, 76 unit tests, four installer tests, production build, dry run, three browser scenarios and the isolated setup suite passed. The migration check initially rejected delete statements in a trigger. Credential and collaborator cleanup now runs in the acceptance batch.

## Declarative SDK and release events

Expanded the SDK with editable container components, collection choice fields, site dashboard cards, release rules and two MCP review tools. The local suite passed with 78 unit tests, including disabled and stale extension checks, cross-site denial and rejection of a blocked stage without a release history change.

Migration 0032 adds signed release build events with per-site operator configuration, extension opt-in and delivery status. Final local formatting, strict checks, 80 unit tests, four installer tests, production build, dry run, three browser scenarios and isolated setup passed. SQLite delivery tests covered concurrent claims, signatures, retries and cancellation on destination, extension or workspace changes. Hosted webhook receivers and production delivery remain untested.

## Domain checks and infrastructure visibility

Domain Manager now offers an explicit HTTPS route check for mapped hosts with an active release. Infrastructure displays aggregate host and delivery status and checks the three recent schema tables. Loading the dashboard after sign-in reduced the initial Vite JS chunk from 501.05 KB to 400.21 KB.

Formatting, strict checks, 81 unit tests, four installer tests, build, dry run, three Chromium scenarios and isolated concurrency tests passed. Tested matching and mismatched route responses, Origin rejection, owner-only infrastructure access and concurrent status reads. GitHub verification passed for 67e2e94. All 13 static starter tests passed. The [Lighthouse report](PERFORMANCE_BUDGETS.md) records three zero-blocking-time failures in the 39-run lab collection. Live custom hosts, certificates and provider deployment history remain unverified.

## Recovery schedules, previews and offline drills

Migration 0033 adds opt-in daily site backups, retention and retryable object cleanup. Added selected-page restore, pre-update copies and original release downloads. The offline recovery tool verifies supplied SQLite and bucket copies and can block source installation on failed verification. It never fetches provider data.

Strict checks, 81 unit tests, five update tests, three recovery tests, production build, dry run, three browser scenarios and isolated concurrency tests passed locally. Provider recovery, analytics storage and live scheduled capacity are unverified.

## Responsive styling and interactive sections

Extended the validated style engine with bounded lengths, layout, effects, container queries and pseudo-class controls. Added style duplication, usage inspection and reversible hiding. Added 17 editable section patterns using native controls, radio panels, scroll snapping and dialog commands. No scripts are generated for these patterns.

Strict checks, 101 unit tests, five installer tests, three offline recovery tests, build, dry run, four Chromium scenarios and isolated concurrency passed locally. Corrected a browser selector after the first hover test missed its label. Live browser compatibility outside Chromium remains open.

## REST draft editor

Migration 0034 adds explicit editor grants, preview by default, versioned draft saves, request receipts and audit events. Existing keys retain their original permissions. Updated the dashboard, OpenAPI and SDK. Local strict checks, 102 unit tests, five installer tests, three recovery tests, build, Worker dry run, four Chromium scenarios and the isolated race suite passed.

## Collection fields and JSON transfer

Added date and time, color, slug, video URL, JSON text and multi-select validation plus built-in option editing and a private JSON download. The existing scalar record format carries JSON and multi-select values as strings across the dashboard, MCP and backups. Video fields store links only. No schema migration is required for these fields.

Local checks passed after renaming a duplicate test variable. Results include 104 unit tests, eight updater and recovery tests, strict TypeScript, build, Worker dry run, four browser scenarios, the isolated concurrency suite and 13 static performance tests. The production audit reported no known vulnerabilities.

## Collection relationships and editorial workflows

Reference and multi-reference fields now resolve a selected scalar label on the same site. Site backups retain item IDs and reject broken links. Added field defaults and conditional visibility, record search, field sorting, exact filters, and a version-checked bulk edit with a preview. The collection editor loads on demand. MCP supports filters and bulk_update_collection_items. No new schema migration is required. Current limits include 40 potential linked values per row, 1,000 per batch, and 25 bulk edits at once.

## Release review and blog archives

Added stored release comparisons in the dashboard and MCP, publisher file verification and numbered blog archive pages. Releases retain their existing pointer and manifest format. Static ZIPs preserve relative navigation. Analytics can filter the numbered paths.

## Local test evidence for collections and publication

The first combined run reached the per-address write limit. Moved the CMS scenario to its own local installation without changing production throttling. Corrected a selector that matched the field filter and a number input. Final format, strict TypeScript, 109 unit tests, five installer tests, three recovery tests, production build, Worker dry run and all six Playwright scenarios passed. Coverage includes two competing bulk writers, stale subsets, viewer and cross-site denial, backup recovery, release comparisons, checksum reads and published archive links. Live deployment remains with the owner.

## Verification of af492e9

GitHub Verify passed. Local signed installation, preservation of owner configuration and exact rollback passed. The production dependency audit reported no known vulnerabilities. All 13 static byte checks passed. The separate 39-load Lighthouse run missed the zero median blocking time target for five templates. See PERFORMANCE_BUDGETS.md for measured values and limitations.

## CMS media and templates

Added rich text, PNG, gallery and PDF or text fields. The dashboard, MCP, imports and backups share validation. Media usage includes collection rows. The compiler includes selected attachments in the verified release and skips unselected fields. New drafts can start from built-in layouts and workspace revisions. The local CMS scenario verified ownership denials, racing edits, damaged backups, typed input, media exports and independent draft blocks after narrowing ambiguous browser selectors.

## Private previews and page passwords

Migration 0035 adds manager-only page access settings, hashed passwords, version checks and transfer invalidation. Authenticated previews use private media URLs. Protected releases separate public prompts from private page objects. Backups and duplicates carry a lock without a reusable password. Tested credential changes, cross-site denial, stale publication, restoration, duplication and transfer. Password protection targets text and layout pages. Existing public releases stay live until replaced.

## Search and navigation

Added optional search and social overrides, breadcrumb navigation, structured data, PNG favicons, sitemap indexes and custom 404 responses. MCP can read, update and validate the new metadata. The first browser run passed custom 404 and sitemap checks. The extended run includes favicon and event markup in static exports.

Final local verification passed strict TypeScript, 112 unit tests, five installer tests, three recovery tests, production build, Worker dry run, four standard browser scenarios, the isolated concurrency scenario and the isolated CMS scenario. All 13 static starter checks passed. The production dependency audit found no known vulnerabilities. The prior Lighthouse blocking time finding remains open.

## Multilingual paths, crawler controls and collection pages

Added Unicode path validation, optional Latin transliteration, revision paths, former address suggestions, direct same-site canonical selection and additional robots directives. Draft creation from selected records supports reviewed URL patterns and independent page copies. It requires edit access and current record versions. A race initially reported two conflicts because trigger writes affected the count. Counting returned page IDs fixed the result. The repeated test produced one success and one conflict.

## Hosted collection video

MP4 clips use existing site resources and migration 0035 remains current. CMS validation, backups, range responses, publication, static export and page weight reporting support short hosted clips. Clips share the 12-file limit and the dashboard's 170 KB cap. Browser codec support varies. No video transcoder or automatic captioning is included.

Local verification passed strict TypeScript, 116 unit tests, 8 installer and recovery tests, production build, dry run, 13 static starter checks and all six browser scenarios. The production dependency audit reported no known vulnerabilities. Live Cloudflare behavior, external client trials, official signing operations, field performance and independent review remain open. Signed upgrade, owner configuration preservation, exact source rollback and GitHub Verify passed on 918cecd. A separate Lighthouse run missed the zero blocking time target on eight starters. See PERFORMANCE_BUDGETS.md for medians.

## Dashboard navigation, notifications and workspace reporting

Added global search with Ctrl K and Command K, keyboard navigation, direct draft and collection opening, and media search. The dashboard checks current permissions for content results. Manager notifications summarize recent forms, scheduled release problems, failed deliveries and backup failures. Workspace reports now include daily totals, previous-period comparisons and audited CSV downloads for each displayed group of up to ten websites. An accessibility check found a label mismatch on the search shortcut. The corrected dashboard passed the existing Axe check.

## Video elements and storage budgets

Added a native video element with a required publication label, transcript, sandboxed preview and static export. The editor now accepts MP4 clips up to 1 MB each. The 2.1 MB shared file budget preserves space for the previous maximum of 12 files at 172,500 bytes each. The isolated test checked a real generated MP4 over the previous size limit, cross-site rejection, saved designer input, escaped transcript text and byte ranges. Two concurrent 1 MB writes with room for only one produced 201 and 409. An oversized clip was rejected.

## Release preparation and MCP client checks

A clean checkout can prepare a candidate and record its manifest digest without a private key. An independent offline signer checks the approved digest, validity window, patch and public pin before creating a detached signature. The signed upgrade rehearsal verified the distribution files, installed the update in a disposable clone, preserved the owner configuration and restored the original source tree. No production key, release, Cloudflare account or deployment was used.

The additional plain HTTP MCP client runs in a separate local installation to keep both clients within the unchanged request budget. Verified initialization, ping, discovery, authorized reads and cross-site denials. Hosted vendor client compatibility remains open.

Local verification passed strict TypeScript, 117 unit tests, ten installer and recovery tests, production build, Worker dry run, 13 static starter checks, and six browser scenarios. The production dependency audit reported no known vulnerabilities. The earlier Lighthouse blocking-time finding, production release approvals, independent review and live account testing remain open.

## Audio, lists and tables

Added a site-owned PCM WAV player with an optional transcript, bulleted and numbered lists, and editable data tables. Required captions and column headings are checked before publication. The Media panel reports remaining space in the shared file budget. The editor and export use the same renderer.

Verified 119 unit tests, ten installer and recovery tests, strict TypeScript, production build, Worker dry run, 13 static starter checks, all six browser scenarios and a new offline signing, installation and rollback rehearsal. The earlier dashboard, video and reporting commit passed GitHub Verify. No new bindings, migrations or remote operations were needed for the element tests. Audio is limited to PCM WAV and uses the existing 1 MB clip cap.

## Canvas tools, interactive elements and analytics permission

Added searchable commands and layer context actions, editing-session locks, breakpoint visibility controls, sibling grouping and a local clipboard. Canvas controls support zoom, custom widths and browser fullscreen where available. Added native popovers, five-step comparison sliders, mobile picture sources, figures, built-in SVG icons and static HTML fragments with a restricted tag list. Select and radio fields support conditional validation and published choice checks.

Publishing a consent element gates Flow page and form metrics across the release. The active pointer carries the permission requirement through activation and rollback. Visitors can withdraw permission through a separate uncached page. Releases without the component retain the previous behavior. This feature does not manage third-party services.

Local verification passed strict TypeScript, 123 unit tests, ten recovery and installer tests, the production build, Worker dry run, 13 static performance checks and all six browser scenarios. The signed upgrade rehearsal preserved the installation configuration and restored the original source. The production dependency audit reported no known advisories. No Cloudflare deployment, new binding or migration was required. Live validation, the earlier Lighthouse blocking-time finding and unverified inventory entries remain open.

## Performance Guard, search review and shared layouts

Added a versioned workspace policy with advisory and strict modes, static diagnostics in release review and MCP, and activation checks for manual, scheduled and rollback paths. Apply migration 0036 to the existing D1 binding. Previously built releases without a measurement cannot be activated under strict mode. The default policy is advisory. Existing sites stay online.

Added draft search audits and link suggestions, field-specific form errors, keyboard skip links, responsive CSS dimension variables and shared header and footer components. Authored pages and posts use the selected components on a full release. Publication deduplicates plain ID rules by breakpoint and assigns high priority to a single cover or inline image. Public content-addressed assets have immutable browser caching.

Strict TypeScript, 129 unit tests, ten installer and recovery tests, the build, Worker dry run, 13 static fixture checks, seven browser scenarios and the signed upgrade rehearsal passed locally. Repeated fixture generation initially differed because of random block IDs. Test-only IDs now produce identical output across both passes. The production dependency audit reported no known advisories.

The separate Lighthouse CI run used 39 mobile loads before fixture IDs were stabilized. All starters had median scores of 100 in performance, accessibility and SEO. Five missed the zero median TBT requirement. See PERFORMANCE_BUDGETS.md. No live account testing, deployment, billing or DNS operations were performed.

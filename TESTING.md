# Verification
Run pnpm check, pnpm test, pnpm build, pnpm dry and pnpm e2e in order. The browser suite needs installed Chrome locally or Playwright Chromium on CI. It starts Wrangler on 127.0.0.1:8974 with unique state under .wrangler/qa. Separate launches test competing setup requests and collection workflows with fresh databases. Never aim these tests at a customer account.

For a fresh remote trial, first select an authorized isolated account and approve any charges. Record initial IDs and host, test denial without the key, install, populate two independent sites, inspect storage prefix isolation, then deploy a compatible upgrade and compare IDs, release bytes and access. Exercise an interrupted migration and rollback. See PRODUCT_REQUIREMENTS.md §40 for the remaining matrix. No simulated pass substitutes for this trial.

## Installation controls, operator commands and recovery

295 local checks passed on Node 24. The total includes 203 unit tests, 34 recovery and update tests, 16 simulated domain and provider tests, four static asset tests, 13 static performance checks, one Codex CLI test and 24 browser scenarios. Formatting, template verification, strict TypeScript, build, Wrangler dry run and the signed upgrade rehearsal passed. Both full and production dependency audits reported no known vulnerabilities at the time of testing.

- Local SQLite and Worker tests cover migration of populated installations through 0040, interruption and retry, cross-site relationships, owner-only access, competing settings and plan changes, paused invitations and OAuth consent, revocation, notification conflicts, job history and simultaneous update checks. Role tests use a separate Worker to preserve normal request limits.
- Offline fixtures exercise competing exports, project tampering, renamed or retyped columns, foreign key changes, table replacements and a large migration. The signed 1.0.0 → 1.0.1 → 1.0.0 rehearsal compares local Worker state and original CSS and JavaScript. It uses a test key and simulated external services.
- Browser tests cover the settings command, static settings round trip and a browser-loaded subset font. Asset tests inspect archives and reject malformed input or output collisions. These checks do not measure field performance.
- The MCP race suite sends simultaneous duplicate_page requests, checks the returned copy ID, rejects a reused request with a different destination and a read-only caller, and retries after a later edit.
- Domain tests cover changed bindings, mismatched zones, invalid targets, permission failures, verification conflicts and same-host locking. No DNS, cache, live deployment or billing operation ran.

## Conditional reads, starter browser checks and MCP retries

All 283 local tests passed on Node 24. The run included 203 unit, 31 recovery and update, 12 domain and provider, 13 static performance, one Codex CLI and 23 browser scenarios. Formatting, template verification, TypeScript, production build, Wrangler dry run and the signed upgrade and rollback rehearsal passed. The static tests are separate from Lighthouse and field measurements.

- The public Worker suite checks 200 after a changed release, 304 for a matching GET or HEAD, 404 for a missing file despite a wildcard, and a full response for a different file. The domain fixture confirms the same path on another website cannot match and review hosts omit the validator.
- Each of 13 Playwright starter tests intercepts a local HTML fixture, disables scripting and checks the title, description, language, social and indexing metadata, visible H1, overflow and request list at mobile and desktop widths. These checks cover the default content only.
- The collections suite uses a separate local Worker from the general workflow test to keep both within the normal MCP request limit. It tests competing identical requests, stale versions, name changes, preview behavior, mismatched inputs, read-only denial, revocation and replacement grants.

## Role delegation, themes and collection history

Node 24 local verification passed 270 tests across the suites below. Formatting, TypeScript, template validation, build and Wrangler dry run also passed. The optional `pnpm check:dependencies` production audit reported no known advisories at the time of testing.

- 203 unit tests cover migration interruption and retry on populated data, administrative host routing, cookie policy, CSRF and response headers among other behavior.
- 31 update and recovery tests include isolation checks for the new catalog tables and cross-site foreign keys. 12 domain and provider tests use local fixtures.
- 13 static starter checks passed. These checks do not measure real-device responsiveness or guarantee zero blocking time.
- One local Codex CLI scenario and ten browser scenarios passed. The new `FLOW_ROLE_TEST=1` suite uses a fresh local Worker. It checks competing administrator grants and draft writes, role denials, review notes, palette editing and record restoration. The collections suite now exercises competing MCP bulk edits. Counts now use updated record IDs because history triggers add database writes.
- `pnpm verify:upgrade` checked baseline, signed test upgrade and rollback against local Worker state with simulated external services. The rehearsal starts with 0039 applied. It exercises a separate compatible expansion. Apply 0038 and 0039 manually as documented in [Deployment](DEPLOYMENT.md) for an existing 0037 installation.

## Website export, hosting, recovery and administration

Node 24 local checks passed with 199 unit tests, 30 recovery and update tests, 12 domain and provider tests, 13 starter output checks, one Codex CLI scenario and nine browser scenarios. Formatting, template validation, TypeScript, production build, Wrangler dry run and the signed local upgrade rehearsal also passed. Use a stable dist directory during the browser tests. Rebuilding in parallel can interrupt local asset requests.

- The `FLOW_WEBSITE_TEST=1` suite in `pnpm e2e` runs a fresh local Worker with an isolated fault harness. It tests interrupted installation, two concurrent exports and a draft save, viewer denial, private inbox opt-in, ZIP integrity and reimport to a private site without prior releases or backups. It checks an invited viewer cannot read eleven resource endpoints on the copied site.
- File and database failures retain previously served bytes. Lost database and pointer acknowledgements, competing activations, rollback and owner diagnostics use local bindings. A regression that mapped duplicate schedules to 503 was corrected. The main scenario checks the 409 conflict. Real quota failures remain a provider test.
- The same browser test validates manager-only hosting proposals and downloads, competing design writes, a component rename with a stable identifier, language settings and template selection. Separate SQLite tests exercise the migration chain with identical object IDs in independent workspaces and rejected foreign references.
- A 601-row upgrade fixture interrupts a fill after 250 rows, retains a concurrent edit and resumes. The signed drill ran 1.0.0 → 1.0.1 → 1.0.0 with local Worker state checks at every step. No repository migration was applied remotely.
- DNS, Workers Builds and release outage tests use controlled responses. Verify live permissions, DNS propagation, billing limits, deployment and recovery separately on the owner's account. The static output checks are separate from the Lighthouse acceptance gate.

## Signed D1 expansion, template and MCP checks

- Node 24 passed formatting, `pnpm check:template`, TypeScript, production build and Wrangler dry run. The local suite covers 190 unit tests, 25 update, recovery and template tests, 10 domain tests, 13 static performance fixtures, eight browser scenarios and one optional Codex client scenario. The previously recorded Lighthouse zero-blocking-time issue is still open.
- Template tests reject account or database IDs, changed bucket names, variables, routes, unexpected services, duplicate keys, unsafe deployment commands and wrong repository links. The landing page test intercepts navigation before it can reach Cloudflare. The setup test rejects invalid website types and templates before installation and checks the saved selections.
- `pnpm verify:upgrade` signs a disposable patch that appends a table, a defaulted column and an index. It checks the installed tree, candidate plan, checkpoint, competing exports, approval denial and rollback. It then runs three temporary Worker snapshots on the same loopback port and isolated persistence. The snapshots use the same application implementation with fixture versions 1.0.0, 1.0.1 and 1.0.0. No official release was signed.
- The rollout adapter ran its ledger guard and generated statements through Wrangler’s local D1 batch binding. The transport to the provider was simulated. The test checks the resulting schema after rollback, a persistent owner session, MFA login denial and success, competing analytics settings writes, retained Durable Object state, scoped OAuth site access, token rotation and revocation. Separate SQLite tests exercise interruption, retries, a lost response, concurrent writers, missing authorization, incomplete inspection results, schema drift, incompatible SQL, large indexes and writes from both versions.
- `pnpm test:codex` requires a locally installed Codex CLI. With 0.180.0-alpha.5.1 and the settings generated by Flow, a fresh client discovered all 76 tools and a second client discovered none after revocation. No model session was started. The diagnostic UI runs in the separate collection fixture so that its anonymous challenge does not consume the final MCP rate-limit slot in the installation fixture.
- Hosted OAuth sign-in, vendor tool invocation, live D1 behavior, Cloudflare provisioning, traffic activation and remote rollback remain untested.

## Operator rollout and full installation export

- Formatting, strict TypeScript, the production build and Wrangler dry run passed locally. The suite passed 183 unit tests, 16 recovery and update tests, 10 domain operator tests, 13 static performance fixtures and eight Chromium scenarios. The expanded signed upgrade rehearsal passed separately. The earlier Lighthouse zero-blocking-time issues remain open.
- The rollout unit suite uses an injected Cloudflare API and anonymous HTTP transport. It tests known and changed resource bindings, health gates, authorization failure, split traffic, competing deployment IDs, mismatched recovery content, failed activation responses, three consecutive healthy samples, verified rollback and unhealthy rollback. The signed tree tests reject modified checkouts, unsigned substitutions and concurrent installer or rollback access.
- The signed upgrade drill builds an owner clone with a separate Worker configuration. SQLite and object fixtures include a workspace layout, design data, pages, post, collection, form response, MCP connection, backup, media and an active release. It compares the original inventory with the installer checkpoint and copies after installation and rollback. This checks byte preservation on local copies. It does not measure live traffic or perform a remote migration.
- The drill also runs the rollout plan, rejects an incorrect approval, simulates Wrangler's structured upload receipt and checks that only one writer can export to a new directory. Other recovery tests reject missing bytes, unexpected files, modified configuration, nested output and dirty tracked source. The optional GitHub template was parsed locally as YAML. No owner workflow or live deployment ran.

## Password sign-in limits

- The final local run passed 165 unit tests, 14 recovery and update tests, 10 operator tests, 13 performance fixtures and eight Chromium scenarios. Formatting, strict TypeScript, build, Worker dry run and signed installation and rollback also passed.
- SQLite tests issue simultaneous reservations across case variants and simulated network addresses. They verify independent email limits, Retry-After, window rollover, late session completion, returning a successful slot and clearing the bucket on recovery. The browser regression covers sign-in, second-factor replay rejection, concurrent codes and recovery.

## Domain checks, deployments and review hosts

- Formatting, strict TypeScript, production build and Wrangler dry run passed. Local suites passed with 163 unit tests, 14 update and recovery tests, 10 domain operator tests, 13 static performance fixtures and eight Chromium scenarios. The separate signed upgrade drill preserved operator configuration and restored the exact source. Earlier Lighthouse zero-blocking-time checks remain open.
- Run `pnpm test:domains` for simulated DNS and provider API checks. These cover paginated discovery, redaction, credential rejection, partial results, DNS and route conflicts, stale mapping and approval failures, competing operations in one checkout, exact binding removal, post-change verification and deployment ordering. No external DNS lookup or provider operation is needed by these tests.
- Browser tests cover denied access to unmapped and unauthorized domain checks, a simulated certificate expiry and route conflict, and disabled deployment monitoring. Unit tests cover duplicate and mixed review mappings, isolated concurrent reads, form rejection, sitemap and robots behavior and temporary addresses. Public DNS propagation, certificate issuance and cross-machine races remain unverified. No live Cloudflare action was performed.

## Dialog focus regression

GitHub run 51608316411 failed during Home navigation from Blog to Pages after closing a dialog. After guarding deferred focus restoration, the full local suite below passed again, including returning to the Task guide trigger on Escape and navigating the content tabs with ArrowRight and Home.

## Export isolation and form controls

- Local checks passed for formatting, TypeScript, 161 unit tests, 14 update and recovery tests, production build, Worker dry run and 13 static performance fixtures. Signed installation preserved the owner configuration and restored exact source on rollback. The production dependency audit reported no known vulnerabilities.
- All eight Chromium scenarios passed, including the setup race. The CMS scenario opens a downloaded ZIP through a separate mocked static origin, verifies shared styling and page-specific JavaScript, and checks that Flow and the original release remain unchanged.
- Compiler coverage includes simultaneous independent builds, protected page exclusion, invalid settings, syntax errors, relative assets and accessibility and size warnings. Browser coverage includes access denial, editing help and autofill, undo, keyboard use and an axe scan of generated form markup. Manual screen-reader checks and live Cloudflare tests remain open. The earlier Lighthouse zero-blocking-time failures remain open.

## MCP validation, retries and activity

- The final local run passed strict TypeScript, 157 unit tests, 14 update and recovery tests, the production build, Worker dry run, 13 static performance fixtures and seven Chromium scenarios. Signed installation preserved the owner configuration and exact source rollback passed. The production dependency audit reported no known vulnerabilities.
- The SDK checked strict argument declarations for all 76 tools. Integration coverage includes rejection of unknown arguments, invalid limits and foreign sites, repeated and simultaneous writes, changed input, revoked grants, missing archive confirmation, replay after restore and matching component IDs. The dashboard exercises the receipt filter. The API tests verify one saved action per keyed revision and cursor order.
- SQLite tests cover 121 calls in one network window, the retry delay and independent windows. UTF-8 paging tests cover shortened results and the single-row limit. Recovery rehearsals apply fourteen pending migrations from 0023 through 0037 and preserve the checkpoint. Migration 0037 requires an operator upgrade. No live MCP client or provider trial was run. The earlier Lighthouse zero-blocking-time failures remain open.

## Image delivery, routing and customization

- Final local run passed TypeScript, 155 unit tests, 14 update and recovery tests, production build, Worker dry run, 13 static fixtures and 7 Chromium scenarios. The signed installation rehearsal preserved owner configuration and verified exact source rollback. The production dependency audit reported no known vulnerabilities. Cloudflare deployment and remote verification remain with the owner.
- The collection scenario covers saving a WebP through the browser encoder, uploading WebP and AVIF fixtures, guest denial, truncated inputs, simultaneous duplicate writes, site isolation, browser decoding, correct response types, relative ZIP sources and preloads. The renderer tests cover selected priority, closed disclosures, responsive sizes, crop fallback, generated CSS and post cover precedence.
- Routing tests exercise www normalization in both directions, path and query preservation, unrelated aliases, different sites, unmapped hosts, HTTP methods and redirect combination. No provider configuration was changed.
- The designer checks cover applying validated metadata and styles and rejecting invalid entries. Unit cases cover markup filtering, repeated keys, unsupported properties, malformed values and six example paths. Keyboard tests cover native menu order, accordion behavior and modal focus return.
- Lighthouse collected three local runs per starter. All 13 medians were 100 for performance, accessibility and SEO, with zero layout shift and first and largest contentful paints below 602 ms. The strict total blocking time check failed on Journal (2 ms) and Services (13.5 ms). The other eleven medians were zero. Both failing fixtures contained no scripts. The long tasks had no attribution. Keep the zero target and remeasure on deployment.

## Reproducible tests

- pnpm test runs 129 unit tests and ten update-manager and recovery tests, including a populated in-memory SQLite migration interrupted between schema changes and recording the migration. This exercises rollback and retry under SQLite transactions. It does not simulate the hosted D1 migration service.
- pnpm e2e starts local Cloudflare bindings. Playwright generates throwaway signing keys for the OAuth resource server and a separate Ed25519 pair for release notices. Neither private key is committed or supplied to a deployed app. The public site test checks sandbox CSP and loads the same HTML into a separate local document for axe.
- pnpm performance uses the shared compiler to generate 13 test HTML files, verifies transfer budgets and the absence of scripts, then runs Lighthouse CI locally with three mobile loads per file. No report upload. Use an idle machine. Results are under .lighthouseci and output/performance.

Local browser coverage includes controlled imports, cloned libraries, stale design and collection conflicts, article markup, redirect behavior, ZIP extraction, staging, scheduling and cancellation. Use the test-only local Wrangler trigger for schedules. Contact form tests run with JavaScript disabled on the public website and check consent, spam, email validation, stale release rejection, role isolation, CSV escaping, manual deletion, rollback and throttling.

The SDK and signed local requests exercise MCP draft summaries, posts, metadata, site SEO, internal links and revision history. Style tests check the separate grant and scope, preview, stale version, validated patches, mobile overrides, revocation and live output isolation.

The main browser run enables the optional analytics binding on an isolated local Worker. The setup race uses the default template with no analytics storage. Both use test data and fresh migrations. Coverage includes keyframes, linked components, concurrent library edits, anonymous counters, page comparisons, CSV exports, consent signals, workspace access and separate MCP grants for library and page edits.

Run `pnpm verify:upgrade` from a Git clone after staging or committing all source files. It copies tracked project paths into two disposable local repositories, signs a version change with an ephemeral key, runs the normal candidate validation, checks the preserved configuration and restores the previous tree. Never use production keys for this test. Scheduled notice tests use simulated GitHub responses and temporary keys. They verify the UTC schedule, opt-in, setup prerequisite, metadata-only requests and retention after an invalid signature. The hosted scheduled installer template is separate from the Verify workflow.

The local integration suite publishes an English and Arabic pair and checks RTL markup, fallback links, localized sitemaps, ZIP navigation, stale edits and duplicate language rejection. The infrastructure checks exercise simultaneous owner requests, guest denial, R2 metadata reads, backup totals and a scheduled publication conflict.

The local integration suite uses disposable sites for concurrent media updates, restore and crop tests, form presets, retention, cross-site denials, bulk staging and publication, MCP size reports, scoped REST keys, browser session management and password changes. SDK tests run against the local admin origin. Retention unit tests exercise a bounded expiry query against in-memory SQLite.

Report fixtures exercise OAuth refresh, site isolation, missing data, GraphQL failure and tag validation without external accounts. The browser suite covers disabled providers, viewer denials, collection transfer, media and workspace ZIP contents, concurrent workspace downloads, draft attachments, inert HTML, rejected XML and WordPress post metadata. Verify real provider responses and public verification tags separately on a configured deployment.

Account tests use in-memory SQLite, synthetic mail, local signing keys and simulated identity and challenge endpoints. The maintainer distribution test uses a local repository and a simulated GitHub CLI. Test the chosen mail service, identity client, Turnstile widget and protected release process in their own environments before enabling them. No external credentials are used in these fixtures.

After pnpm performance finishes collecting reports, run `node scripts/performance-summary.mjs` to print the per-metric medians for all generated starters. The summary requires a complete collection for every fixture and leaves the Lighthouse assertions unchanged.

The isolated owner fixture registers a public OAuth client with a fixed intercepted loopback callback. It exercises consent, token exchange, site isolation, concurrent refresh, replay, revocation, approval races, collaborator races and PNG recompression. The main fixture compares the SDK tool list with the master inventory and exercises the landscape canvas. These checks do not establish compatibility with specific hosted MCP clients.

The design unit suite checks typed variable resolution, overrides, portable data and dark colors. The isolated setup suite exercises migration 0030 with concurrent library publication, denied reads, revision ordering and inspection from a second site. The destination design remains unchanged after reading a snapshot.

The isolated browser suite checks competing ownership offers and acceptance, cancellation, decline, permissions and retained history. The main browser suite intercepts a WordPress image request locally and checks that no request occurs before confirmation.

Extension coverage includes independent component trees, pinned choice validation, CSV handling, dashboard display, 76 MCP tools, denied or stale reviews and blocked private staging with unchanged history. Delivery tests use SQLite, ephemeral secrets and a simulated HTTP receiver for concurrent attempts, retries, cancellation and signature verification.

Route tests check incorrect origins, malformed challenges and request methods. Browser fixtures return matching and mismatched headers for a simulated domain. They do not validate public DNS or a real certificate.

Recovery tests use disposable SQLite fixtures, a WAL database and real object files. They check concurrent restore, missing and linked files, damaged content, pointer mismatch and an interrupted pre-update guard. The isolated Worker tests cover competing schedule saves and ticks, invalid selections, manual and pre-update preservation, rotation and denial. Chromium checks concurrent original release downloads and every archived file hash.

Pattern tests render all 17 block trees including independent duplicates and escaping. Chromium covers insertion, undo, linked style usage, hover, radio selection, disclosure groups, modal focus return, slide navigation and mobile menus.

The isolated Worker suite exercises editor authorization, preview, cross-site denial, revocation, duplicate requests and competing draft revisions. The SDK unit suite checks preview and commit payloads.

Collection tests cover invalid dates, time zones, colors, slugs, JSON, video protocols and multi-select option constraints. Chromium checks JSON export order, download disposition and denied cross-site access. MCP coverage races record edits and repeated batch imports.

The isolated collection suite runs with FLOW_CMS_TEST=1. It exercises anonymous and viewer denials, target site isolation, linked records, damaged and restored backups, a conditional numeric field, bulk edit preview and stale selections, concurrent saves, archive pagination and static ZIP links. The main browser and setup suites cover MCP filtering, bulk update races, release comparisons, permission denials and file verification.

The CMS browser scenario exercises formatted text, image selection, attachment ownership, concurrent edits, missing backup dependencies and private file exclusion from the public Worker and ZIP. Page protection checks include stale writes, viewer denial, signed-in previews, anonymous denial, password rotation, copied and restored drafts, old release activation, owner transfer and live form submission. The same local installation checks custom 404 status, sitemap indexes, favicon paths, event details and new pages copied from a saved layout. Unit coverage includes rich text and gallery validation, HTML escaping, breadcrumb ancestry, FAQ extraction and structured event output.

## Multilingual publishing and hosted video

Run the isolated collections test after the build with `FLOW_CMS_TEST=1 pnpm exec playwright test`. Chromium generates a small VP9 MP4 in memory. The scenario checks denied and concurrent uploads, backup integrity, record editing, seek ranges, complete bytes after a partial read, decoded dimensions, clip weights, draft preview access and ZIP contents. It also checks a Unicode redirect, canonical and robots tags, omission from the sitemap, stale record rejection, atomic draft creation under concurrent requests, path history and the review dialog. The local run passed. No fixture media or credentials are checked in.

## Dashboard, media and release preparation

Run `pnpm check`, `pnpm test`, `pnpm build`, `pnpm dry`, `pnpm exec vitest run tests/performance`, `pnpm e2e` and `pnpm verify:upgrade` with Node 24. The main scenario checks the dashboard with Axe, workspace traffic totals and CSV permissions, operational notification counts, and opening the affected site. The collections scenario checks search isolation, keyboard navigation, a second MCP client, hosted video editing, shared file capacity and simultaneous writes. The fixture adds an MP4 free-space box to exercise larger uploads without checking in video data.

Installer tests reject wrong approval digests, changed patches, expired manifests, mismatched public pins, duplicated outputs and operator-only upgrades. The local upgrade rehearsal uses ephemeral keys and verifies the prepared files before applying them. Production signing and hosted release publication are outside this test.

## Structured elements

The unit suite validates PCM headers, alignment and lengths, rejects mismatched clip formats and uneven table rows, and checks list escaping. The collections browser scenario generates a one-second WAV in memory, checks viewer denial and simultaneous uploads, reads the duration in Chromium and verifies the exported bytes. It exercises table editing, column headers, list markup and audio selection in the designer. The local suite passed with all six browser scenarios.

## Designer, form and consent regression coverage

The browser suite exercises canvas zoom and width, right-click commands, a denied delete while locked, keyboard visibility changes, grouping, copy, cut, paste and undo. Published HTML tests use arrow keys on independent comparison controls and Enter and Escape on popovers. JavaScript-disabled form tests reject an unlisted value and verify the accepted choice labels and values in the inbox. Unit tests cover duplicate and conditional answers and restricted embed markup.

The isolated CMS run publishes a two-image comparison inside a figure and checks a mobile crop in the browser and relative source URLs in the ZIP. It checks permission changes, invalid and foreign-origin submissions, scoped HttpOnly cookie deletion, and page and accepted-form counts before, during and after permission. The consent API uses browser-local state. The existing page version race and role checks protect edits to these blocks.

## Release review and accessibility

The local CMS scenario verifies manager-only workspace policy changes, invalid budgets, conflicting creates, stale reviews, strict publication denial and activation refusal with an unchanged live ETag. The site browser run verifies viewer access to the assigned draft SEO report and denial on a different site. It checks field-specific public errors without submitted answers, responsive dimension variables, conflicting design writes and assignment of shared header and footer components. The keyboard scenario tabs to Skip to content and checks focus on the main heading. The static checks cover all 13 generated starter pages. See PERFORMANCE_BUDGETS.md for the separate Lighthouse results.

## Protected forms, infrastructure, updates and SEO

Node 24 local verification passed strict TypeScript, 137 unit tests, 11 update and recovery cases, the production build, Worker dry run, 13 static starter checks and seven local Worker browser scenarios. The independent signed upgrade rehearsal preserved owner configuration and restored the original source. The production dependency audit reported no known vulnerabilities.

- The form route test uses simulated Siteverify and database responses. It checks wrong-origin rejection, unavailable provider, domain separation, missing keys, action and host matching, duplicate responses and answer-only storage. Local D1 integration tests race two saves and reject publishing without configuration. The first combined scenario reached the write throttle. The extra saves now run in the separate CMS test database.
- The owner report test checks permissions and schema coverage through migration 0036. Simulated GraphQL responses cover the free request threshold, paid plans, CPU failures, missing samples, denied access, malformed results and provider errors. Validate plan limits and real provider dimensions against the deployment account.
- The MCP transport test uses an in-memory database with all migrations, temporary signing material and a fixed clock. It checks the last valid millisecond and exact expiry for external access, managed access and pending approval lifetime.
- Update tests exercise paginated release discovery, explicit tag mismatch and independent signed installation. Redirect tests cover permanent and temporary alias redirects with query preservation, chain and loop diagnostics. SEO tests exclude canonical, hidden, short, translated and global layout content.
- No Cloudflare account or release publication was used. Test the live widget on a dedicated public domain and compare Worker totals with the provider dashboard after deployment.

The separate Lighthouse CI run failed the strict zero median TBT assertion on seven starters. See PERFORMANCE_BUDGETS.md for the measurements. All 13 deterministic HTML files matched the previous fixture hashes.

## Setup, task navigation and recovery rehearsal

On Node 24, formatting and strict TypeScript checks passed alongside 141 unit tests, 14 installation and recovery tests, 13 static starter checks and seven browser scenarios. The production build, Wrangler dry run, independent signed upgrade and source rollback rehearsal passed. The production dependency audit reported no known vulnerabilities.

- Mobile setup changes language, time zone and starter, reviews optional steps and opens both domain and MCP tools. The initial exact-label test missed a select with nested options. The passing run uses the accessible combobox name. Browser coverage includes keyboard tabs, navigation focus, task guide filtering, account, activity, collaborators, backups, capacity and SEO.
- The local Worker rejected unauthorized capacity and domain plan requests, returned consistent results to concurrent reads and kept domain mappings unchanged. Simulated Cache API tests exercise identical paths across tenants, aliases, reassignments, publication transitions and cache failures. No live DNS or provider operations ran.
- Two offline rehearsals from migration 0023 processed 13 remaining migrations through 0036, exercised interruption and retry, and verified the unchanged checkpoint. Tests reject inconsistent history and unknown schemas. A separate signed installation test compares the complete configuration including fixture domain routes, D1, R2 and analytics bindings before and after installation and rollback.
- The 13 generated starter files matched the previous hashes. Lighthouse was not repeated. The existing zero blocking time failures remain open in PERFORMANCE_BUDGETS.md.

## Designer panels, revision comparison and release review

The Node 24 verification run passed strict TypeScript, 145 unit tests, 14 installer and recovery cases, 13 static starter checks, build, Worker dry run and seven browser scenarios. The signed upgrade rehearsal preserved owner configuration and restored the original source tree. The production dependency audit returned no known vulnerabilities.

- The browser suite exercises unsaved release denial, a simulated stale report, saved draft review, browser fullscreen entry and exit, revision comparison, loading and saving a prior draft. Existing Worker tests cover rejected permissions and conflicting page versions.
- The local CMS scenario selects fields explicitly, inserts and undoes a collection list, drags a table above a heading, undoes the move and switches drafts. Initial Chromium drags stalled inside the sandbox. Capturing pointer input on press and preventing native selection resolved the stall. Touch reordering remains in the navigator.
- A JSON round trip exercises the design library, responsive styling, motion, accessibility, search metadata and selective CMS rendering. A regression test caught missing accessible labels on non-navigation containers. Tests also check rejection of unknown schema versions and atomic rejection of invalid edits.
- The 13 starter files match the previous hashes. This pass checked static output, including one main landmark, one primary heading, canonical URLs and no administration scripts. Lighthouse was not repeated. The prior zero blocking time failures remain open.

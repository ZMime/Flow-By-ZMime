# Changes
## Unreleased

- Added owner controls for invitations and MCP connections, a dashboard announcement, read receipts, login details, saved domain plans and histories for scheduled jobs and update checks.
- The offline installation export optionally includes saved static code. New local utilities subset WOFF2 fonts and prepare compressed static files.
- Added operator previews for a single verification TXT record and single-page cache purge. Both writes require dedicated credentials and explicit confirmation.
- Migration rehearsal checks table structure and reports write counts and growth. Review [the migration policy](DATA_MIGRATION_POLICY.md) before upgrading.

- Published HTML, feeds, sitemaps and robots files support conditional GET and HEAD by site, file and release. Review sites keep private, no-store responses.
- MCP clients can retry page duplication, collection creation, renaming, individual record edits and bulk edits with request UUIDs. Retries return the original acknowledgement without creating another revision.

- Apply outstanding migrations through 0040 before updating the Worker. The relational catalog includes collection record history. Restoring a prior version creates a new draft revision.
- Added site-level administrative, design, content, SEO and review roles. Owners can delegate workspace administration and installation monitoring separately.
- Added light and dark color palettes under Themes, revision-specific client feedback and counts in Site usage.
- Corrected bulk edit accounting when D1 also writes history rows. Added local production-origin tests and a production dependency scan command.

- Added website ZIP export and private content import, plus dashboard tabs for components, language settings and templates.
- Added a per-site hosting proposal, DNS TXT checks and optional Workers Builds monitoring.
- Improved publication recovery, retained update service failure notices and added resumable signed migration fills.

- Added an upstream deployment template check and a local upgrade drill covering MFA, OAuth and analytics continuity.

- Added MCP connection settings, credential-free OAuth discovery checks and a local Codex CLI compatibility test.
- Added signed, additive D1 migration planning and guarded application with separate authorization. Existing installations need no migration for this change.

- Added a separate signed Worker rollout controller, deployment health checks and guarded code rollback. The inactive owner workflow is opt-in. Anonymous installation state now reports the application version.
- Added verified offline installation exports containing tracked application files, owner configuration, database and object copies. No migration is required.

- Password sign-in now limits unsuccessful and in-progress attempts per normalized email across networks. A successful recovery clears the email limit.

- Added optional installation-owner deployment history and domain diagnostics. Operators can validate mappings, check DNS delegation and explicitly attach or detach a production Worker domain. See [operator commands](DEPLOYMENT.md#domain-operator-commands) before use.
- Added read-only preview and staging hosts for separate public review websites. No new migration is required.

- Publishers can add validated head and body markup, CSS and deferred JavaScript to independently hosted ZIP exports. Settings can be saved and restored locally.
- Form fields now support help text, autofill purposes and accessible descriptions of conditional questions.

- Apply additive migration 0037 before starting this Worker. MCP tool calls now reject unknown arguments. List tools expose continuation offsets, and draft editing tools support optional retry UUIDs. Clients should use the published argument names and respect Retry-After. Activity can filter MCP calls and committed draft revisions and browse older entries.

- Added validated CSS paste, highlighted static HTML and structured author, application name, theme color and color scheme metadata for individual pages.

- Save WebP and AVIF alternatives in Media, select them in the designer and publish with PNG fallback. Image priority, matching preloads and fewer unused base styles apply on the next publish.
- Mapped public HTTP reads redirect to HTTPS. Set FLOW_ALIAS_REDIRECTS=www for redirects between a primary host and its mapped www counterpart. Existing true mode still covers every alias.
- Improved the labels and touch targets of generated disclosure patterns. No migrations or new bindings are required.

- Added draft switching, visual collection insertion and sibling dragging to the designer. Compare revisions before loading them and open release review without leaving the editor.
- Named sections, articles and groups now carry their accessible labels in generated HTML. Existing releases remain unchanged until the website owner publishes again.

- Added setup shortcuts, a searchable task guide, keyboard navigation and a manager report for storage and backup limits.
- Added read-only domain planning, duplicate mapping rejection and cache failure fallback. Review FLOW_DOMAINS for duplicate keys before upgrading.
- Added an offline schema rehearsal to the recovery utility. This version needs no new migration or deployment binding.

- Added optional public form Turnstile protection, Worker analytics estimates and owner warnings for backup and integration key health. See DEPLOYMENT.md for the optional settings.
- Added duplicate copy, redirect chain and loop diagnostics. Alias and path redirects now share one hop.
- Expanded signed release discovery and added exact approved tag lookup. No release keys or deployment bindings changed.

- Added site-wide header and footer assignments for authored pages and posts. Existing drafts keep their own component trees.
- Added a draft SEO audit, internal link suggestions and workspace page budgets with optional enforcement. Apply additive D1 migration 0036. No new bindings are needed.
- Added scoped CSS dimension variables, keyboard skip links, field-specific errors, immutable caching for public hashed assets and per-page diagnostics in release review and MCP.

- Added sibling selection, grouping, cut and paste, canvas sizing, zoom, layer locks and a searchable command palette.
- Added comparison sliders, native popovers, static HTML fragments, captioned figures, SVG icons and responsive mobile crops.
- Added select and radio form fields and optional site-wide visitor permission for Flow analytics. No binding or migration changes.

- Added PCM WAV players, transcripts, bulleted and numbered lists, and editable tables with captions and column headers. Media shows remaining file space.

- Search across websites and open pages, posts, collections and media from the dashboard. Review operational notifications and download workspace traffic summaries.
- Add hosted video elements with transcripts. The clip limit is now 1 MB with a shared site file budget of 2.1 MB.
- Prepare a release without a signing key, approve its digest and sign it in a separate offline environment. No new database migration or binding is required.

- Added multilingual paths, Latin transliteration, former path suggestions, same-site canonical selection and crawler directives.
- Generate independent drafts from collection records with a configurable address pattern and atomic version checks.
- Host short MP4 clips in collection lists with range responses, private previews, page weights and static exports. No new migration or binding is required.

- Migration 0035 adds versioned page passwords. Team preview links open current drafts. New drafts can start from built-in templates or saved workspace layouts.
- Collection fields now support rich text, PNG images, galleries and document downloads. Only rendered attachments enter public releases.
- Added independent search and social titles, social descriptions, breadcrumbs, structured data options, sitemap indexes and a configurable 404 response.

- Link records across collections, set scalar defaults, show conditional fields and preview bulk edits. The collection editor loads on demand. Backups retain linked record IDs.
- Compare stored releases, verify release objects and browse paginated archives. MCP adds bulk_update_collection_items and compare_releases.

- Collections gained local dates and times, colors, slugs, HTTPS video links, JSON text, native select and multi-select controls, and JSON export.

- Migration 0034 adds optional editor API keys, draft previews and retry-safe saves in the REST API and TypeScript SDK.

- Added 17 editable section patterns, responsive dimensions, interaction states, container stacking and reversible shared style cleanup.

- Migration 0033 adds daily backup schedules and retention. Added pre-update checkpoints, verified page selection, original release archives and offline recovery drills.

- Domain Manager can check HTTPS routing from the browser. Infrastructure shows mapped host counts, queue failures and recent schema checks. The dashboard loads after sign-in.

- Expanded the declarative extension SDK with editable components, choice fields, dashboard cards, release checks and MCP reviews. Migration 0032 adds signed release event deliveries.

- Migration 0031 adds owner offers and recipient acceptance for individual websites. WordPress import now supports opt-in browser downloads from compatible media hosts.

- Migration 0030 adds workspace library snapshots. Shared styles now support named design variables and dark color variants.

- Migrations 0028 and 0029 add optional managed MCP authorization and manager-reviewed website creation and cloning. Added lossless PNG optimization, existing-account invitations, role changes, invitation revocation, landscape layouts, custom breakpoints and fluid type.

- Added local WordPress and HTML media matching, featured images, description import and optional old-path redirects.
- Added email verification, emailed password resets, Turnstile and mapped OpenID Connect login. All are opt-in.
- Added scoped MCP backup export and workspace discovery, plus maintainer commands for verifying and distributing signed releases. Apply migrations through 0027.

- Added optional site-scoped external reports, public Search Console verification tags and Chrome UX Report field metrics.
- Added CSV record transfer, JSON draft downloads, workspace and media archives, and text import from HTML and WordPress XML.

Initial Cloudflare template, installation and multi-website account management. See PROGRESS.md for verification.

Added structured editing, page versions, posts, media, collections, immutable publication, rollback, a standalone landing page, optional OAuth-protected MCP tools and manual content snapshots. This is a test build.

Added website import and cloning, a versioned design library, collection bindings, inline editing, page duplication, article metadata, redirects, RSS, private staging, scheduled activation, revision comparison, static ZIP export and contact forms with a manager inbox. Apply additive migrations 0006 through 0009 when upgrading from the earlier preview. Review the new Cron Trigger before deploying.

The designer now loads Tiptap on demand. Eight additional MCP tools cover draft review and style editing. Existing text grants do not grant design access.

Added CSS motion timelines and disclosures, optional first-party analytics, an independently signed Git updater and seven new MCP tools. Migration 0010 is required for the new grant model. No deployment privileges are added to the Worker. Automatic source updates and analytics both require operator setup.

Added keyframe editing, linked components and history, page traffic comparisons, aggregate CSV export and owner-only signed update notices. Apply migration 0011 for the six new MCP library tools. Existing connections receive no new privileges. Online update checks are disabled by default.

Added language metadata to drafts and MCP authoring, per-language sitemaps, static language navigation and owner infrastructure checks. Existing drafts keep the site's default language. No new migration or permission is required.

Added media folders, image cropping, bulk upload, form presets and redirects, optional submission retention, workspace SEO and batch publishing, six MCP inspection tools, a read-only integration API, TypeScript SDK, individual session revocation and password changes. Preserve bindings and apply 0012 through 0014 for this preview. Integrations require explicit per-site grants. Automatic submission deletion remains off unless a manager enables it.

Migration 0015 adds optional site extensions for designer presets and SEO checks. Only versioned declarative JSON manifests are accepted. Users retain previously inserted content when extensions are removed.

Added batch collection imports, seven separately granted collection tools, post covers and archive navigation, domain routing diagnostics, release and hostname MCP tools, and optional authenticator-app sign-in. Apply 0016 and 0017. See the deployment guide for encryption key requirements and rollback restrictions.

Migrations 0016 through 0018 add collection imports, optional authenticator enrollment and a separate editorial MCP grant. Also added static blog archives, alias diagnostics, conditional form fields and connected media, draft and SEO workflows.

Added ten starter designs, portable layout files with undo, translation coverage, bulk media moves, private MCP previews and atomic text edits. Existing installations retain their current schema and bindings.

Migration 0019 adds workspace template history for owners and admins. Apply before opening shared revisions.

Migrations 0020 and 0021 add optional webhook and email delivery plus manager-reviewed MCP publication requests. Individual page and post releases require a full baseline release on the updated build.

Migrations 0023 and 0024 add site-specific WOFF2 fonts, PDF and UTF-8 document downloads, and an analytics-only key for reporting integrations. The new files count toward storage, backup and release limits. Existing keys retain their scopes.

Collection blocks now support localized fields and fallback values. Optional installation branding and owner-configured capacity warnings are available in the administration interface.

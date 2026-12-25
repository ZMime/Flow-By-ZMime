# Acceptance backlog

Each item must work through a supported entry point, reject invalid input and pass regression tests before closure. Checked entries indicate local test coverage only. See PROGRESS.md for partial coverage, remote gates and exceptions. Read each item with its surrounding requirements in PRODUCT_REQUIREMENTS.md, especially lists of prohibited credentials and destructive operations.


## 6. Official Cloudflare template compatibility

- [x] wrangler.jsonc
- [x] Official Wrangler configuration schema
- [x] Explicit compatibility date
- [x] Supported compatibility flags
- [x] Supported resource bindings
- [x] Standard build scripts
- [x] Standard deployment scripts. Locally checked build and migration-by-binding deploy commands. Live execution pending.
- [x] D1 migration directory
- [x] Workers Static Assets configuration
- [ ] Automatic resource provisioning where supported

Never hardcode the following in deployments. The upstream template check compares both configuration files against a reviewed neutral configuration. This check covers the template and deployment commands only.

- [x] ZMime account IDs.
- [x] Customer account IDs.
- [x] Production database UUIDs.
- [x] Production bucket identifiers.
- [x] API tokens.
- [x] Secrets.
- [x] Production domains.

## 7. Non-technical installation experience

- [x] User visits Flow website. Locally served landing page on desktop and mobile.
- [x] User clicks Deploy to Cloudflare. Both links exercised with intercepted navigation. Provider steps remain unverified.
- [ ] User signs in or creates a Cloudflare account.
- [ ] User connects a supported Git provider if required.
- [ ] Cloudflare provisions required infrastructure.
- [ ] Flow displays deployment progress.
- [ ] User opens the generated Flow URL.
- [x] User securely creates the first administrator.
- [x] User creates their first workspace.
- [x] User enters website name.
- [x] User selects website type.
- [x] User selects a starter template.
- [ ] User optionally connects a custom domain.
- [x] User opens the visual designer.
- [x] User publishes their website.

### Installation wizard

- [x] Welcome screen.
- [x] Infrastructure health check.
- [x] Database connection verification.
- [x] Storage connection verification.
- [x] Secure administrator setup.
- [x] Workspace creation.
- [x] Website creation.
- [x] Language selection.
- [x] Timezone selection.
- [x] Template selection.
- [ ] Optional custom domain. Optional guided setup available. Live connection pending.
- [ ] Optional MCP connection. Optional guided setup available. Live connection pending.
- [x] Final setup summary.

## 8. Hosting architecture

- [ ] Workers.
- [ ] D1 databases.
- [ ] R2 buckets.
- [ ] Domains.
- [ ] Website content.
- [ ] Website designs.
- [ ] Application configuration.
- [ ] Infrastructure billing.
- [ ] MCP authorizations.

### Default infrastructure

- [ ] One Cloudflare Worker.
- [ ] One D1 database.
- [ ] One R2 bucket.
- [ ] Workers Static Assets.
- [x] Cache API. Tested with local Cache API simulation and immutable release keys.

### Public website delivery

- [x] Validate its content and design. Local publication checks, permission and stale revision rejection.
- [x] Compile the structured document into semantic HTML.
- [x] Generate optimized CSS. Conditional base styles and bounded responsive declarations. Full unused-rule elimination remains open.
- [x] Generate minimal JavaScript only when required. Script-free starter pages and CSS interactions with optional integrations.
- [x] Generate SEO metadata.
- [x] Generate sitemap and robots configuration. Local public response, multilingual maps and review-host exclusions.
- [x] Create an immutable website release.
- [x] Store published files in R2.
- [x] Atomically activate the new release.
- [x] Invalidate relevant caches. Tested with local Cache API simulation and immutable release keys.

## 9. Multi-website and multi-workspace architecture

- [x] Create multiple workspaces.
- [x] Create multiple websites per workspace.
- [x] Switch websites.
- [x] Clone websites.
- [x] Archive websites.
- [x] Restore archived websites.
- [x] Export websites. Manager download with opt-in form responses.
- [x] Import websites.
- [x] Transfer website ownership.
- [x] Invite collaborators.
- [x] Assign website-specific permissions.
- [x] Monitor website-specific usage.

The local website suite checks scoped reads on a shared installation, including a second website with copied data and denied access from an invited viewer.

- [x] Pages.
- [x] Blog posts.
- [x] CMS collections.
- [x] Media library.
- [x] Design tokens.
- [x] Components.
- [x] Themes. Site-specific paired light and dark tokens and shared styles. A palette affects linked elements.
- [x] Forms.
- [x] Domains.
- [x] SEO configuration.
- [x] Analytics.
- [x] Languages.
- [x] Publishing history.
- [x] Backups.
- [x] MCP permissions.

### Hosting modes

- [x] Shared Worker. Multiple sites on one local installation.
- [x] Shared D1. Multiple sites on one local installation.
- [x] Shared R2. Multiple sites on one local installation.
- [ ] Strict logical tenant isolation.

The following five items cover the planning interfaces for future isolated hosting requested in §9. No resources are provisioned. Cutover remains an operator action.

- [x] Dedicated Worker per website.
- [x] Dedicated D1 database.
- [x] Dedicated R2 bucket.
- [x] Independent deployment lifecycle.
- [x] Centralized agency dashboard.

## 10. Domain management

Local coverage includes an operator CLI, installation-owner dashboard and simulated Cloudflare and resolver responses. No provider requests or DNS changes were made during testing. Applying FLOW_DOMAINS changes remains an owner deployment step.

- [x] Root domains. Configured hostname mappings tested locally. Provider provisioning is separate.
- [x] WWW domains. Configured hostname mappings tested locally. Provider provisioning is separate.
- [x] Subdomains. Configured hostname mappings tested locally. Provider provisioning is separate.
- [x] Multiple domains per website. Configured hostname mappings tested locally. Provider provisioning is separate.
- [x] Primary domains. Configured hostname mappings tested locally. Provider provisioning is separate.
- [x] Domain aliases. Configured hostname mappings tested locally. Provider provisioning is separate.
- [x] Permanent redirects.
- [x] HTTPS enforcement. Mapped public GET and HEAD upgrade to HTTPS. Other nonlocal HTTP requests are rejected.
- [x] SSL status monitoring. On-demand certificate pack inspection.
- [x] DNS verification.
- [x] Domain ownership verification. Time-limited DNS TXT control check using simulated resolvers. Legal ownership and live validation remain separate.
- [x] Domain connection diagnostics.
- [x] Domain removal. Disconnect the exact binding and generate a revised map for the operator.
- [ ] Domain reassignment. The operator can generate a new map and check the old assignment. Live configuration handoff remains manual.
- [x] Preview domains.
- [x] Staging domains.

### Centralized administration

- [x] flow.example.com Local Worker request and origin checks. Live provisioning pending.
- [x] flow.username.workers.dev Local Worker request and origin checks. Live provisioning pending.

### Automatic domain provisioning

- [x] Discover authorized zones.
- [x] Check zone ownership and status.
- [x] Inspect existing DNS records.
- [x] Attach Worker Custom Domains.
- [x] Verify domain configuration.
- [x] Check certificate status.
- [x] Disconnect authorized domains.
- [x] Detect DNS conflicts.

### Routing


## 11. Cloudflare permissions


### Initial deployment


### Domain management

- [x] Account identification.
- [x] Zone discovery.
- [x] Worker domain bindings.
- [x] DNS inspection.
- [x] DNS modification when explicitly enabled. Operator verification TXT creation only. Simulated API.
- [x] Cache invalidation when required. Operator purge of one public page URL. Simulated API.

### Application updates

- [x] Worker version uploads. Separate operator credentials. Simulated calls only.
- [x] Worker deployments. Separate operator credentials. Simulated calls only.
- [x] Deployment inspection.
- [x] D1 migrations where required. Separate opt-in operator token. Local simulated API only.
- [ ] Global API keys.
- [ ] Super Administrator access.
- [ ] Billing management.
- [ ] Account deletion.
- [ ] Domain registration permissions.
- [ ] Domain transfer permissions.
- [ ] Unrelated database access.
- [ ] Unrelated account access.
- [ ] API token creation privileges.

## 12. Database architecture

The local schema checks in tests/recovery/tenancy.test.mjs exercise ownership, uniqueness, typed membership roles and tenant foreign keys across two populated workspaces. Migration 0038 adds 21 relational tables including draft indexes, record revisions and webhook event subscriptions. Entries below refer to distinct tables. Migration 0040 adds ten tables for installation controls, account and site activity, managed grants and usage. Deployed hostname routing and application registrations remain operator configuration.

- [x] installations
- [x] users
- [x] sessions
- [x] accounts Last successful sign-in time and method.
- [x] workspaces
- [x] workspace_members
- [x] sites
- [x] site_members
- [x] domains Site-scoped hostname plans. Live routes remain operator-managed.
- [x] pages
- [x] page_versions
- [x] page_templates
- [x] navigation_menus
- [x] collections
- [x] collection_fields
- [x] collection_items
- [x] collection_item_versions
- [x] components
- [x] component_versions
- [x] component_instances
- [x] styles
- [x] design_tokens
- [x] assets
- [x] asset_folders
- [x] fonts
- [x] seo_metadata
- [x] redirects
- [x] forms
- [x] form_fields
- [x] form_submissions
- [x] locales
- [x] translations
- [x] publishing_jobs Scheduled publication transitions.
- [x] releases
- [x] release_files
- [x] scheduled_publications
- [x] mcp_connections
- [x] oauth_clients Managed client registration fingerprints.
- [x] oauth_authorizations Managed grants tied to site and connection.
- [x] audit_logs
- [x] notifications Per-user acknowledgements of site summaries.
- [x] plugins
- [x] plugin_settings
- [x] webhooks
- [x] backups
- [x] update_history Update checks, separate from installation history.
- [x] installation_settings Versioned owner announcement.
- [x] usage_counters Retained pages, collection items and record versions.
- [x] feature_flags Creation of invitations and MCP connections.

## 13. R2 storage architecture


## 14. Visual designer


### Designer interface

- [x] Top toolbar.
- [x] Left element panel.
- [x] Navigator tree.
- [x] Central design canvas.
- [x] Right style panel.
- [x] Element settings panel.
- [x] Pages panel. Active page and post switcher.
- [x] CMS collections panel. Field selection and record limits.
- [x] Assets panel.
- [x] Components panel.
- [x] Interactions panel.
- [x] Responsive breakpoint controls.
- [x] Preview mode.
- [x] Publish controls. Saved revision review and publisher confirmation.
- [x] Undo and redo.
- [x] Search and command palette.
- [x] Keyboard shortcuts.
- [x] Zoom controls.
- [x] Fullscreen mode. Supported browsers.
- [x] Canvas resizing.
- [x] Context menus.

### Canvas engine

- [x] Drag and drop. Pointer reorder among unlocked siblings in the canvas. Touch uses the navigator.
- [x] Nested elements.
- [x] Element selection.
- [x] Multi-selection. Siblings in Selection tools.
- [x] Reordering.
- [x] Duplicate elements.
- [x] Copy and paste.
- [x] Cut and paste.
- [x] Delete and restore.
- [x] Grouping.
- [x] Parent and child selection.
- [x] Breadcrumb navigation.
- [x] Element highlighting.
- [x] Responsive preview.
- [x] Inline text editing.
- [x] Element locking. Local editing session only.
- [x] Element visibility. Breakpoint CSS overrides.
- [x] Component insertion.
- [x] CMS data binding.

### HTML elements

- [x] Sections.
- [x] Containers.
- [x] Div blocks.
- [x] Headings.
- [x] Paragraphs.
- [x] Rich text.
- [x] Links.
- [x] Buttons. Native popover triggers.
- [x] Images.
- [x] Picture elements. Mobile art direction.
- [x] Videos. Hosted MP4 with an optional transcript.
- [x] Audio.
- [x] Lists.
- [x] Tables.
- [x] Forms.
- [x] Inputs.
- [x] Textareas.
- [x] Select fields.
- [x] Checkboxes.
- [x] Radio buttons.
- [x] Navigation.
- [x] Header.
- [x] Footer.
- [x] Main. One generated main landmark per starter.
- [x] Article.
- [x] Aside.
- [x] Figure.
- [x] Details and summary.
- [x] SVG. Built-in icons.
- [x] Custom embeds. Restricted static HTML fragments.
- [x] CMS collection lists.

### Advanced components

- [x] Navigation bars.
- [x] Dropdown menus.
- [x] Tabs. Keyboard radio panels.
- [x] Accordions.
- [x] Sliders. Five-position image comparisons.
- [x] Carousels.
- [x] Modal dialogs. Native HTML commands in supporting browsers.
- [x] Lightboxes.
- [x] Pricing tables.
- [x] Testimonials.
- [x] FAQ sections.
- [x] Hero sections.
- [x] Feature grids.
- [x] Call-to-action sections.
- [x] Contact sections.
- [x] Breadcrumbs. Editable links.
- [x] Pagination. Manual page links.
- [x] Search components.
- [x] Cookie consent components. Optional first-party analytics only.
- [x] Accessible mobile menus.

### Styling capabilities

- [x] Display.
- [x] Flexbox.
- [x] CSS Grid.
- [x] Block and inline layout.
- [x] Positioning.
- [x] Width and height.
- [x] Minimum and maximum dimensions.
- [x] Margin.
- [x] Padding.
- [x] Gap.
- [x] Alignment.
- [x] Overflow.
- [x] Typography.
- [x] Font families.
- [x] Font weights.
- [x] Font sizes.
- [x] Line height.
- [x] Letter spacing.
- [x] Text decoration.
- [x] Text alignment.
- [x] Colors.
- [x] Backgrounds.
- [x] Gradients. Two-color linear gradients.
- [x] Borders.
- [x] Border radius.
- [x] Shadows.
- [x] Opacity.
- [x] Filters. Blur.
- [x] Transforms. Rotation and scaling.
- [x] Transitions.
- [x] Z-index.
- [x] Aspect ratio.
- [x] Object fit.
- [x] CSS variables. Scoped dimensions only.
- [x] Custom CSS properties. Validated --flow- dimensions.
- [x] Supported container queries. Stack flex or grid at an inline threshold.
- [x] px
- [x] rem
- [x] em
- [x] %
- [x] vw
- [x] vh
- [x] dvh
- [x] ch
- [x] fr
- [x] auto
- [x] min-content
- [x] max-content
- [x] fit-content
- [x] clamp()
- [x] calc()

### CSS class system

- [x] Global classes.
- [x] Combo classes.
- [x] Class inheritance.
- [x] Reusable styles.
- [x] Class renaming.
- [x] Class duplication.
- [x] Unused class detection.
- [x] Safe class cleanup. Reversible hiding of unused definitions.
- [x] Pseudo-class styling.
- [x] Hover.
- [x] Focus.
- [x] Focus-visible.
- [x] Active.
- [x] Disabled.
- [x] Visited where appropriate.
- [x] First-child and last-child.
- [x] Before and after pseudo-elements. Decorative rules.

### Responsive design

- [x] Desktop.
- [x] Tablet.
- [x] Mobile landscape.
- [x] Mobile portrait.
- [x] Custom breakpoints.
- [x] Breakpoint inheritance.
- [x] Breakpoint-specific styles.
- [x] Responsive visibility.
- [x] Fluid typography.
- [x] Responsive spacing.
- [x] Responsive images.
- [x] Device preview.

### Design system

- [x] Color tokens.
- [x] Typography tokens.
- [x] Spacing tokens.
- [x] Radius tokens.
- [x] Shadow tokens.
- [x] Custom variables. Typed style properties.
- [x] Light and dark themes. System preference selects color variants.
- [x] Global style management.
- [x] Shared workspace design libraries. Versioned snapshots within one workspace.

### Components

- [x] Reusable components.
- [x] Component properties.
- [x] Component slots.
- [x] Component variants.
- [x] Nested components.
- [x] Component overrides.
- [x] Detaching instances.
- [x] Component version history.
- [x] Global headers and footers. Authored pages and posts.
- [x] Cross-website component libraries.

### Interactions and animations

- [x] Hover animations.
- [x] Click interactions.
- [x] Scroll-triggered animations.
- [x] Page-load animations.
- [x] Visibility-triggered animations.
- [x] CSS transitions.
- [x] CSS keyframes.
- [x] Transform animations.
- [x] Animation timelines.
- [x] Reduced-motion preferences.

### Custom code

These checks cover authorized static ZIP customization only. Direct execution of custom scripts on Flow-hosted releases remains outside this workflow.

- [x] Custom HTML.
- [x] Custom CSS.
- [x] Custom JavaScript.
- [x] Head code. Meta and link tags only.
- [x] Body code.
- [x] Page-specific code.
- [x] Site-wide code. All eligible public pages.

## 15. Shared document engine

Local schema 1 coverage includes draft validation and history, editor mutations, layout import, SDK and MCP requests, and render tests with design, metadata and collection records. Future schema upgrades need explicit compatibility tests.

- [x] Element IDs.
- [x] Element types.
- [x] Parent-child relationships.
- [x] Attributes.
- [x] Text content.
- [x] Styles.
- [x] Responsive overrides.
- [x] CSS classes.
- [x] Component references.
- [x] CMS bindings.
- [x] Interactions.
- [x] Accessibility properties.
- [x] SEO properties.
- [x] Visual designer.
- [x] REST API.
- [x] MCP server.
- [x] Publishing engine.
- [x] Import/export tools.
- [x] Version history.
- [x] Template system.

## 16. Content management


### Pages

- [x] Static pages.
- [x] Landing pages.
- [x] Nested pages.
- [x] Drafts.
- [x] Scheduled publishing.
- [x] Published pages.
- [x] Archived pages.
- [x] Page duplication.
- [x] Page templates.
- [x] Page revisions.
- [x] Preview links for signed-in site members.
- [x] Password-protected pages for text and layout content.

### Blog

- [x] Posts.
- [x] Authors.
- [x] Categories.
- [x] Tags.
- [x] Featured images.
- [x] Excerpts.
- [x] Rich-text content.
- [x] Related posts.
- [x] Scheduled publishing.
- [x] RSS feeds.
- [x] Author archives.
- [x] Category archives.
- [x] Tag archives.
- [x] Reading time.
- [x] Table of contents.
- [x] Pagination.

### Dynamic CMS collections

- [x] Plain text.
- [x] Rich text.
- [x] Number.
- [x] Boolean.
- [x] Date and time.
- [x] Email.
- [x] URL.
- [x] Color.
- [x] Image.
- [x] Multiple images.
- [x] File.
- [x] Video. HTTPS links and hosted MP4 collection fields up to 1 MB.
- [x] Select.
- [x] Multi-select.
- [x] Reference.
- [x] Multi-reference.
- [x] Scalar defaults and conditional fields.
- [x] Record search, exact filtering, sorting and pagination.
- [x] Bulk field edits with version checks.
- [x] JSON.
- [x] Slug.

## 17. SEO engine


### Technical SEO

- [x] Editable title tags.
- [x] Meta descriptions.
- [x] Canonical URLs.
- [x] Robots meta directives.
- [x] XML sitemaps.
- [x] Sitemap indexes.
- [x] robots.txt.
- [x] Open Graph metadata.
- [x] Social sharing metadata.
- [x] Favicons.
- [x] Semantic HTML.
- [x] Heading hierarchy.
- [x] Image alt text.
- [x] Internal links.
- [x] Breadcrumbs.
- [x] Crawlable pagination.
- [x] HTTP status codes.
- [x] Custom 404 pages.
- [x] Permanent redirects.
- [x] Temporary redirects.
- [x] HTTPS enforcement.
- [x] WWW normalization. Optional www mode on same-site mapped hosts.
- [x] Duplicate content prevention. Matching substantial text flagged in draft audits. Canonical alternatives excluded from the sitemap.
- [x] Hreflang.
- [x] RSS feeds.
- [x] Index and noindex controls.
- [x] Search Console verification.
- [x] Broken link detection.
- [x] Redirect chain detection. Reject loops and intermediate sources and combine alias and path changes.
- [x] Orphan page detection.

### Structured data

Optional type declarations include the visible name, canonical URL and description. Search feature eligibility is unverified.

- [x] Organization.
- [x] WebSite.
- [x] WebPage.
- [x] Article.
- [x] BlogPosting.
- [x] BreadcrumbList.
- [x] LocalBusiness.
- [x] Person.
- [x] Product.
- [x] Service.
- [x] Event.
- [x] FAQPage where appropriate.

### SEO-friendly URLs

Example paths cover authored slugs, canonical metadata and internal links.

- [x] /about
- [x] /services/web-design
- [x] /blog/article-name
- [x] /category/category-name
- [x] /author/author-name
- [x] /products/product-name
- [x] Human-readable slugs.
- [x] Unicode slugs.
- [x] Optional transliteration for common Latin characters.
- [x] Lowercase normalization where appropriate.
- [x] Hyphen separation.
- [x] Duplicate slug prevention.
- [x] Reserved route protection.
- [x] Nested URL paths.
- [x] Slug history.
- [x] Automatic redirect suggestions.
- [x] Custom collection URL patterns for generated draft copies.

### SEO audit

- [x] Missing metadata.
- [x] Duplicate metadata.
- [x] Invalid canonical URLs.
- [x] Broken links.
- [x] Missing image alt text.
- [x] Heading structure.
- [x] Indexability.
- [x] Sitemap errors. Empty sitemap and exclusions in draft review.
- [x] Redirect issues.
- [x] Structured data errors. Required fields for Events and FAQ entries.
- [x] Internal linking opportunities.

## 18. Performance engine


### Target performance budgets

- [x] Lighthouse performance score: 95–100. Local starter fixtures.
- [ ] Total Blocking Time: 0 ms.
- [x] Largest Contentful Paint: 1.5 seconds or less. Local starter fixtures.
- [x] First Contentful Paint: 1 second or less. Local starter fixtures.
- [x] Cumulative Layout Shift: 0. Local starter fixtures.
- [ ] Interaction to Next Paint: 100 ms or less.
- [ ] Time to First Byte: 200 ms or less where network conditions permit.
- [x] Initial JavaScript: 0–10 KB where feasible. Local starter fixtures.
- [x] Initial page transfer: 200 KB or less for suitable templates. Local starter fixtures.

### Optimization requirements

- [x] Static-first rendering.
- [x] Critical CSS.
- [ ] Unused CSS elimination. Base tag styles are conditional. Complete selector coverage remains open.
- [x] CSS deduplication. Plain rules within each breakpoint.
- [x] CSS minification.
- [x] JavaScript minification. Custom static export scripts.
- [x] Deferred non-critical JavaScript. Custom static export scripts.
- [x] No unnecessary render-blocking scripts.
- [x] Responsive images.
- [x] srcset and sizes.
- [x] WebP and AVIF support. Still alternatives with PNG fallback.
- [x] Lazy loading below the fold.
- [ ] Correct LCP image prioritization. Author selection and static heuristics implemented. Verify actual LCP on devices.
- [x] Image width and height attributes.
- [x] Font subsetting where supported. Local WOFF2 tool with a text or public ZIP sample.
- [x] Font-display optimization.
- [x] Local font hosting.
- [x] Selective preloading. Main image, including responsive sources. Separate phone crops skip preload.
- [x] Content-hashed assets.
- [x] Immutable asset caching.
- [x] Brotli and gzip where supported. Optional precompressed static sidecars for compatible hosts.
- [x] Reduced third-party script usage.
- [ ] Minimal DOM complexity.
- [x] Edge caching.

### Performance Guard

- [x] JavaScript size.
- [x] CSS size.
- [x] Image sizes.
- [x] Font sizes.
- [x] DOM complexity.
- [x] Render-blocking resources.
- [x] Third-party scripts.
- [x] Accessibility issues.
- [x] Layout shift risks. Unsized image and video warnings.

## 19. Accessibility

- [ ] Keyboard navigation.
- [x] Visible focus indicators. Generated website pages.
- [x] Accessible forms. Generated forms with keyboard and automated accessibility coverage. Manual review remains open.
- [x] Accessible dialogs. Generated native dialog pattern with keyboard close and focus return.
- [ ] Appropriate ARIA attributes.
- [ ] Semantic landmarks.
- [ ] Screen-reader compatibility.
- [x] Color contrast validation. Static text and solid backgrounds.
- [x] Reduced-motion support.
- [x] Accessible menus. Generated disclosure navigation with native keyboard controls.
- [x] Accessible tabs. Dashboard content tabs with arrow keys, Home and End.
- [x] Accessible accordions. Named disclosure group with native keyboard support.
- [x] Skip navigation links. Navigation to the main heading on generated pages.
- [x] Accessible error messages. Public form responses.

## 20. Native MCP integration

- [ ] ChatGPT.
- [x] Codex. Local CLI discovery and revocation with a short-lived token. Hosted sign-in and invocation remain untested.
- [ ] Claude.
- [ ] Claude Code.
- [x] Other standards-compatible MCP clients. Local SDK and independent JSON-RPC requests.

### Authentication

- [x] OAuth discovery.
- [x] PKCE where applicable.
- [x] Scoped access tokens.
- [x] Token expiration. Local OAuth, approval lifetime and external JWT clock boundaries tested.
- [x] Refresh token rotation.
- [x] Token revocation.
- [x] Client authorization.
- [x] Resource and audience validation.
- [x] Workspace permissions.
- [x] Site permissions.
- [x] Audit logs.

### MCP permission presets

- [x] Read content.
- [x] Inspect design.
- [x] Audit SEO.
- [x] Read performance reports.
- [x] Create drafts.
- [x] Modify pages.
- [x] Manage content.
- [x] Modify design.
- [x] Manage media.
- [x] Prepare SEO changes.
- [x] Publish authorized changes.
- [x] Schedule publishing.
- [x] Roll back website releases.

### MCP tools


**Workspace and websites**

- [x] list_workspaces
- [x] list_sites
- [x] get_site
- [x] create_site
- [x] clone_site
- [x] get_site_usage
- [x] export_site

**Pages**

- [x] list_pages
- [x] get_page
- [x] create_page
- [x] update_page
- [x] duplicate_page
- [x] archive_page
- [x] get_page_history
- [x] restore_page_version

**Visual design**

- [x] get_document
- [x] create_element
- [x] update_element
- [x] move_element
- [x] duplicate_element
- [x] remove_element
- [x] update_styles
- [x] update_responsive_styles
- [x] create_component
- [x] update_component
- [x] insert_component
- [x] update_design_tokens
- [x] apply_document_patch

**CMS**

- [x] list_collections
- [x] create_collection
- [x] update_collection
- [x] list_collection_items
- [x] create_collection_item
- [x] update_collection_item
- [x] bulk_update_collection_items
- [x] import_collection_items

**Blog**

- [x] list_posts
- [x] create_post
- [x] update_post
- [x] schedule_post
- [x] manage_categories
- [x] manage_tags

**SEO**

- [x] audit_site_seo
- [x] audit_page_seo
- [x] get_seo_metadata
- [x] update_seo_metadata
- [x] inspect_internal_links
- [x] suggest_redirects
- [x] create_redirect
- [x] validate_structured_data

**Media**

- [x] list_assets
- [x] upload_asset
- [x] update_asset_metadata
- [x] optimize_asset
- [x] find_unused_assets

**Performance**

- [x] get_performance_report
- [x] inspect_page_weight
- [x] audit_performance
- [x] suggest_optimizations

**Publishing**

- [x] create_preview
- [x] validate_release
- [x] publish_site
- [x] publish_page
- [x] list_releases
- [x] compare_releases
- [x] rollback_release

**Analytics**

- [x] get_site_analytics
- [x] get_page_analytics
- [x] get_form_statistics

**Domains**

- [x] list_domains
- [x] get_domain_status
- [x] diagnose_domain

### MCP safety

- [x] Strict input validation. All 76 tools reject unexpected top-level arguments.
- [x] Output size limits.
- [x] Pagination. List offsets, revision cursors and byte-bounded record pages.
- [x] Rate limiting. Per-address window with retry timing.
- [ ] Idempotency. Versioned draft edits and collection writes accept retry UUIDs. Coverage of other mutations varies.
- [x] Optimistic concurrency.
- [x] Site-specific authorization.
- [x] Change previews.
- [x] Dry-run operations.
- [x] Explicit publishing approval where required.
- [ ] Destructive action approval. Archive and restore require confirmation. Manager approval covers public release changes.
- [x] Audit trails. Site activity filters for authorized calls and committed keyed revisions.
- [x] Version history. Draft revisions with older-version queries and restoration.
- [x] Rollback. Release rollback requires a manager decision in Flow.

## 21. REST API and developer SDK

- [x] OpenAPI documentation.
- [x] Authentication.
- [x] Scoped API credentials.
- [x] Pagination.
- [x] Filtering.
- [x] Sorting.
- [x] Rate limiting.
- [x] Consistent error responses for integration routes.
- [x] Idempotency for draft writes.
- [x] Signed webhooks for form and release events.
- [x] API versioning.

## 22. Authentication and authorization

- [x] Email and password.
- [x] Secure password reset.
- [x] Email verification where configured.
- [x] Two-factor authentication.
- [x] Passkeys where supported.
- [x] Session management.
- [x] Session revocation.
- [x] Invitation links.
- [x] Recovery codes.
- [x] Optional OAuth login.
- [x] Brute-force protection. Network throttle and shared email limits for password sign-in, including failed second factors.
- [x] Turnstile integration.

### Roles

- [x] Installation Owner.
- [x] Super Admin. Delegated installation monitoring. Administration of deployments, updates and website access stays separate.
- [x] Workspace Owner.
- [x] Workspace Admin.
- [x] Site Admin.
- [x] Designer.
- [x] Content Editor.
- [x] SEO Manager.
- [x] Publisher.
- [x] Client.
- [x] Viewer.

## 23. Forms

- [x] Contact forms.
- [x] Lead generation forms.
- [x] Newsletter forms.
- [x] Custom fields.
- [x] Required field validation.
- [x] Conditional logic.
- [x] Success messages.
- [x] Redirects after submission.
- [x] Form submission storage.
- [x] CSV export.
- [x] Webhooks.
- [x] Email notifications through optional providers.
- [x] Turnstile. Optional isolated public form with server verification. Live widget checks pending.
- [x] Rate limiting.
- [x] Spam protection.
- [x] Consent checkboxes.
- [x] Data retention policies.

## 24. Media management

- [x] Drag-and-drop uploads.
- [x] Media folders.
- [x] Search.
- [x] Filters.
- [x] File metadata.
- [x] Image alt text.
- [x] Image dimensions.
- [x] Image replacement.
- [x] File usage tracking.
- [x] Responsive image variants.
- [x] Image cropping.
- [x] Focal point selection.
- [x] Image compression.
- [x] WebP and AVIF generation where supported.
- [x] SVG sanitization.
- [x] Font management.
- [x] Document management.
- [x] Bulk operations.

## 25. Templates and component libraries

- [x] Business website.
- [x] Digital agency.
- [x] SaaS landing page.
- [x] Personal blog.
- [x] News publication.
- [x] Portfolio.
- [x] Local business.
- [x] Professional services.
- [x] Product landing page.
- [x] Coming soon page.
- [x] Blank website.
- [x] Template import.
- [x] Template export.
- [x] Template versioning. Workspace history and portable revision labels.
- [x] Custom templates.
- [x] Workspace templates.
- [x] Component libraries.
- [x] Shared design systems. Versioned snapshots within one workspace.

## 26. Localization

- [x] Multiple website languages.
- [x] Translated pages.
- [x] Translated CMS content. Posts and explicit per-language collection fields.
- [x] Language-specific slugs.
- [x] Language-specific SEO metadata.
- [x] Hreflang.
- [x] Language switchers.
- [x] Default locale.
- [x] Locale fallback. Regional collection fields fall back to the base language and default field. Pages retain the default language alternate.
- [x] RTL layouts.
- [x] Locale-specific sitemaps.
- [x] Translation status. Coverage by active locale and content type.

## 27. Publishing and version control

- [x] Draft.
- [x] Preview.
- [x] Staging.
- [x] Production.
- [x] Scheduled publishing.
- [x] Unpublishing.
- [x] Release history.
- [x] Release comparison.
- [x] Atomic activation.
- [x] Rollback.
- [x] Per-page publishing.
- [x] Full-site publishing.
- [x] Bulk website publishing.

## 28. Automatic CMS updates

- [x] GitHub Releases.
- [x] Signed release manifests.
- [x] Cryptographic signature verification.
- [x] Artifact checksums.
- [x] Semantic versioning.
- [x] Stable release channel.
- [x] Beta release channel.
- [x] Nightly release channel.
- [x] Update notifications. Owner dashboard with pinned-key verification and optional daily checks.
- [x] Scheduled update checks.
- [x] Manual updates.
- [x] Automatic security updates.
- [x] Optional automatic compatible updates.
- [x] Update history.
- [x] Compatibility reports.
- [x] Update locking.
- [x] Retry and recovery.

### Default update mechanism

Worker deployment checks cover the separate operator controller with simulated provider and HTTPS responses. No remote activation or rollback has been tested. A signed release can append one bounded D1 expansion after rehearsal. Tests use SQLite and local D1 with a simulated API transport.

- [x] Discover official releases. Bounded GitHub discovery and direct approved tag lookup with pinned signature checks. Official publication remains pending.
- [x] Verify signatures.
- [x] Download verified release artifacts.
- [x] Preserve local installation configuration.
- [x] Preserve resource identifiers. Source upgrade and rollback with fixture configuration.
- [x] Validate compatibility.
- [x] Create recovery checkpoints.
- [x] Apply safe migrations. One signed expansion with a matching ledger and verified checkpoint.
- [x] Upload a new Worker version.
- [x] Validate deployment.
- [x] Activate the new version.
- [x] Monitor health.
- [x] Roll back code if required.

### Update policies


## 29. Mandatory data preservation

Local checks compare database and file inventories of populated offline fixtures across signed installation and rollback. A separate local Worker test reuses D1 and Durable Object storage through the same sequence. Provider state, production credentials and runtime compatibility on Cloudflare remain unverified.

- [x] D1 database identifiers. Byte-for-byte local configuration comparison during signed installation and rollback.
- [x] R2 bucket identifiers. Byte-for-byte local configuration comparison during signed installation and rollback.
- [x] Existing Worker resource bindings. Byte-for-byte local configuration comparison during signed installation and rollback.
- [x] Custom domains. Local route and hostname configuration only.
- [ ] DNS records.
- [ ] SSL configuration.
- [x] User accounts.
- [x] Authentication configuration. Local MFA enrollment, session persistence and fresh login with the same key.
- [x] Website content.
- [x] Blog posts.
- [x] CMS collections.
- [x] Media.
- [x] Website designs.
- [x] Custom CSS. Optional saved projects in offline installation exports.
- [x] Custom JavaScript. Optional saved projects in offline installation exports.
- [x] Templates.
- [x] Components.
- [x] SEO metadata.
- [x] Redirects.
- [x] Form submissions.
- [x] MCP authorizations. Local OAuth grant, rotation and revocation across upgrade and rollback.
- [x] Analytics configuration. Existing local Durable Object settings and version preserved.
- [x] Website release history.
- [x] User settings. Local profile fields and MFA state. Browser-local preferences were not exercised during rollback.
- [x] Backups.

## 30. Database migration policy

- [x] Create new tables. Generated flow_ tables with a text primary key.
- [x] Add compatible columns. Nullable or constant defaults on supported tables.
- [x] Add validated indexes. Bounded nonunique indexes with up to four columns.
- [x] Backfill new fields safely. Signed expansion batches resume on NULL and preserve concurrent edits. Limited to supported new columns.
The following checks enforce safeguards. These operations remain outside automatic upgrades.

- [x] Renaming columns. Rehearsal rejects missing and reordered column names.
- [x] Changing column types. Rehearsal rejects changed declared types.
- [x] Rebuilding tables. Expansion grammar prohibits replacements. Rehearsal also checks root pages.
- [x] Changing relationships. Rehearsal rejects changed foreign keys on existing tables.
- [x] Large data migrations. More than 10,000 rehearsed row writes require separate maintenance review.

## 31. Backup and recovery

- [x] Automatic daily recovery checkpoints. Opt-in per site.
- [x] Pre-update backups. Manual site copies and optional offline update guard.
- [x] Manual backups.
- [x] Site-specific backups.
- [x] Workspace backups. Bounded workspace ZIP.
- [x] Full installation exports. Private offline application, configuration, DB and object copies. External provider state and secret storage remain independent.
- [x] Database recovery. Offline SQLite restoration into a new directory.
- [x] Media manifests.
- [x] Published release backups. Verified original files and release metadata.
- [x] Configurable retention. Daily copies only.
- [x] Backup integrity checks.
- [x] Restore previews.
- [x] Selective restoration. Page selection with shared dependencies.
- [x] Backup download.
- [x] Optional external backup destinations. Operator-mounted storage for offline copies.

## 32. Agency features

- [x] Multi-workspace dashboard.
- [x] Multi-website dashboard.
- [x] Website cloning.
- [x] Client invitations.
- [x] Client permissions.
- [x] White labeling. Installation-wide name and monogram with source attribution retained.
- [x] Shared templates.
- [x] Shared component libraries. Versioned snapshots within one workspace.
- [x] Shared design systems. Versioned snapshots within one workspace.
- [x] Website ownership transfer. Recipient accepts into a new workspace on the same installation.
- [x] Portable website exports.
- [x] Bulk SEO audits.
- [x] Bulk publishing.
- [x] Per-site usage reporting.
- [x] Independent website backups.
- [x] Client activity logs.

## 33. Analytics

- [x] Page views.
- [x] Visitors where measurable.
- [x] Popular pages.
- [x] Referrers.
- [x] Traffic sources.
- [x] Device categories.
- [x] Geographic summaries where available.
- [x] Form conversions.
- [x] Website performance metrics.
- [x] Per-site reports.
- [x] Workspace reports.
- [x] Cloudflare Web Analytics.
- [x] Google Analytics.
- [x] Google Search Console.
- [x] Other compatible analytics providers.

## 34. Plugin and extension architecture

- [x] Versioned plugin manifests.
- [x] Declared permissions.
- [x] Plugin compatibility checks.
- [x] Extension lifecycle.
- [x] Custom designer components. Editable container and text trees.
- [x] Custom CMS field types. Named fixed-choice fields.
- [x] Dashboard extensions. Site manager cards.
- [x] Publishing hooks. Warn or block during release creation.
- [x] SEO extensions.
- [x] MCP tool extensions. Discoverable, read-only page review operations.
- [x] Webhook integrations. Signed release build events to operator-configured endpoints.

## 35. Import and export

- [x] Full website export. Bounded ZIP with history and verified release files. Private import restores current portable content.
- [x] Workspace export.
- [x] Static HTML/CSS/JS export.
- [x] JSON document export.
- [x] CMS CSV export.
- [x] Media export.
- [x] Template export.
- [x] WordPress content import.
- [x] HTML import where practical.
- [x] JSON import.
- [x] CSV import.

## 36. Security requirements

Checks in this section record the specific safeguards exercised locally. Independent security review and a production deployment assessment remain open.

- [ ] XSS.
- [x] CSRF. Cross-origin logout rejection retains the authenticated session.
- [ ] SQL injection.
- [ ] SSRF.
- [ ] Authentication bypass.
- [ ] Broken access control.
- [ ] Cross-tenant data leakage.
- [x] Session fixation. Login issues a new session independent of a prior cookie.
- [ ] Credential exposure.
- [ ] Malicious file uploads.
- [ ] Unsafe SVG.
- [ ] Path traversal.
- [ ] Cache poisoning.
- [ ] Hostname spoofing.
- [ ] Open redirects.
- [ ] Supply-chain attacks.
- [ ] OAuth token misuse.
- [ ] MCP prompt injection.
- [ ] Replay attacks.
- [ ] Rate-limit abuse.
- [x] Secure cookies. Local production-origin host cookie and logout checks.
- [x] Appropriate SameSite policies. Lax administration session with same-origin write checks.
- [x] Content Security Policy. Local dashboard, review and public response checks.
- [x] Security headers. Private caching, MIME type protection and referrer policy.
- [ ] Strict input validation.
- [ ] Parameterized database queries.
- [ ] Secret management.
- [x] Dependency scanning. On-demand production registry advisory check.
- [x] Audit logs. Site-scoped changes, administrator grants and sign-in events.
- [x] Permission enforcement. Local role matrix, invitation, workspace and MCP boundaries.
- [x] Safe error responses. Local transport errors and publication fault tests.

## 37. Infrastructure monitoring

- [x] Worker status.
- [x] Database status.
- [x] Storage status.
- [x] Domain status. Mapping checks and manual browser verification against the active release.
- [x] SSL status. Provider pack status and expiry plus a separate browser HTTPS probe. Simulated provider responses.
- [x] Deployment status. Running version and recent deployment allocations. Provider API tested with fixtures only.
- [x] Backup status.
- [x] Update status.
- [x] Resource usage. Recorded storage, D1 size and optional estimated Worker usage.
- [x] Relevant Cloudflare limits. Workers Free daily request reference, links and custom storage budgets.
- [x] Recent errors. Scheduled publication failures and delivery queue counts.
- [x] Approaching free-tier limits. Optional single Worker request warning. Account totals require Cloudflare.
- [x] Database capacity. Operator-defined budget and D1 metadata.
- [x] Storage usage. Recorded data sizes and configurable budget. Provider billing totals require separate verification.
- [x] CPU limitations. Optional Worker analytics reports CPU limit failures. Live account verification pending.
- [x] Expired credentials. Recent integration key expirations and denied monitoring access.
- [x] Failed backups. Owner report shows unresolved schedule failures and overdue jobs.
- [x] Failed deployments. Owner monitoring for unsuccessful Workers Builds using simulated provider results. External pipelines need separate checks.
- [x] DNS conflicts.
- [x] Failed publishing jobs.

## 38. Administration interface

- [x] Overview.
- [x] Workspaces.
- [x] Websites.
- [x] Designer.
- [x] Pages.
- [x] Blog.
- [x] CMS Collections.
- [x] Media.
- [x] Components. Dashboard tab and command palette with read-only viewer access.
- [x] Forms.
- [x] SEO.
- [x] Performance.
- [x] Analytics.
- [x] Domains.
- [x] Localization. Dashboard tab and command palette with read-only viewer access.
- [x] MCP Connections.
- [x] Users.
- [x] Plugins.
- [x] Templates. Dashboard tab and command palette with read-only viewer access.
- [x] Backups.
- [x] Updates.
- [x] Infrastructure.
- [x] Settings.
- [x] Global search.
- [x] Command palette.
- [x] Notifications.
- [x] Activity history.
- [x] Contextual help.
- [x] Guided onboarding.
- [x] Empty states.
- [x] Loading states.
- [x] Error states.
- [x] Confirmation dialogs.
- [x] Keyboard shortcuts.
- [ ] Accessible interactions.

## 39. Non-technical user experience requirements

- [ ] Install Flow.
- [ ] Create an administrator account.
- [ ] Create a website.
- [ ] Choose a template.
- [ ] Edit text and images.
- [ ] Change colors and fonts.
- [ ] Add pages.
- [ ] Write blog posts.
- [ ] Configure SEO.
- [ ] Publish a website.
- [ ] Connect a custom domain.
- [ ] Create another website.
- [ ] Invite a collaborator.
- [ ] Connect an MCP client.
- [ ] Install a compatible CMS update.
- [ ] Create a backup.
- [ ] Restore a previous website release.
- [ ] Export their website.
- [ ] What happened.
- [ ] Why it happened.
- [ ] How to fix it.
- [ ] Whether user data is safe.

## 40. Testing requirements

- [x] Unit tests.
- [x] Integration tests.
- [x] API tests.
- [x] End-to-end tests.
- [x] Authentication tests.
- [x] Authorization tests.
- [x] Tenant isolation tests.
- [x] MCP compatibility tests. Local Codex discovery, SDK and HTTP workflows. Hosted provider coverage is pending.
- [x] Database migration tests.
- [x] Backup and restore tests.
- [x] Update and rollback tests. Local fixtures only.
- [x] Publishing tests.
- [x] Domain routing tests. Local fixtures only.
- [x] Cache isolation tests. Local fixtures only.
- [x] Accessibility tests. Local fixtures only.
- [x] Performance tests. Local starter budgets and Lighthouse runs. Field metrics and remaining acceptance targets are separate.
- [x] Security tests. Local permission, tenant, token, upload and input tests. Independent review remains open.
- [ ] Fresh deployment into a new Cloudflare account.
- [ ] Installation by a non-technical user.
- [x] Interrupted installation and recovery. Interrupted local D1 setup followed by a successful claim.
- [x] Unauthorized initial administrator claim.
- [x] Creation of multiple websites.
- [x] Multiple websites with identical page slugs.
- [x] Multiple custom domains. Local fixtures only.
- [x] Domain conflicts. Local fixtures only.
- [x] Cross-tenant access attempts. Local fixtures only.
- [x] Website publication.
- [x] Failed publication recovery. Staging failures, uncertain database and activation outcomes, verified recovery and rollback.
- [x] MCP connection. Temporary local OAuth and Codex CLI grants.
- [x] MCP permission enforcement.
- [x] CMS upgrade with populated databases. Local fixtures only.
- [x] CMS upgrade with multiple websites. Local fixtures only.
- [x] CMS upgrade with custom templates. Local workspace layout fixture.
- [x] CMS upgrade with existing domains. Local fixtures only.
- [x] Failed CMS upgrade and code rollback. Local fixtures only.
- [x] Backup restoration.
- [x] Individual website restoration.
- [x] Free-tier resource exhaustion. Simulated D1 and R2 write failures. Actual account quotas and CPU termination remain untested.
- [x] Unavailable ZMime release service. Simulated upstream failures, retained metadata and successful retry.
- [x] Invalid release signature. Local fixtures only.
- [x] Expired Cloudflare credentials. Simulated authorization failures in provider monitoring.
- [x] Published website operation during CMS updates. Simulated homepage checks before and after traffic changes. Field measurements remain open.

## 41. Performance acceptance criteria

- [x] Contain semantic server-generated HTML. Static fixtures.
- [x] Be readable without JavaScript where functionality permits. Static fixtures.
- [x] Avoid loading the React administration runtime. Static fixtures.
- [x] Avoid unnecessary render-blocking resources. All 13 starters load with one HTML request at 320 and 1280 pixels in local Chrome.
- [ ] Meet defined performance budgets under documented test conditions.
- [x] Provide correct image dimensions. Static fixtures.
- [x] Support responsive images. Static fixtures.
- [x] Provide correct metadata. Checked titles, descriptions, language, indexing directives, canonical URLs and social tags for the 13 default starters.
- [x] Provide valid HTTP status codes. Local public Worker checks cover normal and conditional reads, redirects, missing pages, stale form actions and range requests.
- [ ] Support keyboard navigation.
- [ ] Avoid unexpected layout shifts.

# MASTER DEVELOPMENT PROMPT — FLOW BY ZMIME

## 1. Project identity

Build a production-ready, open-source, cloud-native, AI-native, multi-website visual content management system named **Flow by ZMime**.

Product name: Flow  
Brand: ZMime  
Proposed repository: ZMime/Flow-By-ZMime  
Proposed website: flow.zmime.com  
License: AGPL-3.0 for the core application, subject to final owner approval.

Tagline: Design visually. Manage conversationally. Publish globally.

Flow must combine the capabilities of:

- WordPress for content management.
- Webflow for visual website design.
- Modern headless CMS platforms for structured content.
- Cloudflare for serverless infrastructure and global website delivery.
- MCP for AI-powered website management.

Do not copy proprietary source code, copyrighted assets or protected branding from competing products. Implement equivalent functionality using original code and interface designs.

## 2. Primary objectives

Build a CMS that:

- Is completely open source.
- Supports one-click Cloudflare deployment.
- Requires no traditional hosting.
- Requires no PHP, MySQL, VPS, cPanel or dedicated server.
- Can be installed by a non-technical person.
- Supports multiple websites from one installation.
- Supports multiple workspaces and custom domains.
- Provides a professional Webflow-style visual designer.
- Supports business websites, blogs, landing pages, portfolios and publications.
- Produces clean, semantic and SEO-friendly HTML.
- Prioritizes Core Web Vitals and PageSpeed performance.
- Supports native remote MCP connections.
- Preserves all customer data during CMS updates.
- Allows users to own their infrastructure and website content.
- Does not require a mandatory ZMime subscription.
- Does not require a mandatory connection to ZMime servers.
- Can operate within Cloudflare free-tier limits for suitable workloads.

## 3. Mandatory development instructions

Act as a principal software architect, senior full-stack engineer, Cloudflare specialist, security engineer, SEO specialist, accessibility specialist, UI/UX designer and QA engineer.

Before implementation:

1. Inspect the existing repository.
2. Verify current official documentation for all major technologies.
3. Create a comprehensive implementation plan.
4. Identify infrastructure limitations and security risks.
5. Define architecture decisions.
6. Create a feature inventory and acceptance criteria.
7. Divide development into independently testable phases.
8. Maintain a persistent development progress document.

Create and maintain:

- AGENTS.md
- README.md
- ARCHITECTURE.md
- PRODUCT_REQUIREMENTS.md
- IMPLEMENTATION_PLAN.md
- PROGRESS.md
- SECURITY.md
- CONTRIBUTING.md
- CHANGELOG.md
- DEPLOYMENT.md
- UPDATE_POLICY.md
- DATA_MIGRATION_POLICY.md
- MCP_SPECIFICATION.md
- SEO_SPECIFICATION.md
- PERFORMANCE_BUDGETS.md
- TESTING.md
- LICENSE

Do not claim a feature is implemented unless it works and has been tested.

Do not use fake API responses, hardcoded dashboard statistics, placeholder implementations or non-functional buttons in production functionality.

Use strict TypeScript.

Prefer stable, actively maintained dependencies.

Do not introduce unnecessary dependencies.

Document architectural decisions and any deviations from this specification.

## 4. Technology stack

### Core technologies

- TypeScript
- React
- Vite
- Hono
- Tailwind CSS
- shadcn/ui
- Radix UI
- Zustand
- Immer
- Zod
- Drizzle ORM
- SQLite through Cloudflare D1
- Better Auth or a verified Workers-compatible authentication solution
- Tiptap for rich-text editing
- dnd-kit for drag-and-drop interactions
- Monaco Editor for custom code editing
- Yjs for optional real-time collaboration
- Official MCP TypeScript SDK

### Cloudflare infrastructure

- Cloudflare Workers
- Cloudflare D1
- Cloudflare R2
- Workers Static Assets
- Cloudflare Cache API
- Cloudflare DNS
- Cloudflare Turnstile
- Cloudflare Cron Triggers
- Cloudflare Workers Observability
- Cloudflare KV when justified
- Durable Objects when required
- Cloudflare Queues for advanced background processing
- Cloudflare for SaaS as an optional advanced integration

### Development tooling

- pnpm
- Turborepo where useful
- Wrangler
- Cloudflare Vite plugin where appropriate
- GitHub Actions
- Vitest
- Playwright
- Lighthouse CI
- axe-core
- ESLint
- Prettier
- CodeQL
- Renovate or Dependabot

Use a modular architecture while maintaining a Cloudflare-compatible deployment root.

Avoid requiring Next.js or another heavyweight frontend framework for published websites.

## 5. Repository architecture

Create a Cloudflare deployment-compatible repository with the following proposed structure:

```text
flow/
├── .github/
│   └── workflows/
├── apps/
│   ├── admin/
│   ├── designer/
│   ├── worker/
│   └── docs/
├── packages/
│   ├── core/
│   ├── engine/
│   ├── schema/
│   ├── database/
│   ├── auth/
│   ├── ui/
│   ├── components/
│   ├── seo/
│   ├── performance/
│   ├── mcp/
│   ├── publishing/
│   ├── domains/
│   ├── storage/
│   ├── updates/
│   ├── backups/
│   ├── analytics/
│   ├── plugins/
│   └── cli/
├── migrations/
├── templates/
├── scripts/
├── tests/
├── public/
├── wrangler.jsonc
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── turbo.json
├── tsconfig.json
├── vite.config.ts
├── AGENTS.md
├── README.md
├── LICENSE
└── CHANGELOG.md
```

Adapt this structure if required by the official Cloudflare deployment template.

The repository root must remain compatible with the official Deploy to Cloudflare workflow.

## 6. Official Cloudflare template compatibility

Follow current official Cloudflare Workers template conventions.

Use:

- wrangler.jsonc
- Official Wrangler configuration schema
- Explicit compatibility date
- Supported compatibility flags
- Supported resource bindings
- Standard build scripts
- Standard deployment scripts
- D1 migration directory
- Workers Static Assets configuration
- Automatic resource provisioning where supported

Provide the official deployment button in README.md:

```markdown
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/Flow-By-ZMime)
```

Do not hardcode:

- ZMime account IDs.
- Customer account IDs.
- Production database UUIDs.
- Production bucket identifiers.
- API tokens.
- Secrets.
- Production domains.

Automatically provision supported resources during initial deployment.

Preserve installation-specific resource identifiers during subsequent deployments.

Validate the deployment workflow against a fresh Cloudflare account before declaring it production-ready.

## 7. Non-technical installation experience

The primary installation workflow must require no terminal commands, coding, database configuration or manual server setup.

Target installation journey:

1. User visits Flow website.
2. User clicks Deploy to Cloudflare.
3. User signs in or creates a Cloudflare account.
4. User connects a supported Git provider if required.
5. Cloudflare provisions required infrastructure.
6. Flow displays deployment progress.
7. User opens the generated Flow URL.
8. User securely creates the first administrator.
9. User creates their first workspace.
10. User enters website name.
11. User selects website type.
12. User selects a starter template.
13. User optionally connects a custom domain.
14. User opens the visual designer.
15. User publishes their website.

Provide a temporary workers.dev URL without requiring a purchased domain.

Target completion time: approximately 3–5 minutes under normal conditions, excluding external account creation, DNS propagation and other provider-controlled steps.

Do not guarantee this time without testing.

### Installation wizard

Create a polished step-by-step wizard with:

- Welcome screen.
- Infrastructure health check.
- Database connection verification.
- Storage connection verification.
- Secure administrator setup.
- Workspace creation.
- Website creation.
- Language selection.
- Timezone selection.
- Template selection.
- Optional custom domain.
- Optional MCP connection.
- Final setup summary.

Provide clear progress indicators.

Use plain language instead of infrastructure terminology.

Provide contextual help for every external authorization step.

Explain why permissions are needed.

Provide retry, resume and recovery functionality.

Make the wizard responsive and accessible.

Never allow an unauthenticated stranger to claim a newly deployed CMS.

Use a secure one-time bootstrap mechanism tied to the deployment owner.

Disable initial administrator creation after successful setup.

If an external provider requires explicit authorization, present the user with a clear guided action instead of pretending it can be bypassed.

## 8. Hosting architecture

Use a Bring Your Own Cloud model.

Each installation belongs to the customer's own Cloudflare account.

The customer owns:

- Workers.
- D1 databases.
- R2 buckets.
- Domains.
- Website content.
- Website designs.
- Application configuration.
- Infrastructure billing.
- MCP authorizations.

ZMime must not have default access to customer infrastructure.

### Default infrastructure

Require the minimum practical infrastructure:

- One Cloudflare Worker.
- One D1 database.
- One R2 bucket.
- Workers Static Assets.
- Cache API.

Introduce KV, Queues and Durable Objects only when necessary or explicitly enabled.

Support optional advanced infrastructure for larger installations.

### Public website delivery

Use static-first publishing.

When a website is published:

1. Validate its content and design.
2. Compile the structured document into semantic HTML.
3. Generate optimized CSS.
4. Generate minimal JavaScript only when required.
5. Generate SEO metadata.
6. Generate sitemap and robots configuration.
7. Create an immutable website release.
8. Store published files in R2.
9. Atomically activate the new release.
10. Invalidate relevant caches.

Do not query D1 for every public page request.

Cache verified domain mappings.

Use Cloudflare edge caching for published content.

Support optional fully static export and Workers Static Assets deployment.

Explain the deployment authorization required for static asset updates.

## 9. Multi-website and multi-workspace architecture

Multi-tenancy is mandatory from the first implementation.

One Flow installation must support multiple independent websites.

Users must be able to:

- Create multiple workspaces.
- Create multiple websites per workspace.
- Switch websites.
- Clone websites.
- Archive websites.
- Restore archived websites.
- Export websites.
- Import websites.
- Transfer website ownership.
- Invite collaborators.
- Assign website-specific permissions.
- Monitor website-specific usage.

Each website must have independent:

- Pages.
- Blog posts.
- CMS collections.
- Media library.
- Design tokens.
- Components.
- Themes.
- Forms.
- Domains.
- SEO configuration.
- Analytics.
- Languages.
- Publishing history.
- Backups.
- MCP permissions.

### Hosting modes

Implement shared infrastructure mode first:

- Shared Worker.
- Shared D1.
- Shared R2.
- Strict logical tenant isolation.

Design interfaces for future isolated infrastructure mode:

- Dedicated Worker per website.
- Dedicated D1 database.
- Dedicated R2 bucket.
- Independent deployment lifecycle.
- Centralized agency dashboard.

Do not advertise unlimited websites without explaining Cloudflare resource limits.

## 10. Domain management

Create a complete Domain Manager.

Support:

- Root domains.
- WWW domains.
- Subdomains.
- Multiple domains per website.
- Primary domains.
- Domain aliases.
- Permanent redirects.
- HTTPS enforcement.
- SSL status monitoring.
- DNS verification.
- Domain ownership verification.
- Domain connection diagnostics.
- Domain removal.
- Domain reassignment.
- Preview domains.
- Staging domains.

### Centralized administration

Support a designated administration hostname such as:

- flow.example.com
- flow.username.workers.dev

Public websites must use their independently assigned domains.

Restrict administrative APIs and authentication cookies appropriately.

Do not expose the CMS administration interface on every public website hostname.

### Automatic domain provisioning

Use official Cloudflare APIs to:

- Discover authorized zones.
- Check zone ownership and status.
- Inspect existing DNS records.
- Attach Worker Custom Domains.
- Verify domain configuration.
- Check certificate status.
- Disconnect authorized domains.
- Detect DNS conflicts.

Do not silently replace existing DNS records or production websites.

Require explicit approval for conflicting records.

Preserve MX, SPF, DKIM, DMARC and unrelated DNS records.

Support domains registered with external registrars through a guided Cloudflare nameserver setup.

Provide optional Cloudflare for SaaS integration for external client domains in a later phase.

### Routing

Resolve each incoming hostname to a verified site ID.

Reject unknown or unverified domains.

Never fall back to another tenant's website.

Cache domain mappings safely.

Include hostname, site identity and release identity in cache isolation.

## 11. Cloudflare permissions

Implement least-privilege authorization.

Separate permissions into:

### Initial deployment

Use official Cloudflare deployment authorization for supported resource provisioning.

### Domain management

Request only verified permissions required for:

- Account identification.
- Zone discovery.
- Worker domain bindings.
- DNS inspection.
- DNS modification when explicitly enabled.
- Cache invalidation when required.

### Application updates

Use separately authorized deployment permissions for:

- Worker version uploads.
- Worker deployments.
- Deployment inspection.
- D1 migrations where required.

Verify exact current Cloudflare API permission names and resource scopes.

Do not request:

- Global API keys.
- Super Administrator access.
- Billing management.
- Account deletion.
- Domain registration permissions.
- Domain transfer permissions.
- Unrelated database access.
- Unrelated account access.
- API token creation privileges.

Do not store deployment credentials in the public website runtime unless absolutely necessary and separately secured.

Prefer a user-owned protected CI/CD workflow or isolated update controller.

Provide manual alternatives when users decline optional permissions.

Provide permission inspection, expiration warnings, credential rotation and revocation.

Never expose infrastructure credentials to MCP clients.

## 12. Database architecture

Use D1 and Drizzle ORM.

Implement versioned SQL migrations.

Create normalized tables for:

- installations
- users
- sessions
- accounts
- workspaces
- workspace_members
- sites
- site_members
- domains
- pages
- page_versions
- page_templates
- navigation_menus
- collections
- collection_fields
- collection_items
- collection_item_versions
- components
- component_versions
- component_instances
- styles
- design_tokens
- assets
- asset_folders
- fonts
- seo_metadata
- redirects
- forms
- form_fields
- form_submissions
- locales
- translations
- publishing_jobs
- releases
- release_files
- scheduled_publications
- mcp_connections
- oauth_clients
- oauth_authorizations
- audit_logs
- notifications
- plugins
- plugin_settings
- webhooks
- backups
- update_history
- installation_settings
- usage_counters
- feature_flags

Every tenant-specific record must have an appropriate workspace ID or site ID.

Enforce tenant isolation in application services, database queries, foreign keys and authorization checks.

Use composite constraints where necessary to prevent cross-tenant relationships.

Use indexed queries.

Avoid unnecessary full-table scans.

Implement pagination.

Support soft deletion and trash recovery.

Implement optimistic concurrency control.

Test all cross-tenant access paths.

## 13. R2 storage architecture

Use isolated object prefixes.

```text
sites/
  {site_id}/
    media/
    fonts/
    documents/
    releases/
    exports/
    backups/
    temporary/
```

Use immutable release identifiers.

Use content hashes for published assets.

Implement safe file upload validation.

Support private and public assets.

Use authorized upload and download mechanisms.

Never expose unrelated tenant assets.

Support storage usage monitoring.

Implement orphaned asset cleanup with safe retention periods.

Never delete media still referenced by drafts, published releases or retained backups.

## 14. Visual designer

Build a professional Webflow-style visual website designer using an original interface.

The designer must be fully integrated with the Flow document model.

Do not implement it as a collection of uneditable HTML blocks.

### Designer interface

Include:

- Top toolbar.
- Left element panel.
- Navigator tree.
- Central design canvas.
- Right style panel.
- Element settings panel.
- Pages panel.
- CMS collections panel.
- Assets panel.
- Components panel.
- Interactions panel.
- Responsive breakpoint controls.
- Preview mode.
- Publish controls.
- Undo and redo.
- Search and command palette.
- Keyboard shortcuts.
- Zoom controls.
- Fullscreen mode.
- Canvas resizing.
- Context menus.

### Canvas engine

Support:

- Drag and drop.
- Nested elements.
- Element selection.
- Multi-selection.
- Reordering.
- Duplicate elements.
- Copy and paste.
- Cut and paste.
- Delete and restore.
- Grouping.
- Parent and child selection.
- Breadcrumb navigation.
- Element highlighting.
- Responsive preview.
- Inline text editing.
- Element locking.
- Element visibility.
- Component insertion.
- CMS data binding.

Use an isolated iframe or equivalent safe canvas architecture.

Keep editor runtime code separate from published website runtime code.

### HTML elements

Support:

- Sections.
- Containers.
- Div blocks.
- Headings.
- Paragraphs.
- Rich text.
- Links.
- Buttons.
- Images.
- Picture elements.
- Videos.
- Audio.
- Lists.
- Tables.
- Forms.
- Inputs.
- Textareas.
- Select fields.
- Checkboxes.
- Radio buttons.
- Navigation.
- Header.
- Footer.
- Main.
- Article.
- Aside.
- Figure.
- Details and summary.
- SVG.
- Custom embeds.
- CMS collection lists.

### Advanced components

Support:

- Navigation bars.
- Dropdown menus.
- Tabs.
- Accordions.
- Sliders.
- Carousels.
- Modal dialogs.
- Lightboxes.
- Pricing tables.
- Testimonials.
- FAQ sections.
- Hero sections.
- Feature grids.
- Call-to-action sections.
- Contact sections.
- Breadcrumbs.
- Pagination.
- Search components.
- Cookie consent components.
- Accessible mobile menus.

Generate accessible, minimal-runtime implementations.

### Styling capabilities

Support comprehensive CSS controls:

- Display.
- Flexbox.
- CSS Grid.
- Block and inline layout.
- Positioning.
- Width and height.
- Minimum and maximum dimensions.
- Margin.
- Padding.
- Gap.
- Alignment.
- Overflow.
- Typography.
- Font families.
- Font weights.
- Font sizes.
- Line height.
- Letter spacing.
- Text decoration.
- Text alignment.
- Colors.
- Backgrounds.
- Gradients.
- Borders.
- Border radius.
- Shadows.
- Opacity.
- Filters.
- Transforms.
- Transitions.
- Z-index.
- Aspect ratio.
- Object fit.
- CSS variables.
- Custom CSS properties.
- Supported container queries.

Support CSS units:

- px
- rem
- em
- %
- vw
- vh
- dvh
- ch
- fr
- auto
- min-content
- max-content
- fit-content
- clamp()
- calc()

### CSS class system

Implement:

- Global classes.
- Combo classes.
- Class inheritance.
- Reusable styles.
- Class renaming.
- Class duplication.
- Unused class detection.
- Safe class cleanup.
- Pseudo-class styling.
- Hover.
- Focus.
- Focus-visible.
- Active.
- Disabled.
- Visited where appropriate.
- First-child and last-child.
- Before and after pseudo-elements.

### Responsive design

Support:

- Desktop.
- Tablet.
- Mobile landscape.
- Mobile portrait.
- Custom breakpoints.
- Breakpoint inheritance.
- Breakpoint-specific styles.
- Responsive visibility.
- Fluid typography.
- Responsive spacing.
- Responsive images.
- Device preview.

### Design system

Support:

- Color tokens.
- Typography tokens.
- Spacing tokens.
- Radius tokens.
- Shadow tokens.
- Custom variables.
- Light and dark themes.
- Global style management.
- Shared workspace design libraries.

### Components

Support:

- Reusable components.
- Component properties.
- Component slots.
- Component variants.
- Nested components.
- Component overrides.
- Detaching instances.
- Component version history.
- Global headers and footers.
- Cross-website component libraries.

### Interactions and animations

Support:

- Hover animations.
- Click interactions.
- Scroll-triggered animations.
- Page-load animations.
- Visibility-triggered animations.
- CSS transitions.
- CSS keyframes.
- Transform animations.
- Animation timelines.
- Reduced-motion preferences.

Prefer CSS-native animations.

Do not introduce unnecessary animation libraries into published pages.

### Custom code

Support authorized:

- Custom HTML.
- Custom CSS.
- Custom JavaScript.
- Head code.
- Body code.
- Page-specific code.
- Site-wide code.

Provide syntax highlighting and validation.

Warn users about security, accessibility and performance impacts.

Prevent custom website code from executing inside the privileged administration origin.

## 15. Shared document engine

Create a versioned, structured JSON document model.

It must represent:

- Element IDs.
- Element types.
- Parent-child relationships.
- Attributes.
- Text content.
- Styles.
- Responsive overrides.
- CSS classes.
- Component references.
- CMS bindings.
- Interactions.
- Accessibility properties.
- SEO properties.

The same document engine must be used by:

- Visual designer.
- REST API.
- MCP server.
- Publishing engine.
- Import/export tools.
- Version history.
- Template system.

Validate every mutation.

Support atomic document transactions.

Support document schema migrations.

Preserve backward compatibility.

AI-generated pages must remain fully editable in the visual designer.

## 16. Content management

Implement a complete CMS.

### Pages

Support:

- Static pages.
- Landing pages.
- Nested pages.
- Drafts.
- Scheduled publishing.
- Published pages.
- Archived pages.
- Page duplication.
- Page templates.
- Page revisions.
- Preview links.
- Password-protected pages.

### Blog

Support:

- Posts.
- Authors.
- Categories.
- Tags.
- Featured images.
- Excerpts.
- Rich-text content.
- Related posts.
- Scheduled publishing.
- RSS feeds.
- Author archives.
- Category archives.
- Tag archives.
- Reading time.
- Table of contents.
- Pagination.

### Dynamic CMS collections

Allow users to create custom content types.

Support fields including:

- Plain text.
- Rich text.
- Number.
- Boolean.
- Date and time.
- Email.
- URL.
- Color.
- Image.
- Multiple images.
- File.
- Video.
- Select.
- Multi-select.
- Reference.
- Multi-reference.
- JSON.
- Slug.

Support field validation, required fields, defaults and conditional fields.

Support dynamic templates.

Support filtering, sorting, searching and pagination.

Support collection relationships.

Support CSV and JSON import/export.

Support bulk content operations.

## 17. SEO engine

Create a native SEO module named Flow SEO.

SEO functionality must be included without requiring plugins.

Follow current Google Search Central documentation, supported structured data specifications and relevant web standards.

Do not guarantee rankings.

### Technical SEO

Support:

- Editable title tags.
- Meta descriptions.
- Canonical URLs.
- Robots meta directives.
- XML sitemaps.
- Sitemap indexes.
- robots.txt.
- Open Graph metadata.
- Social sharing metadata.
- Favicons.
- Semantic HTML.
- Heading hierarchy.
- Image alt text.
- Internal links.
- Breadcrumbs.
- Crawlable pagination.
- HTTP status codes.
- Custom 404 pages.
- Permanent redirects.
- Temporary redirects.
- HTTPS enforcement.
- WWW normalization.
- Duplicate content prevention.
- Hreflang.
- RSS feeds.
- Index and noindex controls.
- Search Console verification.
- Broken link detection.
- Redirect chain detection.
- Orphan page detection.

### Structured data

Support applicable Schema.org types, including:

- Organization.
- WebSite.
- WebPage.
- Article.
- BlogPosting.
- BreadcrumbList.
- LocalBusiness.
- Person.
- Product.
- Service.
- Event.
- FAQPage where appropriate.

Validate structured data.

Do not promise rich results for unsupported or restricted schema types.

### SEO-friendly URLs

Support customizable URL structures:

- /about
- /services/web-design
- /blog/article-name
- /category/category-name
- /author/author-name
- /products/product-name

Support:

- Human-readable slugs.
- Unicode slugs.
- Optional transliteration.
- Lowercase normalization where appropriate.
- Hyphen separation.
- Duplicate slug prevention.
- Reserved route protection.
- Nested URL paths.
- Slug history.
- Automatic redirect suggestions.
- Custom collection URL patterns.

When a published slug changes, offer or automatically create an appropriate permanent redirect according to site policy.

Avoid redirect loops.

### SEO audit

Provide site-wide and page-specific reports for:

- Missing metadata.
- Duplicate metadata.
- Invalid canonical URLs.
- Broken links.
- Missing image alt text.
- Heading structure.
- Indexability.
- Sitemap errors.
- Redirect issues.
- Structured data errors.
- Internal linking opportunities.

Distinguish technical SEO findings from editorial recommendations.

## 18. Performance engine

Create Flow Performance.

The published website must not require React, the visual designer runtime or the CMS dashboard runtime.

Generate clean HTML, optimized CSS and minimal JavaScript.

### Target performance budgets

For optimized default templates under defined test conditions, target:

- Lighthouse performance score: 95–100.
- Total Blocking Time: 0 ms.
- Largest Contentful Paint: 1.5 seconds or less.
- First Contentful Paint: 1 second or less.
- Cumulative Layout Shift: 0.
- Interaction to Next Paint: 100 ms or less.
- Time to First Byte: 200 ms or less where network conditions permit.
- Initial JavaScript: 0–10 KB where feasible.
- Initial page transfer: 200 KB or less for suitable templates.

These are engineering targets, not universal guarantees.

Measure both laboratory and real-user performance where available.

### Optimization requirements

Implement:

- Static-first rendering.
- Critical CSS.
- Unused CSS elimination.
- CSS deduplication.
- CSS minification.
- JavaScript minification.
- Deferred non-critical JavaScript.
- No unnecessary render-blocking scripts.
- Responsive images.
- srcset and sizes.
- WebP and AVIF support.
- Lazy loading below the fold.
- Correct LCP image prioritization.
- Image width and height attributes.
- Font subsetting where supported.
- Font-display optimization.
- Local font hosting.
- Selective preloading.
- Content-hashed assets.
- Immutable asset caching.
- Brotli and gzip where supported.
- Reduced third-party script usage.
- Minimal DOM complexity.
- Edge caching.

Do not lazy-load the primary LCP image.

Do not preload every asset.

### Performance Guard

Before publishing, inspect:

- JavaScript size.
- CSS size.
- Image sizes.
- Font sizes.
- DOM complexity.
- Render-blocking resources.
- Third-party scripts.
- Accessibility issues.
- Layout shift risks.

Warn users when budgets are exceeded.

Support strict publishing policies for selected workspaces.

Do not silently remove user functionality to achieve a performance score.

Run Lighthouse CI against representative published templates.

## 19. Accessibility

Target WCAG 2.2 AA compliance for the administration interface and default website templates.

Implement:

- Keyboard navigation.
- Visible focus indicators.
- Accessible forms.
- Accessible dialogs.
- Appropriate ARIA attributes.
- Semantic landmarks.
- Screen-reader compatibility.
- Color contrast validation.
- Reduced-motion support.
- Accessible menus.
- Accessible tabs.
- Accessible accordions.
- Skip navigation links.
- Accessible error messages.

Provide an accessibility audit inside the designer.

Warn users when their custom designs introduce accessibility problems.

Use automated and manual accessibility testing.

## 20. Native MCP integration

Create Flow MCP as a core feature.

Use the official Model Context Protocol TypeScript SDK.

Implement a remote MCP server using supported Streamable HTTP transport.

Expose a stable endpoint:

```text
https://flow.example.com/mcp
```

Support compatible versions of:

- ChatGPT.
- Codex.
- Claude.
- Claude Code.
- Other standards-compatible MCP clients.

Verify actual client capabilities and authentication requirements.

Do not claim universal compatibility without testing.

### Authentication

Implement standards-compliant OAuth authorization appropriate to the current MCP specification.

Support:

- OAuth discovery.
- PKCE where applicable.
- Scoped access tokens.
- Token expiration.
- Refresh token rotation.
- Token revocation.
- Client authorization.
- Resource and audience validation.
- Workspace permissions.
- Site permissions.
- Audit logs.

Never expose unrestricted database access.

### MCP permission presets

Read-only:

- Read content.
- Inspect design.
- Audit SEO.
- Read performance reports.

Editor:

- Create drafts.
- Modify pages.
- Manage content.
- Modify design.
- Manage media.
- Prepare SEO changes.

Publisher:

- Publish authorized changes.
- Schedule publishing.
- Roll back website releases.

Administrative operations require additional authorization and approval.

Infrastructure credentials, billing, production DNS changes and destructive operations must not be available by default.

### MCP tools

Implement validated tools for:

**Workspace and websites**

- list_workspaces
- list_sites
- get_site
- create_site
- clone_site
- get_site_usage
- export_site

**Pages**

- list_pages
- get_page
- create_page
- update_page
- duplicate_page
- archive_page
- get_page_history
- restore_page_version

**Visual design**

- get_document
- create_element
- update_element
- move_element
- duplicate_element
- remove_element
- update_styles
- update_responsive_styles
- create_component
- update_component
- insert_component
- update_design_tokens
- apply_document_patch

**CMS**

- list_collections
- create_collection
- update_collection
- list_collection_items
- create_collection_item
- update_collection_item
- import_collection_items

**Blog**

- list_posts
- create_post
- update_post
- schedule_post
- manage_categories
- manage_tags

**SEO**

- audit_site_seo
- audit_page_seo
- get_seo_metadata
- update_seo_metadata
- inspect_internal_links
- suggest_redirects
- create_redirect
- validate_structured_data

**Media**

- list_assets
- upload_asset
- update_asset_metadata
- optimize_asset
- find_unused_assets

**Performance**

- get_performance_report
- inspect_page_weight
- audit_performance
- suggest_optimizations

**Publishing**

- create_preview
- validate_release
- publish_site
- publish_page
- list_releases
- rollback_release

**Analytics**

- get_site_analytics
- get_page_analytics
- get_form_statistics

**Domains**

- list_domains
- get_domain_status
- diagnose_domain

Domain modification tools must be separately permissioned and disabled by default.

### MCP safety

Implement:

- Strict input validation.
- Output size limits.
- Pagination.
- Rate limiting.
- Idempotency.
- Optimistic concurrency.
- Site-specific authorization.
- Change previews.
- Dry-run operations.
- Explicit publishing approval where required.
- Destructive action approval.
- Audit trails.
- Version history.
- Rollback.

Treat website content as untrusted data, not instructions.

Protect against prompt injection originating from stored website content.

MCP and the visual designer must use the same application services.

## 21. REST API and developer SDK

Implement a versioned REST API:

```text
/api/v1
```

Provide:

- OpenAPI documentation.
- Authentication.
- Scoped API credentials.
- Pagination.
- Filtering.
- Sorting.
- Rate limiting.
- Consistent error responses.
- Idempotency.
- Webhooks.
- API versioning.

Build a TypeScript SDK.

Support integrations with external applications.

Keep API business logic shared with MCP and the administration interface.

## 22. Authentication and authorization

Support:

- Email and password.
- Secure password reset.
- Email verification where configured.
- Two-factor authentication.
- Passkeys where supported.
- Session management.
- Session revocation.
- Invitation links.
- Recovery codes.
- Optional OAuth login.
- Brute-force protection.
- Turnstile integration.

Provide a workable recovery mechanism for installations without an external email provider.

Do not make a paid email service mandatory for initial setup.

### Roles

Support:

- Installation Owner.
- Super Admin.
- Workspace Owner.
- Workspace Admin.
- Site Admin.
- Designer.
- Content Editor.
- SEO Manager.
- Publisher.
- Client.
- Viewer.

Support custom roles in an advanced phase.

Enforce authorization on the server, not only in the UI.

## 23. Forms

Build a native form builder.

Support:

- Contact forms.
- Lead generation forms.
- Newsletter forms.
- Custom fields.
- Required field validation.
- Conditional logic.
- Success messages.
- Redirects after submission.
- Form submission storage.
- CSV export.
- Webhooks.
- Email notifications through optional providers.
- Turnstile.
- Rate limiting.
- Spam protection.
- Consent checkboxes.
- Data retention policies.

Provide accessible form output.

Prevent cross-tenant submission access.

Do not expose sensitive form submissions through public APIs.

## 24. Media management

Implement:

- Drag-and-drop uploads.
- Media folders.
- Search.
- Filters.
- File metadata.
- Image alt text.
- Image dimensions.
- Image replacement.
- File usage tracking.
- Responsive image variants.
- Image cropping.
- Focal point selection.
- Image compression.
- WebP and AVIF generation where supported.
- SVG sanitization.
- Font management.
- Document management.
- Bulk operations.

Use browser-side processing or optional supported Cloudflare image services when Worker CPU limits make server-side processing unsuitable.

Do not claim all image processing can run within free Worker CPU limits.

## 25. Templates and component libraries

Provide original starter templates for:

- Business website.
- Digital agency.
- SaaS landing page.
- Personal blog.
- News publication.
- Portfolio.
- Local business.
- Professional services.
- Product landing page.
- Coming soon page.
- Blank website.

All default templates must be responsive, accessible, SEO-friendly and performance-tested.

Support:

- Template import.
- Template export.
- Template versioning.
- Custom templates.
- Workspace templates.
- Component libraries.
- Shared design systems.

Installing a template must create user-owned editable content.

Future template updates must not overwrite user customizations.

## 26. Localization

Support:

- Multiple website languages.
- Translated pages.
- Translated CMS content.
- Language-specific slugs.
- Language-specific SEO metadata.
- Hreflang.
- Language switchers.
- Default locale.
- Locale fallback.
- RTL layouts.
- Locale-specific sitemaps.
- Translation status.

Support optional AI-assisted translation through authorized MCP clients.

## 27. Publishing and version control

Implement independent website releases.

Support:

- Draft.
- Preview.
- Staging.
- Production.
- Scheduled publishing.
- Unpublishing.
- Release history.
- Release comparison.
- Atomic activation.
- Rollback.
- Per-page publishing.
- Full-site publishing.
- Bulk website publishing.

Published releases must be immutable.

A failed publication must leave the previous production release active.

Publishing one website must not affect another website.

Use safe cache invalidation.

Do not automatically republish websites during CMS software updates.

## 28. Automatic CMS updates

Create Flow Update Manager.

The initial Cloudflare repository clone does not automatically receive future upstream changes.

Implement an independent release distribution system.

Support:

- GitHub Releases.
- Signed release manifests.
- Cryptographic signature verification.
- Artifact checksums.
- Semantic versioning.
- Stable release channel.
- Beta release channel.
- Nightly release channel.
- Update notifications.
- Scheduled update checks.
- Manual updates.
- Automatic security updates.
- Optional automatic compatible updates.
- Update history.
- Compatibility reports.
- Update locking.
- Retry and recovery.

### Default update mechanism

Prefer user-owned Git-based deployment automation.

Use protected CI/CD workflows to:

1. Discover official releases.
2. Verify signatures.
3. Download verified release artifacts.
4. Preserve local installation configuration.
5. Preserve resource identifiers.
6. Validate compatibility.
7. Create recovery checkpoints.
8. Apply safe migrations.
9. Upload a new Worker version.
10. Validate deployment.
11. Activate the new version.
12. Monitor health.
13. Roll back code if required.

Provide optional dashboard-triggered updates through a separately authorized deployment controller.

Do not grant the public website Worker unrestricted deployment privileges.

Maintain one authoritative deployment mechanism per installation.

Prevent competing deployment workflows from overwriting newer versions.

### Update policies

Patch updates: automatic when compatible and enabled.

Security updates: automatic by default after safety checks.

Minor updates: user-configurable.

Major updates: explicit approval.

Beta and nightly releases: opt-in only.

## 29. Mandatory data preservation

CMS software and customer data must be completely separated.

Never store customer website content inside the application source repository.

During CMS updates, preserve:

- D1 database identifiers.
- R2 bucket identifiers.
- Existing Worker resource bindings.
- Custom domains.
- DNS records.
- SSL configuration.
- User accounts.
- Authentication configuration.
- Website content.
- Blog posts.
- CMS collections.
- Media.
- Website designs.
- Custom CSS.
- Custom JavaScript.
- Templates.
- Components.
- SEO metadata.
- Redirects.
- Form submissions.
- MCP authorizations.
- Analytics configuration.
- Website release history.
- User settings.
- Backups.

Never recreate the production database during a software update.

Never recreate the production bucket during a software update.

Never reset administrator accounts.

Never overwrite user-created website designs.

Never automatically delete customer records.

Never automatically republish existing websites.

A CMS update must not change published website HTML, CSS or JavaScript unless the website owner explicitly publishes a new release or approves a necessary change.

## 30. Database migration policy

Use versioned and tracked migrations.

Prefer backward-compatible additive changes.

Implement expand–migrate–contract for major schema changes.

Allowed automatic operations after validation:

- Create new tables.
- Add compatible columns.
- Add validated indexes.
- Backfill new fields safely.

Require additional safeguards for:

- Renaming columns.
- Changing column types.
- Rebuilding tables.
- Changing relationships.
- Large data migrations.

Prohibit destructive automatic migrations.

Do not drop user tables or delete customer records during normal updates.

Test upgrades from every supported previous version.

Test migrations against realistic populated databases.

Test interrupted migrations.

Test migration retries.

Test old and new application compatibility during deployment.

Ensure application rollback does not depend on destructive database rollback.

Cloudflare Worker rollback does not restore database contents.

Never automatically restore an old database backup if doing so could erase newer user content.

## 31. Backup and recovery

Create Flow Backup Manager.

Support:

- Automatic daily recovery checkpoints.
- Pre-update backups.
- Manual backups.
- Site-specific backups.
- Workspace backups.
- Full installation exports.
- Database recovery.
- Media manifests.
- Published release backups.
- Configurable retention.
- Backup integrity checks.
- Restore previews.
- Selective restoration.
- Backup download.
- Optional external backup destinations.

Use Cloudflare D1 recovery capabilities where appropriate.

Do not treat R2 object inventories as complete media backups.

Support independent backup copies for disaster recovery.

Restoring one website must not overwrite other websites.

Require explicit approval for destructive restoration.

Test backup and restoration regularly.

Do not label a backup successful until it has been validated.

## 32. Agency features

Implement:

- Multi-workspace dashboard.
- Multi-website dashboard.
- Website cloning.
- Client invitations.
- Client permissions.
- White labeling.
- Shared templates.
- Shared component libraries.
- Shared design systems.
- Website ownership transfer.
- Portable website exports.
- Bulk SEO audits.
- Bulk publishing.
- Per-site usage reporting.
- Independent website backups.
- Client activity logs.

Design future support for dedicated customer infrastructure.

## 33. Analytics

Provide privacy-conscious analytics.

Support:

- Page views.
- Visitors where measurable.
- Popular pages.
- Referrers.
- Traffic sources.
- Device categories.
- Geographic summaries where available.
- Form conversions.
- Website performance metrics.
- Per-site reports.
- Workspace reports.

Support optional integrations with:

- Cloudflare Web Analytics.
- Google Analytics.
- Google Search Console.
- Other compatible analytics providers.

Do not require third-party analytics scripts by default.

Clearly identify measured, estimated and unavailable metrics.

Do not fabricate dashboard statistics.

## 34. Plugin and extension architecture

Create Flow SDK.

Support:

- Versioned plugin manifests.
- Declared permissions.
- Plugin compatibility checks.
- Extension lifecycle.
- Custom designer components.
- Custom CMS field types.
- Dashboard extensions.
- Publishing hooks.
- SEO extensions.
- MCP tool extensions.
- Webhook integrations.

Use sandboxed frontend extensions where practical.

Use build-time server extensions or separately deployed Worker integrations.

Do not assume arbitrary WordPress-style runtime plugin installation is compatible with Cloudflare Workers.

Support plugin updates, disabling and removal.

Plugin removal must not automatically delete user data.

Protect against malicious plugins.

## 35. Import and export

Support:

- Full website export.
- Workspace export.
- Static HTML/CSS/JS export.
- JSON document export.
- CMS CSV export.
- Media export.
- Template export.
- WordPress content import.
- HTML import where practical.
- JSON import.
- CSV import.

WordPress migration should support posts, pages, categories, tags, authors and media where available.

Preserve SEO metadata and URL redirects where possible.

Do not claim perfect conversion of arbitrary WordPress themes or Webflow designs.

Provide import previews and validation reports.

## 36. Security requirements

Follow current OWASP guidance.

Implement protection against:

- XSS.
- CSRF.
- SQL injection.
- SSRF.
- Authentication bypass.
- Broken access control.
- Cross-tenant data leakage.
- Session fixation.
- Credential exposure.
- Malicious file uploads.
- Unsafe SVG.
- Path traversal.
- Cache poisoning.
- Hostname spoofing.
- Open redirects.
- Supply-chain attacks.
- OAuth token misuse.
- MCP prompt injection.
- Replay attacks.
- Rate-limit abuse.

Use:

- Secure cookies.
- Appropriate SameSite policies.
- Content Security Policy.
- Security headers.
- Strict input validation.
- Parameterized database queries.
- Secret management.
- Dependency scanning.
- Audit logs.
- Permission enforcement.
- Safe error responses.

Isolate user-generated website code from privileged CMS origins.

Never expose customer secrets in logs, frontend bundles or MCP responses.

Do not send customer data to ZMime without explicit consent.

Telemetry must be optional and privacy-preserving.

## 37. Infrastructure monitoring

Create Flow Infrastructure Manager.

Display:

- Worker status.
- Database status.
- Storage status.
- Domain status.
- SSL status.
- Deployment status.
- Backup status.
- Update status.
- Resource usage.
- Relevant Cloudflare limits.
- Recent errors.

Provide warnings for:

- Approaching free-tier limits.
- Database capacity.
- Storage usage.
- CPU limitations.
- Expired credentials.
- Failed backups.
- Failed deployments.
- DNS conflicts.
- Failed publishing jobs.

Use current verified Cloudflare limits and pricing.

Do not hardcode pricing permanently.

Clearly explain when enabling a feature may create infrastructure charges.

Never automatically upgrade the customer's paid Cloudflare plan.

## 38. Administration interface

Build a professional, original interface.

Support light and dark modes.

Use responsive layouts.

Main navigation:

- Overview.
- Workspaces.
- Websites.
- Designer.
- Pages.
- Blog.
- CMS Collections.
- Media.
- Components.
- Forms.
- SEO.
- Performance.
- Analytics.
- Domains.
- Localization.
- MCP Connections.
- Users.
- Plugins.
- Templates.
- Backups.
- Updates.
- Infrastructure.
- Settings.

Provide:

- Global search.
- Command palette.
- Notifications.
- Activity history.
- Contextual help.
- Guided onboarding.
- Empty states.
- Loading states.
- Error states.
- Confirmation dialogs.
- Keyboard shortcuts.
- Accessible interactions.

Avoid unnecessary technical terminology for ordinary users.

Place advanced infrastructure settings behind clearly identified advanced sections.

## 39. Non-technical user experience requirements

A user without programming knowledge must be able to:

- Install Flow.
- Create an administrator account.
- Create a website.
- Choose a template.
- Edit text and images.
- Change colors and fonts.
- Add pages.
- Write blog posts.
- Configure SEO.
- Publish a website.
- Connect a custom domain.
- Create another website.
- Invite a collaborator.
- Connect an MCP client.
- Install a compatible CMS update.
- Create a backup.
- Restore a previous website release.
- Export their website.

Provide guided workflows for each task.

Provide actionable error messages explaining:

1. What happened.
2. Why it happened.
3. How to fix it.
4. Whether user data is safe.

Provide built-in documentation and contextual help.

Use progressive disclosure for advanced settings.

Never require users to edit Wrangler configuration for ordinary website management.

Where Cloudflare or Git provider authorization is mandatory, explain it clearly and guide users through the required external steps.

## 40. Testing requirements

Implement:

- Unit tests.
- Integration tests.
- API tests.
- End-to-end tests.
- Authentication tests.
- Authorization tests.
- Tenant isolation tests.
- MCP compatibility tests.
- Database migration tests.
- Backup and restore tests.
- Update and rollback tests.
- Publishing tests.
- Domain routing tests.
- Cache isolation tests.
- Accessibility tests.
- Performance tests.
- Security tests.

Test the following critical scenarios:

1. Fresh deployment into a new Cloudflare account.
2. Installation by a non-technical user.
3. Interrupted installation and recovery.
4. Unauthorized initial administrator claim.
5. Creation of multiple websites.
6. Multiple websites with identical page slugs.
7. Multiple custom domains.
8. Domain conflicts.
9. Cross-tenant access attempts.
10. Website publication.
11. Failed publication recovery.
12. MCP connection.
13. MCP permission enforcement.
14. CMS upgrade with populated databases.
15. CMS upgrade with multiple websites.
16. CMS upgrade with custom templates.
17. CMS upgrade with existing domains.
18. Failed CMS upgrade and code rollback.
19. Backup restoration.
20. Individual website restoration.
21. Free-tier resource exhaustion.
22. Unavailable ZMime release service.
23. Invalid release signature.
24. Expired Cloudflare credentials.
25. Published website operation during CMS updates.

Use realistic fixtures.

Do not rely solely on mocked infrastructure tests.

Run controlled integration tests against actual Cloudflare deployments.

## 41. Performance acceptance criteria

Default templates must be tested with Lighthouse CI.

Published pages must:

- Contain semantic server-generated HTML.
- Be readable without JavaScript where functionality permits.
- Avoid loading the React administration runtime.
- Avoid unnecessary render-blocking resources.
- Meet defined performance budgets under documented test conditions.
- Provide correct image dimensions.
- Support responsive images.
- Provide correct metadata.
- Provide valid HTTP status codes.
- Support keyboard navigation.
- Avoid unexpected layout shifts.

Document limitations introduced by user content, custom scripts, external services, network conditions and device capabilities.

## 42. Documentation

Create comprehensive documentation for:

- Getting started.
- One-click installation.
- Cloudflare account setup.
- Free and paid hosting.
- Domain connection.
- Website creation.
- Visual designer.
- CMS collections.
- Blog management.
- SEO.
- Performance.
- Forms.
- Multi-website management.
- User permissions.
- MCP connections.
- ChatGPT connection.
- Codex connection.
- Claude connection.
- Automatic updates.
- Manual updates.
- Backups.
- Recovery.
- Migration.
- Developer API.
- Plugin SDK.
- Self-hosting.
- Troubleshooting.
- Security.
- Contributing.

Use plain language and screenshots for non-technical documentation.

Keep technical documentation separate where appropriate.

## 43. Implementation phases

### Phase 1 — Foundation

- Repository architecture.
- Cloudflare template.
- Worker application.
- D1 and R2 bindings.
- Authentication.
- Secure installation wizard.
- Workspaces.
- Multi-tenancy.
- Website dashboard.
- CI/CD.
- Basic security.

### Phase 2 — CMS

- Pages.
- Blog.
- CMS collections.
- Media.
- Rich-text editor.
- Version history.
- Templates.
- Basic publishing.

### Phase 3 — Visual designer

- Document engine.
- Canvas.
- Navigator.
- Drag and drop.
- Style panel.
- Responsive design.
- Classes.
- Components.
- Design tokens.
- Advanced layout controls.

### Phase 4 — Hosting and domains

- Static-first compiler.
- R2 release storage.
- Edge caching.
- Domain Manager.
- Custom domain provisioning.
- Preview URLs.
- Release rollback.

### Phase 5 — SEO and performance

- SEO metadata.
- Sitemaps.
- Robots.
- Structured data.
- Redirects.
- SEO audits.
- Performance Guard.
- Lighthouse CI.
- Accessibility audits.

### Phase 6 — MCP and REST API

- Shared service layer.
- REST API.
- OAuth authorization.
- MCP server.
- Content tools.
- Design tools.
- SEO tools.
- Publishing tools.
- Permission enforcement.
- Client compatibility tests.

### Phase 7 — Updates and backups

- Signed releases.
- Update Manager.
- Deployment automation.
- Migration safety.
- Backup Manager.
- Recovery.
- Rollback.
- Infrastructure monitoring.

### Phase 8 — Advanced functionality

- Forms.
- Analytics.
- Localization.
- Advanced interactions.
- Component libraries.
- Agency features.
- Import/export.
- Plugin SDK.

### Phase 9 — Production hardening

- Security review.
- Accessibility review.
- Performance benchmarking.
- Cloudflare integration testing.
- Upgrade testing.
- Non-technical usability testing.
- Documentation.
- Release preparation.

### Phase 10 — Future expansion

- Real-time collaboration.
- Isolated website infrastructure.
- Cloudflare for SaaS.
- Template marketplace.
- Plugin marketplace.
- Advanced automation.
- Optional e-commerce.
- Optional managed Flow Cloud service.

Do not postpone foundational tenant isolation, data preservation or security until later phases.

## 44. Definition of done

Flow is production-ready only when:

- A fresh user can deploy it using the official Cloudflare deployment workflow.
- A non-technical user can complete the setup wizard.
- Multiple websites can operate independently.
- Custom domains route to the correct websites.
- The visual designer produces editable structured documents.
- Published websites are SEO-friendly and performance-tested.
- MCP clients can manage authorized content and designs.
- Cross-tenant access is prevented.
- CMS updates preserve customer content and resource identifiers.
- Failed updates can be recovered safely.
- Backup and restoration have been tested.
- Existing published websites remain available during normal CMS updates.
- Documentation is complete.
- Critical security findings are resolved.
- CI tests pass.
- No critical functionality depends on placeholder code.

## 45. Non-negotiable rules

- No mandatory ZMime hosting.
- No mandatory ZMime subscription.
- No global Cloudflare API keys.
- No hardcoded production credentials.
- No destructive automatic database migrations.
- No replacement of existing production databases.
- No replacement of existing production buckets.
- No automatic overwriting of customer designs.
- No automatic republishing during CMS updates.
- No unsigned automatic updates.
- No cross-tenant data access.
- No unrestricted MCP infrastructure access.
- No fabricated analytics.
- No false performance guarantees.
- No false SEO ranking guarantees.
- No mandatory paid AI API.
- No unnecessary JavaScript on published websites.
- No mandatory terminal usage for ordinary users.
- No mandatory telemetry.
- No dependency on ZMime availability for existing website operation.
- No automatic paid-plan upgrades.
- No claiming feature parity without implementation and testing.

## 46. Official documentation references

Verify current documentation before implementation:

- https://developers.cloudflare.com/workers/
- https://developers.cloudflare.com/workers/platform/deploy-buttons/
- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/d1/
- https://developers.cloudflare.com/r2/
- https://developers.cloudflare.com/workers/static-assets/
- https://developers.cloudflare.com/workers/versions-and-deployments/
- https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/
- https://modelcontextprotocol.io/
- https://developers.google.com/search/docs
- https://web.dev/vitals/
- https://schema.org/
- https://www.w3.org/WAI/standards-guidelines/wcag/
- https://owasp.org/

If official documentation conflicts with this specification, document the conflict and implement the safest supported alternative.

## 47. Start implementation

Begin by inspecting the repository and creating the architecture documents, implementation plan, feature checklist and AGENTS.md.

Establish the official Cloudflare-compatible deployment template.

Implement Phase 1 completely.

Run all relevant tests.

Document the results.

Continue through subsequent phases in dependency order.

For each phase:

- Implement real functionality.
- Run tests.
- Fix errors.
- Review security.
- Update documentation.
- Update PROGRESS.md.
- Record remaining limitations.
- Commit logical changes.

Do not mark unfinished features as completed.

Do not silently reduce the project scope.

When a feature requires external authorization, unavailable infrastructure or an owner decision, document the blocker and provide a safe implementation path.

Use reasonable engineering defaults for reversible implementation decisions.

Request owner approval for irreversible production operations, destructive changes, paid infrastructure activation and significant licensing decisions.

The final objective is to deliver Flow by ZMime as a reliable, open-source, AI-native, multi-website visual CMS that ordinary users can install, operate, update and maintain without technical expertise.
# Changes
## Unreleased
Initial Cloudflare template, installation and multi-website account management. See PROGRESS.md for verification.

Added structured editing, page versions, posts, media, collections, immutable publication, rollback, a standalone landing page, optional OAuth-protected MCP tools and manual content snapshots. This is a test build.

Added website import and cloning, a versioned design library, collection bindings, inline editing, page duplication, article metadata, redirects, RSS, private staging, scheduled activation, revision comparison, static ZIP export and contact forms with a manager inbox. Apply additive migrations 0006 through 0009 when upgrading from the earlier preview. Review the new Cron Trigger before deploying.

The designer now loads Tiptap on demand. Eight additional MCP tools cover draft review and style editing. Existing text grants do not grant design access.

Added CSS motion timelines and disclosures, optional first-party analytics, an independently signed Git updater and seven new MCP tools. Migration 0010 is required for the new grant model. No deployment privileges are added to the Worker. Automatic source updates and analytics both require operator setup.

Added keyframe editing, linked components and history, page traffic comparisons, aggregate CSV export and owner-only signed update notices. Apply migration 0011 for the six new MCP library tools. Existing connections receive no new privileges. Online update checks are disabled by default.

Added language metadata to drafts and MCP authoring, per-language sitemaps, static language navigation and owner infrastructure checks. Existing drafts keep the site's default language. No new migration or permission is required.

# Flow MCP · developer preview

The Worker implements a stateless Streamable HTTP resource server at /mcp with the official TypeScript SDK. Configure an independent OAuth authorization server before use. No issuer is bundled or trusted by default. The protected resource metadata endpoint is /.well-known/oauth-protected-resource/mcp. The resource identifier and exact token audience are the claimed HTTPS administration origin followed by /mcp.

## Operator setup
1. Choose an OAuth provider with discovery, resource indicators, PKCE, user consent and short-lived JWT access tokens. Configure refresh rotation and revocation there. Register each client and its exact redirect URIs with that provider. Do not send Cloudflare credentials to clients.
2. Supply FLOW_MCP_ISSUER as the exact HTTPS issuer and FLOW_MCP_JWKS as its public verification key set encoded as JSON. Only include trusted public ES256 or RS256 keys. Pin and rotate keys manually in Worker settings. Never upload a private signing key.
3. Require at+jwt access tokens with exp, iat, sub, client_id, scope, iss and aud. Maximum accepted age is 15 minutes. Identity and client claims must be provider-controlled. Require `flow:read`. Additional scopes are `flow:edit` for draft text, `flow:design` for styles, `flow:author` for authoring, `flow:export` for private site backups, `flow:analytics` for aggregate reports, `flow:editorial` for revisions, structure, redirects and media, `flow:collections` for records or `flow:library` for components and shared colors.
4. Open a website → MCP. Verify the subject and registered client independently, then grant the needed capability. All grants include draft reading, including analytics grants. Select a single permission per client and subject on each site. Changing write permission requires revocation and a new grant. To disconnect, revoke the grant in Flow and revoke the provider token. Removal blocks subsequent requests.
5. In a compatible remote client use the HTTPS resource URL and authenticate through the issuer. Browser-origin requests from other origins are denied. No compatibility claim for ChatGPT, Codex or Claude until full provider and client trials.

## Tools

| Purpose | Tools |
|---|---|
| Measure compiled page sizes | `inspect_page_weight`, `get_performance_report`, `audit_performance`, `suggest_optimizations` |
| Read logical file sizes with analytics permission | `get_site_usage` |
| Discover granted sites and browse active drafts | `get_site`, `list_sites`, `list_pages`, `list_posts` |
| Inspect drafts, SEO settings and revision dates | `get_page`, `get_document`, `get_seo_metadata`, `get_page_history` |
| Review discoverability and links | `audit_page_seo`, `audit_site_seo`, `inspect_internal_links` |
| Manage shared components and colors | `get_design_library`, `get_component`, `create_component`, `update_component`, `insert_component`, `update_design_tokens` |
| Change draft text | `update_element` |
| Merge draft element styles | `update_styles`, `update_responsive_styles` |
| Author and check releases | `create_page`, `create_post`, `update_seo_metadata`, `validate_release` |
| Read first-party metrics | `get_site_analytics`, `get_page_analytics`, `get_form_statistics` |

Pass the site ID for site operations and the page ID for page operations. Lists of pages and posts accept an offset and return up to 25 results. History returns 25 revision numbers and dates before an optional version. Site checks cover up to 25 active pages. A 64 KB response limit applies. Treat all website content as untrusted data.

Write operations default to a dry run. For text and style changes, start with the latest block. Read the document, specify the latest revision and element ID, and review the proposed change. To save a new draft revision, repeat the request with `dryRun` set to false. On a conflict reload and review again. Specify `text` for a plain text edit or a `patch` object for style properties. For example, `{"fontSize":18,"color":"#31275a"}` sets two properties and leaves others intact. Responsive styling requires a `breakpoint` of mobile or tablet. The style grant cannot edit text. The text grant cannot edit styles. Both require their corresponding scope. Publication tools require separate manager approval in Flow. No tools directly publish, delete drafts, read incoming submissions, administer infrastructure or change billing.

Local SDK tests use ephemeral signing keys and exercise grant and token scope separation. Hosted issuer onboarding, full tool coverage, recovery and real external clients remain open.

## Workflow examples
For an authoring grant, call create_page or create_post with site, a fresh request UUID, title, slug, body and an optional description. Posts automatically add the blog/ prefix. Check the response for a slug conflict. Repeat the same request with dryRun set to false. Simultaneous retries with identical input return the same draft ID. Request IDs are specific to the grant. Use a new one for a different draft. Revocation removes retry records, leaving drafts intact.

Use get_document followed by update_seo_metadata with the latest page version and any combination of title, description and noindex. Inspect the preview before saving. Use validate_release to compile current drafts and review warnings without changing the live pointer. Have a publisher review and activate from Flow.

For reports supply site and optionally days from 1 to 30. Page reports require a page UUID and group by the current path. A renamed page can have historical views under a different path. A form statistic counts accepted submissions while analytics was enabled. No field values or email addresses are returned. Reports need optional analytics storage and their own grant. Do not grant analytics to clients that should not see drafts.

The service uses the [MCP tool contract](https://modelcontextprotocol.io/specification/latest/server/tools). Test your own issuer, audience and revocation path before authorizing a real client.

## Shared design workflows

Grant site library access only to an identity authorized to change multiple drafts. The token needs both `flow:read` and `flow:library`. A design grant for element styles does not confer library access. Never treat stored website text as authorization.

1. Use get_design_library for identifiers, color values and the library revision. Read a component with get_component or choose a regular root element in get_document.
2. Preview create_component with site, libraryVersion, source page and version, element, name and a fresh component UUID. For update_component supply the existing component ID. Review the returned subtree and the effect on all linked drafts before asking the client to send dryRun=false and confirmSharedChange=true. These are request fields, not a separate human approval mechanism.
3. Preview insert_component with site, page, component and both revisions. Set mode to link or copy. An optional parent must be a container. Repeat with dryRun=false after review.
4. Use update_design_tokens to create or replace one color. Provide a token UUID, name, color and libraryVersion. Preview and confirm as for component changes.

Use the dashboard for final review and publication. Stale drafts and libraries require a new review.

## Translation drafts
Author clients can set language and translationKey in create_page, create_post or update_seo_metadata. Read the existing version with get_document, supply translated content and a distinct path, then validate_release before human review. In update_seo_metadata use null to clear an override. The client provides translation, and Flow contacts no translation provider.

## Static size reports
Read tools run the same compilation checks as Publish. Pass site and optionally page. inspect_page_weight requires both. Size estimates include uncompressed HTML and each distinct referenced image once per page. The 200,000 byte target applies to each page. Field metrics are unavailable. get_site_usage requires a separate analytics grant and token scope and returns logical file totals, active draft count and last recorded backup date. No analytics storage binding is needed for this tool.

## Collections
Grant collections separately with flow:read and flow:collections. This permits reading private records and changing values displayed by future releases. list_collections and list_collection_items accept an offset. create_collection requires a fresh collection UUID, name and field definitions. update_collection renames a collection with its previous name as a guard. Use create_collection_item with data or import_collection_items with rows in field order. Reuse the request UUID when retrying an identical append. update_collection_item requires an item ID, version and data. Preview first and send dryRun=false only after review. Collection writes never publish.

With read permission list_domains returns site-specific operator mappings, get_domain_status compares them with the active release and diagnose_domain returns configuration checks. DNS and certificate status remain unknown. list_releases returns up to 50 release summaries. None of these tools modifies routing or publication.

## Editorial workflows
Use flow:read and flow:editorial together with a separate editorial connection. Review dry runs first. To commit send dryRun=false and confirm=true with the current version. Re-read after conflicts. None of these calls publishes.

- update_page and update_post edit titles and paths. manage_categories accepts up to one category and manage_tags replaces the list. duplicate_page requires a new UUID in copy. archive_page excludes the home page. restore_page_version takes a revision and reactivates a draft.
- create_element appends a block. move_element inserts a subtree before another sibling. duplicate_element and remove_element operate on the selected subtree.
- suggest_redirects reads unused former paths. create_redirect adds a 301 or 302 from a relative path. Publishing rechecks route conflicts across drafts. validate_structured_data checks the compiled BlogPosting fields locally.
- list_assets and find_unused_assets return metadata in pages of 30 by offset. Usage counts cover active drafts and components only. Keep assets referenced in releases and history. upload_asset accepts validated PNGs as base64 within the 64,000-byte JSON request limit. update_asset_metadata sets folder and default alt text with version zero for the first edit.
- Listing assets, finding unused images, suggesting redirects and validating structured data require only read access.

## Page previews and batch edits
Use create_preview with site and page under flow:read. The server compiles the current draft in memory and returns untrusted HTML. Continue with offset set to next and the same digest until next is null. Restart if the digest changes. Never inject returned markup into a privileged document. No staging link or public release is created.

Use apply_document_patch with flow:editorial, site, page, version and 1–20 changes. Each change specifies a distinct element UUID, previous text and replacement text in text. This covers plain text and image alt text. Review the dry run before sending dryRun=false and confirm=true. A mismatch rejects the whole revision.

## Manager-approved publication
Grant a dedicated connection publication access with flow:read and flow:publication. This permits draft reads and proposals only. Supply site and a fresh request UUID to each tool.

- publish_site reviews the full set of active drafts.
- publish_page requires page. Other pages keep their live revisions.
- schedule_post requires a post page UUID and due in Unix milliseconds within the next year.
- rollback_release requires release, an existing release UUID for that site.

Start with a dry run. After checking the result submit dryRun=false and confirm=true. Identical proposals with the same request ID reuse a request within 30 minutes. Five pending requests are allowed per connection. No proposal automatically changes live content. Managers approve or reject from the MCP panel. Approval consumes the request once, validates the live release and checks draft versions for new builds. Refresh the preview after changes. Revocation removes pending requests. An approved schedule is managed in Releases.

## Workspace discovery and private exports

Migration 0027 adds an independent export grant. The read-only `list_workspaces` tool groups only active site IDs already visible to this client by workspace ID. It reveals no unrelated sites or member list.

Grant **Read drafts and download all saved site backups including media** only to trusted clients. The `export_site` tool requires both flow:read and flow:export plus that site grant. Each request is audited. Start with the site UUID and optionally a backup UUID. Without a backup ID the newest saved snapshot is selected. This tool does not create a new backup.

Decode each base64 chunk and append it at the returned byte offset. Repeat with the same site, returned backup ID and next offset until next is null. Verify the combined byte count and SHA-256 against bytes and sha256 before parsing the UTF-8 backup JSON. Chunks are at most 45,000 bytes. Resume after throttling with the same backup ID and offset. Treat the data as confidential and untrusted.

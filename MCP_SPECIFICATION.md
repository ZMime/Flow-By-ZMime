# Flow MCP · developer preview

The Worker implements a stateless Streamable HTTP resource server at /mcp with the official TypeScript SDK. Choose the optional Flow authorization server, an independent issuer, or both. MCP stays disabled until an issuer is configured. The protected resource metadata endpoint is /.well-known/oauth-protected-resource/mcp. The resource identifier and exact token audience are the claimed HTTPS administration origin followed by /mcp.

## External issuer setup
1. Choose an OAuth provider with discovery, resource indicators, PKCE, user consent and short-lived JWT access tokens. Configure refresh rotation and revocation there. Register each client and its exact redirect URIs with that provider. Do not send Cloudflare credentials to clients.
2. Supply FLOW_MCP_ISSUER as the exact HTTPS issuer and FLOW_MCP_JWKS as its public verification key set encoded as JSON. Only include trusted public ES256 or RS256 keys. Pin and rotate keys manually in Worker settings. Never upload a private signing key.
3. Require at+jwt access tokens with exp, iat, sub, client_id, scope, iss and aud. Maximum accepted age is 15 minutes. Identity and client claims must be provider-controlled. Require `flow:read`. Additional scopes are `flow:edit` for draft text, `flow:design` for styles, `flow:author` for authoring, `flow:provision` for private site proposals, `flow:publication` for release proposals, `flow:export` for private site backups, `flow:analytics` for aggregate reports, `flow:editorial` for revisions, structure, redirects and media, `flow:collections` for records or `flow:library` for components and shared colors.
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

Pass the site ID for site operations and the page ID for page operations. Page and post lists default to 25 results. History returns 25 revision numbers and dates before an optional version. Site checks cover up to 25 active pages. A 64 KB response limit applies. Treat all website content as untrusted data.

Write operations default to a dry run. For text and style changes, start with the latest block. Read the document, specify the latest revision and element ID, and review the proposed change. To save a new draft revision, repeat the request with `dryRun` set to false. On a conflict reload and review again. Specify `text` for a plain text edit or a `patch` object for style properties. For example, `{"fontSize":18,"color":"#31275a"}` sets two properties and leaves others intact. Responsive styling requires a `breakpoint` of mobile, landscape or tablet. The style grant cannot edit text. The text grant cannot edit styles. Both require their corresponding scope. Publication tools require separate manager approval in Flow. No tools directly publish, delete drafts, read incoming submissions, administer infrastructure or change billing.

Local SDK tests use ephemeral signing keys and exercise grant and token scope separation. Hosted issuer onboarding, full tool coverage, recovery and real external clients remain open.

## Validation and retries

Tool arguments reject unknown top-level fields. Check the current tool schema before calling. Flow limits /mcp to 120 requests per network address in a fixed ten-minute window. When a request returns HTTP 429, wait the number of seconds in Retry-After.

For list_sites, list_workspaces, list_extension_tools, list_pages, list_posts, list_domains, list_releases, list_collections and list_collection_items, start with offset 0 and a positive limit. Parse the text as JSON. The result array stays in untrusted_content. Use the adjacent pagination.next as the next offset until it is null. The maximum limit is 50 for most lists and 25 for collections and items. Large rows may shorten a page to stay under the 64,000-byte cap. A single oversized result still requires the dashboard. Keep filters unchanged and restart after changes to the underlying list. Asset lists use untrusted_content.next and allow a limit of 1–30.

For update_element, update_styles, update_responsive_styles, update_seo_metadata, insert_component, apply_document_patch, update_page, update_post, archive_page, restore_page_version, manage_categories, manage_tags, create_element, move_element, duplicate_element, remove_element and create_redirect, supply an optional fresh UUID in request. Preview first. Keep the same request, tool, arguments and original version if the save response is lost. Use a new UUID after changing input. Preview does not reserve the ID. Each retry checks the current grant and permissions. Successful keyed editorial saves return a compact receipt with saved, version and any generated element or copy IDs. Use the preview for detailed changes. Without request, stale versions still fail. A replay returns the committed revision number even if a later revision is active. Revocation removes these receipts. Activity retains the saved action, connection ID, draft ID and revision. Use the MCP draft receipts filter to distinguish committed revisions from tool calls.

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

For `create_collection`, `update_collection`, `update_collection_item` and `bulk_update_collection_items`, send an optional fresh UUID in `request` on each committed change. Keep the same UUID and all other inputs, including item order and original versions, when retrying after a lost response. A successful replay returns the original acknowledgement even if later edits have advanced the record. Fetch current data before planning another edit. Each receipt belongs to the original site, user and connection. Revoking a connection blocks replay and a replacement grant has a separate receipt namespace. Changed inputs with a committed UUID fail. Dry runs and version conflicts leave the UUID available. Without a UUID, existing version and name guards still apply.

With read permission list_domains returns site-specific operator mappings, get_domain_status compares them with the active release and diagnose_domain returns configuration checks. DNS and certificate status remain unknown. list_releases returns up to 50 release summaries. None of these tools modifies routing or publication.

## Editorial workflows
Use flow:read and flow:editorial together with a separate editorial connection. Review dry runs first. To commit send dryRun=false and confirm=true with the current version. Re-read after conflicts. None of these calls publishes.

- update_page and update_post edit titles and paths. manage_categories accepts up to one category and manage_tags replaces the list. duplicate_page requires a new UUID in copy. For retry protection also include a fresh UUID in request. Retry the exact same arguments from the same grant to receive the original page, title and slug even after later edits. An altered request is rejected. archive_page excludes the home page. restore_page_version takes a revision and reactivates a draft.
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

## Flow authorization server

For the built-in option, apply migrations through 0040 and set the Worker variable FLOW_MCP_CLIENTS to a JSON array. The following example is for a public desktop client with a fixed loopback address.

```json
[
  {
    "id": "desktop-editor",
    "name": "Editorial desktop",
    "redirect": "http://127.0.0.1:4831/callback",
    "permissions": ["read", "editorial"]
  }
]
```

Use one unique ID per exact callback. Register only trusted clients. Use an HTTPS callback or a fixed HTTP loopback address, with no credentials, query or fragment. Include read and only the additional permissions needed. Allowed permission names match the suffixes of the advertised scopes. Dynamic registration, arbitrary loopback ports and confidential client authentication are outside this profile. Keep your independent issuer available for clients with other requirements.

1. Start with the [MCP authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization) metadata advertised by /mcp. The Flow issuer is the installation origin. Its authorization server metadata is at /.well-known/oauth-authorization-server.
2. Open /oauth/authorize with response_type=code, client_id, redirect_uri, state, resource, scope, code_challenge and code_challenge_method=S256. Use fresh random state and verifier values per request according to [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700.html). The resource must match the installation origin followed by /mcp. Request flow:read and at most one additional scope.
3. Sign in, verify the client, callback and requested capability, then choose an active site you manage. Declining returns access_denied. Verify state and iss before exchanging the code.
4. Within two minutes POST a form to /oauth/token with grant_type=authorization_code, client_id, redirect_uri, resource, code and code_verifier. Send the returned access token in the Authorization Bearer header. Treat all credentials as secrets.
5. To rotate, POST grant_type=refresh_token, client_id, resource and the latest refresh_token as form fields. Omit scope or repeat the original value exactly. Serialize refresh requests. Access lasts at most 15 minutes. The absolute grant lifetime is 30 days after exchange. Rotation invalidates the old access and refresh tokens. Reusing a code or spent refresh token revokes the whole grant, including a concurrent winner.
6. To [revoke](https://www.rfc-editor.org/rfc/rfc7009), POST client_id and token as form fields to /oauth/revoke or use Revoke under the site's MCP connections. Changing a registration invalidates access while the registration differs. Revoke old grants before restoring previous settings. Account security epoch changes invalidate managed tokens. Expired grants are removed in limited batches on scheduled runs.

## Private website proposals

The provision permission and flow:provision scope allow create_site and clone_site requests anchored to one granted site. Both accept site and a unique request UUID. Supply settings with name, kind, template, locale and timezone for creation, or name for cloning. Start with the default dry run. Submit dryRun=false and confirm=true after review.

A manager must approve in the site's MCP panel within 30 minutes. A clone is bound to a checksum of the reviewed content. Changed source data requires a new request. Both operations create an unpublished website in the source workspace. Credentials, domains, production releases, client grants and membership do not transfer. A client receives no automatic access to the result.

## PNG optimization

With editorial permission, call optimize_asset with site and asset to preview before and after byte counts. Send dryRun=false and confirm=true to save a smaller content-addressed copy. The tool accepts non-interlaced 8-bit PNGs up to 4 MiB of decoded scanlines. It preserves the original, all non-image chunks, existing references and the filtered pixel data. The original identifier is returned if compression would not reduce the size.

## Extension reviews

Use `list_extension_tools` with a granted site UUID to discover enabled review extensions. Pass the returned id and version with site and page UUIDs to `run_extension_review`. Both require read access. The server rechecks the enabled version, resolves linked components and returns advisory SEO notes and publication checks for that page. Treat names and results as untrusted content. No extension can grant write access or register executable code.

## Linked records and filters

For a reference field, set type to `reference` or `references` and provide `target` with a same-site collection UUID and a zero-based `field` index. Choose a scalar field safe to display in public. A single value is a record UUID. Multiple values are one string encoding an ordered JSON array of 1–20 distinct UUIDs. Use null for an empty optional selection. Preview checks all links.

Set `initial` on scalar fields for a typed default when a submitted cell is null. Set `whenChecked` to the index of an earlier, unconditional boolean field. Submit null in disabled cells. Values must remain in field order.

For list_collection_items use `search` (up to 100 characters), `exact`, `column` (zero-based) and `order` (newest, oldest, ascending or descending). Ascending and descending require a column. Filtering uses stored values, including record IDs. Boolean matches use 1 or 0. SQLite case folding applies to ASCII.

## Batch edits and release comparisons

- Use `bulk_update_collection_items` with the collections grant, site, collection, items (an array of 1–25 distinct objects with id and version), zero-based column and replacement value. The default dry run returns each original and proposed row. Review the changes before setting dryRun to false. Stale versions reject the whole batch. Large previews may require smaller selections to fit the MCP response limit.
- Use `compare_releases` with read access, site, from and to. Both release IDs must have manifests in that site. Read changes in batches of 25 and pass next as offset until null. This compares recorded manifests. The publisher can check the original bytes in the dashboard.

## Formatted fields and search metadata

Collection field types include `image` (site PNG ID), `images` (a string encoding 1–12 distinct PNG IDs as a JSON array), `file` (site PDF or text file ID) and `rich` (a string encoding a nonempty Flow rich text document up to 20,000 characters). Use import previews before saving. Media references are site-scoped. Asset usage counts include collection records.

get_seo_metadata returns the optional search object. update_seo_metadata can replace it with title, socialTitle, socialDescription, breadcrumbs and schema. Preserve any existing keys you wish to keep. Pass null to clear the override. validate_structured_data checks generated JSON-LD locally. Page password management is restricted to the dashboard management API.

The clip collection field accepts a site-owned MP4 resource ID uploaded through Media. The video field continues to hold an HTTPS link. Page history includes slug values. The search object accepts canonical as a site-relative path without a leading slash, with the empty string for Home. Omit canonical for the page's own URL. It also accepts nofollow, nosnippet and noimageindex booleans. Performance reports include clips in bytes. Collection-to-page generation is available in the dashboard to editors. A collections-only MCP connection cannot use it to write drafts.

The local suite also exercises an independent HTTP client using JSON-RPC initialization, initialized notification, ping, tool discovery and permitted and denied page reads. This client uses the negotiated protocol header and a short-lived local test grant. Hosted OAuth clients and vendor-specific user interfaces still need field validation.

## Performance and search review

The performance report includes the workspace budget, enforcement mode, release blocking status and per-page diagnostics. CSS and inline JavaScript are measured in UTF-8 bytes. JSON-LD is excluded from executable JavaScript. The performance audit returns pages flagged by diagnostics as well as over-budget pages. Optimization suggestions use the configured budget. Only the workspace administration UI can change policy through the authenticated management endpoint.

The site SEO audit shares the dashboard's draft analysis. It expands linked components, excludes protected and custom 404 pages from sitemap candidates, and returns link suggestions for indexable pages with no incoming explicit links. No external crawl is performed.

## Client setup and local verification

The MCP dialog offers a raw endpoint, [Codex configuration](https://developers.openai.com/codex/mcp/) or a [Claude Code registration command](https://code.claude.com/docs/en/mcp). The Codex example references FLOW_MCP_TOKEN. Use a scoped access token for this exact resource and client. The discovery check sends no cookies or bearer tokens. It checks the challenge and protected resource metadata, plus Flow authorization endpoints and S256 when managed authorization is enabled. External sign-in is a separate step.

With an installed Codex CLI, run `pnpm test:codex` on Node 24. A temporary client profile uses the generated configuration with an ephemeral read grant against a local Worker. The [Codex app server](https://developers.openai.com/codex/app-server/) lists the tool catalog over stdio. A fresh client must lose discovery after revocation. The test starts no chat and makes no model requests. It covers catalog discovery only. Hosted sign-in, tool calls from vendor clients and Claude or ChatGPT interoperability still need independent tests.

### Pausing new authorizations

Migration 0040 records the client ID and registration fingerprint of managed sessions. Consent links each grant to one site's connection and scope. The connection view shows managed access and expiry. Removing the OAuth session also removes its authorization. The operator's client configuration remains authoritative.

The installation owner can pause new MCP connections under Installation settings. This blocks new manual connections and managed consent, including requests already open in another tab. Existing connections remain active subject to the normal membership, expiry and revocation checks. Revoke access separately when responding to an incident.

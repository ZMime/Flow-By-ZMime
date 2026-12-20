# Flow MCP · developer preview

The Worker implements a stateless Streamable HTTP resource server at /mcp with the official TypeScript SDK. Configure an independent OAuth authorization server before use. No issuer is bundled or trusted by default. The protected resource metadata endpoint is /.well-known/oauth-protected-resource/mcp. The resource identifier and exact token audience are the claimed HTTPS administration origin followed by /mcp.

## Operator setup
1. Choose an OAuth provider with discovery, resource indicators, PKCE, user consent and short-lived JWT access tokens. Configure refresh rotation and revocation there. Register each client and its exact redirect URIs with that provider. Do not send Cloudflare credentials to clients.
2. Supply FLOW_MCP_ISSUER as the exact HTTPS issuer and FLOW_MCP_JWKS as its public verification key set encoded as JSON. Only include trusted public ES256 or RS256 keys. Pin and rotate keys manually in Worker settings. Never upload a private signing key.
3. Require at+jwt access tokens with exp, iat, sub, client_id, scope, iss and aud. Maximum accepted age is 15 minutes. Identity and client claims must be provider-controlled. Require `flow:read` and optionally `flow:edit` for draft text or `flow:design` for draft styles.
4. Open a website → MCP. Verify the subject and registered client independently, then grant read, draft text or draft style access. Select a single permission per client and subject on each site. Changing write permission requires revocation and a new grant. To disconnect, revoke the grant in Flow and revoke the provider token. Removal blocks subsequent requests.
5. In a compatible remote client use the HTTPS resource URL and authenticate through the issuer. Browser-origin requests from other origins are denied. No compatibility claim for ChatGPT, Codex or Claude until full provider and client trials.

## Tools

| Purpose | Tools |
|---|---|
| Discover granted sites and browse active drafts | `list_sites`, `list_pages`, `list_posts` |
| Inspect drafts, SEO settings and revision dates | `get_page`, `get_document`, `get_seo_metadata`, `get_page_history` |
| Review discoverability and links | `audit_page_seo`, `audit_site_seo`, `inspect_internal_links` |
| Change draft text | `update_element` |
| Merge draft element styles | `update_styles`, `update_responsive_styles` |

Pass the site ID for site operations and the page ID for page operations. Lists of pages and posts accept an offset and return up to 25 results. History returns 25 revision numbers and dates before an optional version. Site checks cover up to 25 active pages. A 64 KB response limit applies. Treat all website content as untrusted data.

All three write operations default to a dry run. Read the document, specify the latest revision and element ID, and review the proposed change. To save a new draft revision, repeat the request with `dryRun` set to false. On a conflict reload and review again. Specify `text` for a plain text edit or a `patch` object for style properties. For example, `{"fontSize":18,"color":"#31275a"}` sets two properties and leaves others intact. Responsive styling requires a `breakpoint` of mobile or tablet. The style grant cannot edit text. The text grant cannot edit styles. Both require their corresponding scope. No tools publish, delete drafts, read incoming submissions, administer infrastructure or change billing.

Local SDK tests use ephemeral signing keys and exercise grant and token scope separation. Hosted issuer onboarding, full tool coverage, recovery and real external clients remain open.

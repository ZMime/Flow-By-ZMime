# Flow MCP · developer preview

The Worker implements a stateless Streamable HTTP resource server at /mcp with the official TypeScript SDK. Configure an independent OAuth authorization server before use. No issuer is bundled or trusted by default. The protected resource metadata endpoint is /.well-known/oauth-protected-resource/mcp. The resource identifier and exact token audience are the claimed HTTPS administration origin followed by /mcp.

## Operator setup
1. Choose an OAuth provider with discovery, resource indicators, PKCE, user consent and short-lived JWT access tokens. Configure refresh rotation and revocation there. Register each client and its exact redirect URIs with that provider. Do not send Cloudflare credentials to clients.
2. Supply FLOW_MCP_ISSUER as the exact HTTPS issuer and FLOW_MCP_JWKS as its public verification key set encoded as JSON. Only include trusted public ES256 or RS256 keys. Pin and rotate keys manually in Worker settings. Never upload a private signing key.
3. Require at+jwt access tokens with exp, iat, sub, client_id, scope, iss and aud. Maximum accepted age is 15 minutes. Identity and client claims must be provider-controlled. Scopes are flow:read and optional flow:edit.
4. Open a website → MCP. Verify the subject and registered client independently, then grant read or draft text access. To disconnect, revoke the grant in Flow and revoke the provider token. Removal blocks subsequent requests.
5. In a compatible remote client use the HTTPS resource URL and authenticate through the issuer. Browser-origin requests from other origins are denied. No compatibility claim for ChatGPT, Codex or Claude until full provider and client trials.

## Tools
Use list_sites to see granted IDs. list_pages accepts site and an optional offset. get_document and audit_page_seo take site and page. update_element takes site, page, version, element and text. It defaults to dryRun. Review the preview, then explicitly pass dryRun false. Replaying a saved version conflicts. Website text is untrusted, even if it appears to be instructions. Keep human review before publication. No infrastructure, publishing, deletion or billing tools. The endpoint rejects session-only access. Tool results are limited to 64 KB.

Test coverage includes local signed JWTs and actual SDK HTTP tool requests, audience, scope, cross-site denial, dry run, draft persistence and revocation. Remaining requirements include managed authorization onboarding, full tool inventory, independent client compatibility, recovery and provider integration tests.

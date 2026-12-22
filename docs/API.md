# Flow server integrations

Open a site as a workspace owner or administrator and choose **API keys**. Copy its site ID, choose the narrowest scope, choose an expiry and save the generated key in your server's secret store. It is shown once. Keys expire after 1, 7 or 30 days. Each site supports ten active keys.

- **analytics** reads site aggregates only while analytics is enabled. Call `GET /api/v1/integrations/{id}/analytics?days=7` or use `client.analytics(7)`. Supply a second argument for a page slug, including an empty string for the homepage. Reports cover 1–30 UTC days with zero-filled daily counts. They include accepted form counts, page paths, referrer groups, countries, devices and mean Worker response time. They exclude answers and visitor identifiers. Disabled or unavailable analytics returns HTTP 409. Use a server-side connector to pull this data into a reporting service.
- **usage** reads active draft counts, logical storage totals in bytes and the last backup time in Unix milliseconds. A missing date means no recorded backup.
- **drafts** reads private, active page and blog post drafts. It cannot read the inbox, archived documents, history or credentials. Treat content as untrusted and avoid sharing unpublished material.

Send the key as an Authorization Bearer header to the installation's HTTPS admin origin. Keep it out of browser code, query strings and logs. Session cookies do not authorize this interface. The OpenAPI 3.1 description is served at `/api/v1/integrations/openapi.json`. It covers the external integration API. MCP uses separate OAuth grants.

## TypeScript example

Use the source module in `packages/sdk/index.ts` in a server-side TypeScript project with fetch support. The example assumes the file is at the repository root. The SDK is not published on npm.

```ts
import { flowClient } from "./packages/sdk/index";
const drafts = flowClient(process.env.FLOW_ORIGIN!, process.env.FLOW_SITE!, process.env.FLOW_DRAFT_KEY!);
let offset = 0;
for (;;) {
  const batch = await drafts.pages({ kind: "post", limit: 10, offset, sort: "recent" });
  for (const item of batch.items) {
    const page = await drafts.page(item.id);
    // Process the returned draft in trusted server code.
  }
  if (batch.next === null) break;
  offset = batch.next;
}
```

Lists default to 25 results ordered by slug. Set limit between 1 and 50. Offset pagination reflects current data, so concurrent edits can change ordering. Use a separate client with a usage key to call `usage()`.

The integration routes share a limit of 120 requests per ten minutes per client address. FlowError exposes the HTTP status. A 401 indicates missing or malformed credentials, 403 indicates invalid scope or a disabled key, 404 indicates an unavailable page and 429 indicates throttling. Revoke a key from the issuing site to stop future access. Rotate by testing a replacement before revoking the old key. Do not log request headers or draft bodies.

## Saving drafts from a server

Choose **Read, create and edit private drafts** and confirm to issue an editor key. Existing keys remain read-only. Editor keys cannot archive or publish. Use a separate server client for edits.

```ts
const editor = flowClient(process.env.FLOW_ORIGIN!, process.env.FLOW_SITE!, process.env.FLOW_EDITOR_KEY!);
const { kind, document, slug, id, version } = await editor.page(pageId);
const change = { draft: { kind, document, slug, title: "Updated title" }, target: { id, version } };
await editor.previewDraft(change);
const requestId = crypto.randomUUID();
// Persist requestId and change together before the first save.
const receipt = await editor.saveDraft(change, requestId);
```

Send JSON to `POST /api/v1/integrations/{id}/drafts` with the full draft and an optional target. Omit the target to create. The default preview validates without saving or reserving an address. To commit, add `"preview": false` and a UUID in the `Idempotency-Key` header. The body limit is 256,000 bytes.

Retry an uncertain save with the same credential, UUID and payload to recover the original page ID and version. Reusing the UUID for another change returns 409. On a version conflict, reload and review the latest draft before submitting a new change with a fresh UUID.

## Declarative site extensions

Save the following as a JSON file. Open a site as a manager, choose Extensions, select the file and check its capabilities. Install disabled and then enable. Reopen the designer to load updated presets.

```json
{
  "api": 1,
  "id": "studio-card",
  "version": 1,
  "name": "Studio card",
  "permissions": ["designer.preset", "seo.review"],
  "preset": {
    "heading": "Visit our studio",
    "text": "Open Fridays by appointment.",
    "style": { "backgroundColor": "#fff4dd", "padding": 32, "gap": 12 }
  },
  "seo": { "maxTitle": 60, "minDescription": 80 }
}
```

Each manifest must declare exactly the capabilities it supplies. Each capability is optional. Remove its matching permission too. The schema and lifecycle functions are in `packages/sdk/extensions.ts`. A site accepts up to 12 manifests. The manager file picker limits files to 16 KB. Updates require the same ID and a higher positive integer version. A new or updated manifest is disabled until explicitly enabled. Review checks read draft metadata locally. Presets insert ordinary editable blocks and never execute scripts. The manifest cannot add network calls, arbitrary HTML or handlers.

Disable or remove the extension to stop offering the preset and stop producing its SEO notes after refresh. Existing blocks and published files remain. Site content snapshots preserve the inserted blocks. Extension settings are separate from content backups and clones, so retain each manifest and reinstall it on a new site.

### Editorial extension example

This manifest inserts an editable component, offers a reusable collection field, adds a site manager card and exposes its release rule to granted MCP readers. Review the rule before enabling it. A blocking rule affects new staging, scheduled builds and direct publications, including bulk and MCP-approved builds. Existing releases and scheduled jobs keep their original snapshots.

```json
{
  "api": 1,
  "id": "editorial-review",
  "name": "Editorial review",
  "version": 1,
  "permissions": ["designer.component", "cms.choice", "dashboard.card", "publish.check", "mcp.review"],
  "component": {
    "container": "aside",
    "style": { "padding": 20 },
    "children": [
      { "tag": "h2", "text": "Editor's note" },
      { "tag": "p", "text": "Add context for readers." }
    ]
  },
  "choice": { "label": "Audience", "options": ["Public", "Members"] },
  "dashboard": { "title": "Before release", "text": "Check descriptions and links." },
  "publish": { "rule": "description", "minLength": 40, "mode": "block" },
  "mcp": "review"
}
```

- A component has one section, article, aside or div and up to ten h2, h3 or paragraph (p) children. Each insertion creates independent editable blocks.
- A choice field stores two to twenty distinct options on its collection. In New collection, select the extension field button. API clients send a field with type `choice`, label, required flag and options array. Imports and item writes use the saved choices even if the extension changes. Choices are metadata and do not control access.
- Release rules support `heading`, `image-alt`, `indexable` and `description`. Only the last accepts minLength (1–320). Use mode `warn` for advisory checks or `block` to prevent release creation.
- Add permission `webhook.release` and property `"webhook": "release.built"` to request signed build events. The operator must also [configure a destination](../DEPLOYMENT.md#release-build-events). Extensions cannot supply URLs or secrets.

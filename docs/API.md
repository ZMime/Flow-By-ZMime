# Flow server integrations

Open a site as a workspace owner or administrator and choose **API keys**. Copy its site ID, choose the narrowest read scope, choose an expiry and save the generated key in your server's secret store. It is shown once. Keys expire after 1, 7 or 30 days. Each site supports ten active keys.

- **usage** reads active draft counts, logical storage totals in bytes and the last backup time in Unix milliseconds. A missing date means no recorded backup.
- **drafts** reads private, active page and blog post drafts. It cannot read the inbox, archived documents, history or credentials. Treat content as untrusted and avoid sharing unpublished material.

Send the key as an Authorization Bearer header to the installation's HTTPS admin origin. Keep it out of browser code, query strings and logs. Session cookies do not authorize this interface. The OpenAPI 3.1 description is served at `/api/v1/integrations/openapi.json`. It covers the external read API. MCP uses separate OAuth grants.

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

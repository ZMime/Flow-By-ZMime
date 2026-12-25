# Flow by ZMime

Design visually. Manage conversationally. Publish globally.

Development preview of a customer-hosted CMS. Read [progress](PROGRESS.md) for tested capabilities and remaining gates. Use the following link for a fresh test deployment. Cloudflare provisioning remains unverified.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/Flow-By-ZMime)

## Try locally
Use Node 24, pnpm 9.15.2 and tar. If working from the source download, copy config/wrangler.template to wrangler.jsonc first. Run `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm dev`. Open http://127.0.0.1:8787/ and use the local setup key shown in the terminal or stored in .dev.vars. Keep the same address between sessions. Restart dev to rebuild browser code. Your local data stays in .wrangler/state.

See [installation](DEPLOYMENT.md), [safety](SECURITY.md), [contributing](CONTRIBUTING.md), [test instructions](TESTING.md) and [architecture](ARCHITECTURE.md). The complete project specification describes the intended product.

Licensed under [AGPL-3.0-or-later](LICENSE). Modified network deployments must offer corresponding source. Review the source archive before distribution.

## Two different deployments

- **CMS** uses the root Worker project, D1 and R2. Open the assigned Worker URL to set up the administrator.
- **Marketing website** uses only [landing/index.html](landing/index.html). Serve the landing folder as a separate static site for flow.zmime.com.

[Installation and hosting guide](DEPLOYMENT.md) · [Using Flow](docs/GUIDE.md)

![Visual designer](docs/designer.png)

See [the scoped API and TypeScript SDK](docs/API.md) for server integrations.

See [authenticator setup](DEPLOYMENT.md#optional-authenticator-app-sign-in) before enabling two-factor sign-in. An older Worker will not enforce this feature.

### Preview boundaries

- [Connected editing](MCP_SPECIFICATION.md) supports Flow-managed authorization and independent OAuth providers. The MCP tools cover draft creation, SEO, text, responsive styles, release validation and optional aggregate reports. Authoring, shared library editing and analytics require separate grants.
- Site snapshots import or clone into a private website. Submissions stay on the original site. Keep independent D1 and R2 backups.
- Review saved drafts, stage a release privately or schedule activation. Scheduled publishing uses a five-minute Cron Trigger. Static ZIP downloads link to live forms.
- For an existing preview, preserve all bindings and apply migrations through 0040. Rehearse the new catalog backfill on a populated copy before upgrading. See the [upgrade notes](DEPLOYMENT.md).
- [Installation settings](docs/GUIDE.md#manage-installation-access-and-activity) let owners post dashboard notices and pause new invitations or MCP connections. [Offline tools](PERFORMANCE_BUDGETS.md#preparing-optional-static-assets-locally) can subset fonts and compress static exports.
- Custom domains require manual operator configuration. Full design systems and additional OAuth client profiles remain on the [backlog](docs/INVENTORY.md).
- [Signed updates](UPDATE_POLICY.md) use an independent Git checkout and pinned release key. No release keys are bundled. Owners can verify notices offline or opt in to network checks in [Worker settings](DEPLOYMENT.md). [Analytics](DEPLOYMENT.md#optional-analytics) requires an opt-in storage binding and a per-site switch.

See the [guide](docs/GUIDE.md) for form instructions and publisher customization of static exports.

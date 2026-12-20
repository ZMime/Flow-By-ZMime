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

### Preview boundaries

- [Connected editing](MCP_SPECIFICATION.md) requires your own OAuth provider. Five MCP tools cover draft reading, SEO checks and text changes.
- Site snapshots restore into a new unpublished copy. Keep independent D1 and R2 backups.
- Custom domains require manual operator configuration. Signed automated updates, full design systems and managed OAuth onboarding remain on the [backlog](docs/INVENTORY.md).

# Flow by ZMime

Design visually. Manage conversationally. Publish globally.

Development preview of a customer-hosted CMS. Read [progress](PROGRESS.md) for tested capabilities and remaining gates. The following is the proposed installation link. It requires the public ZMime/flow repository and fresh-account testing before use.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/ZMime/flow)

## Try locally
Use Node 24, pnpm 9.15.2 and tar. If working from the source download, copy config/wrangler.template to wrangler.jsonc first. Run `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm dev`. Open http://127.0.0.1:8787/ and use the local setup key shown in the terminal or stored in .dev.vars. Keep the same address between sessions. Restart dev to rebuild browser code. Your local data stays in .wrangler/state.

See [installation](DEPLOYMENT.md), [safety](SECURITY.md), [contributing](CONTRIBUTING.md), [test instructions](TESTING.md) and [architecture](ARCHITECTURE.md). The complete project specification describes the intended product.

Licensed under [AGPL-3.0-or-later](LICENSE). Modified network deployments must offer corresponding source. Review the source archive before distribution.

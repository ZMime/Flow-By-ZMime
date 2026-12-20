# Installation guide

## Preview only
Use an empty test account. Once the repository is published, the button asks Cloudflare to copy the repository into your Git account, build the admin and provision resources in your Cloudflare account. Git access lets Workers Builds read and deploy that copy. Use a unique Worker name, fresh D1 database and fresh R2 bucket. Never select a production database for a trial. Review [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [R2 pricing](https://developers.cloudflare.com/r2/pricing/) first. Stop if billing or storage activation needs approval.

Supply FLOW_SETUP_KEY as a secret from a password manager with 32–256 random characters. If no prompt appears, add it in Worker Settings → Variables and Secrets and deploy the new settings. Check that Cloudflare saved provisioned IDs, build runs pnpm build and deploy runs pnpm deploy. The latter applies pending migrations to DB before uploading code. Never use a raw template to update an installation.

Open the assigned HTTPS workers.dev address. Flow verifies its services. Choose Get started and supply the deployment key and a unique account password. Choose your workspace, website, language, time zone and template. Review details before creating the workspace. Reopening the same tab restores non-secret fields. If a connection drops after submission, refresh and sign in if setup finished. Generate a recovery code under your name. Remove the deployment key after successful setup. The installation row prevents further setup.

## Troubleshooting
A missing database table means provisioning or migrations failed. Inspect Workers Builds logs and verify DB before rerunning only pending migrations. If file storage fails check BUCKET. Wrong address yields 404 by design. Do not rename a claimed Worker. A host change requires an authenticated migration plan. No domain writer, unrestricted deployment credential or mandatory external telemetry is installed.

![Installation system checks](docs/welcome.png)

![Website dashboard](docs/websites.png)

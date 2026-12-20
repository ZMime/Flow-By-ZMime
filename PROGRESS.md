# Development record

## Planning
Empty directory inspected. Initialized main and retained the complete requirements. Owner approved AGPL-3.0-or-later. Initial decisions and acceptance matrix recorded. No remote repository, authorized fresh account or release signing identity selected. All ten phases open.

## Phase 1 · local foundation
Strict checks, three Vitest tests, Vite build, Wrangler dry-run, first local D1 migration and two isolated Playwright runs passed. Tested Chrome on local workerd with real emulated D1/R2 bindings. Verified setup resume, invalid key, missing Origin, simultaneous claims with loser rollback, dashboard, multiple workspaces, invitation replay, site permissions, archive/restore, login, recovery replay, logout. Axe found no violations on welcome and dashboard during the run. Production dependency audit reported no known advisories. CI definition added, remote execution unverified.

Open gates include fresh-account provisioning, hosted CI/CD, free-plan CPU suitability (especially scrypt), real user walkthroughs, deeper role and authentication options, optional domain and MCP steps. No remote actions taken.

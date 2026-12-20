# Delivery and verification order
The full scope is preserved in [the brief](PRODUCT_REQUIREMENTS.md) and [feature inventory](docs/INVENTORY.md). Each row is independently testable. Local success permits developing dependent paths, never a production designation.

|Phase|Deliverable and exit test|
|---|---|
|1 Foundation|Deploy template into fresh account. Verify health, deny strangers and races, resume setup, sign in/out, recover access, isolate multiple members and sites, build in CI.|
|2 Content|Persist and restore versions of pages, posts, media, collections and template copies. Reject stale saves and invalid imports.|
|3 Designer|Round trip nested edits, keyboard and pointer reordering, responsive styles, shared classes, components and tokens. Undo and redo without affecting published output.|
|4 Hosting|Compile and activate immutable releases. Route verified hosts. Simulate failures, conflicts and rollback with identical slugs on separate sites.|
|5 Quality|Audit metadata, sitemaps, redirects, semantics, keyboard access, axe and mobile Lighthouse budgets on each starter.|
|6 Integrations|Test versioned APIs and MCP through actual clients, OAuth consent, scope denial, revocation, dry run and concurrency.|
|7 Continuity|Verify signed upgrades, interrupted migrations, independent backups, selective recovery and code rollback on populated installations.|
|8 Expansion|Exercise abuse controls on forms, analytics consent, RTL translation, agency transfers, plugin permissions and imports.|
|9 Readiness|Execute all 25 critical scenarios in section 40, external security review, documentation walkthrough and new-user trials.|
|10 Optional|Independently gate collaboration, dedicated infrastructure, SaaS domains, marketplaces, automation, commerce and managed hosting.|

Keep unfinished gates open. Do not modify remote resources without an identified account and owner authorization.

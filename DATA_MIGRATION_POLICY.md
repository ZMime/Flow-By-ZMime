# Data migration policy
Append ordered migration files and keep applied files immutable. Use the D1 migration ledger. Retry from the first unapplied version after checking the ledger and data. Expand with nullable or defaulted columns and new tables. Backfill in bounded resumable batches. Validate counts, foreign keys and read compatibility on populated copies. Contract only in a separately approved release following recovery practice. No automatic destructive schema changes. A Worker rollback does not restore data.

### Rehearsing an upgrade on an offline checkpoint

With Node 24, run `pnpm recovery rehearse /external/checkpoint` on a trusted checkpoint created by Flow. Allow room in the system temporary directory for a full SQLite copy. Use an isolated machine suitable for the data. The tool checks the recovery inventory before and after the rehearsal, including release objects and pointers. It requires the tables supported by the recovery reader (0040, recognized expansions or an older compatible checkpoint from 0023 onward).

The rehearsal matches the original schema to an ordered prefix of the reviewed SQL files. It compares an existing d1_migrations ledger to that prefix and reports whether a ledger was present. A missing ledger allows a local schema comparison only. On a temporary copy each remaining migration is interrupted, rolled back and retried. The final schema, SQLite integrity, foreign keys and every pre-existing column value in the original tables are checked. No source restoration, ledger update, network request or production change is performed.

An unfamiliar schema, modified migration sequence or inconsistent ledger stops the rehearsal. Preserve the checkpoint and investigate the mismatch.

### Signing a compatible expansion

The reviewed 40 files are pinned by ordered name and content. A maintainer can append one sequential `NNNN_expand.sql` file per signed update. Generate its exact contents with `node scripts/expansion.mjs /path/to/plan.json`. For example, this plan exercises all three allowed operations.

```json
[
  {"op":"create","table":"flow_notes","columns":[{"name":"flow_label","type":"TEXT"}]},
  {"op":"add","table":"pages","column":{"name":"flow_priority","type":"INTEGER","default":0}},
  {"op":"index","name":"flow_queue","table":"pages","columns":["site","flow_priority"]}
]
```

Review and test the generated migration against old and new code before signing. Adopt a baseline with this installer first. The example is a fixture. The application uses 0040.

- Each file can contain up to eight operations. Reconstructing the SQL from its description must reproduce every byte. Handwritten SQL, edits to history, triggers, renames and destructive changes require a separate operator upgrade.
- New tables have a non-null text primary key named id. New objects and fields use the flow_ prefix. Add columns only to pages, sites or compatible flow_ tables. Keep using named column lists for writes. Fields can be nullable or have a validated constant integer or text default. Old rows read the default without a rewrite. Derived or large backfills need a separate reviewed migration.
- Indexes are nonunique and contain one to four distinct columns. Rehearsal checks that SQLite can build each index. Existing tables over 10,000 rows require a separate index build.

### Operator checks

The [rollout controller](UPDATE_POLICY.md#verified-worker-rollout) requires the default [D1 migrations ledger](https://developers.cloudflare.com/d1/reference/migrations/) for expansions. The approval digest covers the statements and checkpoint. Before traffic switches, the controller compares the installation origin, exact schema and ledger with the rehearsal, checks foreign keys and rechecks index limits. A guarded ledger insert and the expansion statements share a [D1 query batch](https://developers.cloudflare.com/api/d1/methods/query/). A fresh inspection must confirm the entire expected result. The controller also checks the previous Worker before switching traffic.

After a lost response, inspect the deployment and database. A retry recognizes a fully applied expansion. Stop for investigation if the ledger or schema only partially matches. Code rollback keeps added columns and tables. Validate these behaviors in an isolated Cloudflare account before relying on them. Local tests use SQLite and Wrangler’s local D1 binding with a simulated HTTP transport.

### Resumable fills for new columns

Use a literal `backfill` on an add operation when old rows must receive a stored value. For example, include this object in the expansion plan array.

```json
{"op":"add","table":"sites","column":{"name":"flow_source","type":"TEXT"},"backfill":"Existing"}
```

Use the matching text or integer type and reserve NULL for pending rows. Omit a default. This feature supports sites and compatible flow_ tables up to 10,000 rows. Updating pages would fire the revision trigger, so the generator rejects a fill there. New writers must provide the value on insert. Keep readers compatible with NULL until every old writer has retired and the rows have been checked again.

The signed rollout applies the schema and ledger first, then fills at most 250 remaining rows per batch, up to 40 batches per field per attempt. Batches guard the installation origin, ledger and row limit. A committed value is the checkpoint. Review the receipts and any concurrent changes after an interruption. Replan against the same release and checkpoint and authorize the reviewed digest. The controller recognizes a matching expansion with pending rows as `backfilling` and resumes without overwriting non-null values. The ledger alone cannot confirm completion. The generated SQL for offline replay or direct Wrangler migration uses one ordinary UPDATE per fill. Only the signed controller batches the work.

### Catalog baseline

0038, 0039 and 0040 are reviewed, additive operator migrations. They require a manual baseline update before using the next signed expansion. The rehearsal pins all 40 files. Existing SQL through 0037 is unchanged. A fork with a different 0038, 0039 or 0040 needs its own reviewed reconciliation. Never rewrite an applied ledger entry.

0038 uses [D1 JSON functions](https://developers.cloudflare.com/d1/sql-api/query-json/) to backfill site-scoped indexes and installs triggers to maintain them. Existing pages, collection items and design snapshots remain the source of truth. The initial record history has the current version with an unknown original timestamp. Earlier lost versions cannot be reconstructed. Future edits create immutable snapshots. History increases row writes and storage. Plan retention with the owner before purging historical content.

0039 adds roles and review notes. Account, workspace and website grants are separate. No existing user receives additional permissions. D1 enforces [foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/) between scoped records and their parents. The application also checks authorization and site scope before reading or writing.

0040 adds installation controls and operating history using the same database. Test the backfill on a checkpoint with existing logins, scheduled jobs, managed grants and content. The new triggers maintain counts and block paused grants. Rehearse the previous Worker against the expanded database before a rollback. Settings updates use a conditional first write followed by dependent statements in a [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/).

For each interrupted attempt and retry, rehearsal compares the original column positions, declared types, defaults, key metadata, foreign keys and SQLite table root pages. A changed root page is a rebuild warning. These checks supplement migration hashes and the restricted SQL grammar. SQLite can reuse page numbers, so a matching page number alone cannot establish safety. Review the per-file `impact` report for estimated SQLite growth and row changes including triggers. Different retry counts stop rehearsal. More than 10,000 combined changes set `requiresMaintenance` and block the signed D1 rollout path. This local review threshold does not estimate remote execution time or index creation cost.

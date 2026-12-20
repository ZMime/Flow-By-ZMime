# Flow architecture decisions

## Deployment boundary
One customer-owned Worker routes all traffic before static assets. Serve administrative UI, cookie API and future OAuth resources only on the installation origin. Require HTTPS outside loopback. Before setup allow the default workers.dev host or explicitly configured admin host. Reject unknown hosts. Serve a restricted, scriptless release dialect under /s/{site}/ for temporary addresses. Production custom domains need independent verification. Never enable arbitrary code on the privileged origin.

## Persistence and trust
Use D1 relational keys, foreign keys and unique constraints for identity and site membership, Drizzle SQL for bound reads and D1 batches for transactional writes. A singleton installation row arbitrates concurrent bootstrap attempts. Use deployment-provided entropy, salted password hashes, expiring opaque session cookies, hashed tokens, same-origin writes, server-enforced permissions and audit records. Recovery must require a second possession proof. Restrict site-only grants independently of workspace membership. Resolve the authorized parent on every read and write. No automatic garbage collection.

## Content path
Version and validate a bounded JSON tree. Use the same schema for starter documents, editing and rendering. Save a new revision conditionally against a base version. Compile escaped semantic HTML before activation. Write immutable objects under site and release prefixes, then atomically replace one pointer. Include the release in cache keys. Preserve all previous objects for rollback. D1 and R2 do not share transactions. Failed staging can leave orphan files. Never expose a draft as a fallback.

## Constraints
Worker CPU, request memory, D1 row size, batch limits, R2 operations and provider billing constrain site sizes. Benchmark password cost on the target plan before launch. Split expensive jobs before lifting limits. Reserve Durable Objects for coordinated collaboration, Queues for long jobs, and separate privileged CI for upgrades. No update credentials in the Worker. No vendor callback. Add normalized tables as services land. One deployable TypeScript root avoids orchestration dependencies. Keep the browser bundle separate from Worker code.

## Risks and release blockers
Test hostname confusion, session replay, bootstrap races, malicious markup, stale saves, cross-site references, broken activation, cache isolation and restore into populated databases. External host authorization, signed upgrades, OAuth grants and live quota tests need separate evidence. See SECURITY.md and TESTING.md.

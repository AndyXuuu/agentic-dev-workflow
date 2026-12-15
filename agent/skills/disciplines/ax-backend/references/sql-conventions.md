# SQL and Data-Access Conventions (Project-Agnostic)

> Applies to: any project using a relational database (PostgreSQL, MySQL, SQLite, etc.).
> Scope: global default gate; project `AGENTS.md` may tighten these rules but never relax them; engine-specific syntax, timeout values, and migration tooling are defined by the project.
> Diagrams and specs are not sources of truth: always verify conclusions against L2 specs, source contracts, and project commands.

## 1. Schema and DDL

- **Forbid database foreign keys and cascading deletes** (`FOREIGN KEY`, `ON DELETE CASCADE`). Enforce referential integrity explicitly in write paths, and handle child records explicitly on delete/archive. Rationale: unpredictable DDL locks and migrations, incompatibility with cross-DB/sharding, unauditable implicit cascades, and expanded lock/deadlock surfaces.
- **Replace every foreign key with an index**: the referenced column must be a primary key or unique index; the referencing column must be indexed—unique index for 1:1 relationships, regular index for 1:N relationships, and composite indexes matching actual query column order for multi-column references. Child deletes/archives, joins, and existence checks must all use indexes and never scan full tables. A referencing column without an index is a blocking defect (it replaces the removed foreign key and cannot be omitted).
- When cross-DB or cross-domain references cannot be protected by a single-database index, combine explicit write-path enforcement with a reconciliation job that periodically detects and logs/repairs orphan records; document the reconciliation job and thresholds in migration or ops docs.
- Unique constraints / unique indexes are the only hard guarantee for idempotency; application-layer "check-then-insert" does not count.
- Every table must have a primary key (prefer monotonically ordered keys); never use mutable business fields as primary keys.
- Store all timestamps in UTC (`timestamp`/`datetime`), never local-timezone strings; store monetary amounts in integer minor currency units.
- Represent status fields as `int` + dictionary (per global status rules), not string enums.
- Soft delete vs. unique keys: when records must be re-creatable after deletion, use `deleted_at` with a partial unique index or generated column rather than fighting a full-table unique index.
- Use JSON columns only for non-queried extension fields; any field requiring filtering or sorting must be a dedicated column.
- Follow existing project naming conventions for tables, columns, and indexes; prefix migration filenames with sequence numbers, never author names or timestamps.

## 2. Transaction Boundaries (Write-Only, Short, Exitable)

- **Transactions contain only writes that must commit atomically.** Avoid query-style reads inside transactions: enforce preconditions with conditional writes (`UPDATE ... WHERE status = ?`), unique keys, optimistic-lock version columns, or claim rows—never `SELECT`-then-`INSERT`/`UPDATE` check-then-act patterns. Read back written values with `RETURNING` or affected row counts instead of issuing extra queries.
- **Short transactions**: one transaction spans one aggregate / consistency boundary; never loop unbounded batch writes inside a single transaction (commit in bounded batches); forbid network/LLM/HTTP/S3/queue/file waits, `sleep`, unbounded retries, human waits, and DDL inside transactions.
- **Hard timeouts required**: explicitly configure `lock_timeout`, `statement_timeout`, and `idle_in_transaction_session_timeout`; fail and roll back immediately on timeout—never "wait a bit longer."
- **Explicit exit and unlock paths**: every lock (row lock, table lock, distributed lock, claim state) must have an owner, acquisition timeout, maximum hold duration, and guaranteed release on success, failure, timeout, cancellation, or process crash (TTL/lease/heartbeat expiry recovery). Forbid unbounded `FOR UPDATE`, holding locks across unrelated rows, or waiting on locks without timeouts.
- Fix lock acquisition ordering (sort by ID/name); bound and instrument deadlock retry counts and backoff.
- **Forbid global locks**: never serialize all writes or hot paths behind a single global row/table lock or single distributed lock. Partition locks by business key, shard, or tenant at minimum granularity; handle hot counters with sharded accumulators, single-writer queues, or per-key serialization.
- **Prevent lock stampedes**: add jitter to lock TTLs/leases to avoid synchronized expiry; on acquisition failure, fail fast with exponential backoff + jitter without amplifying retries; protect expired locks with fencing tokens or version numbers to prevent split-brain double writes; use per-key singleflight for cache rebuilds and hot recomputations instead of global mutexes.
- **Bound lock contention**: cap concurrent waiters and queue depth; reject excess requests rather than queuing indefinitely, and monitor wait-queue length and rejection rates.
- Global locks are allowed only inside migration/maintenance windows with explicit timeouts, human authorization, and rollback plans.
- Declare isolation levels explicitly; never use `SERIALIZABLE` to paper over modeling or consistency defects.
- Move heavy reads out of transactions: serve lists/details, aggregations, metrics, reports, and cross-table analytics from snapshots, summary tables, or async projections.

## 3. Queries and Indexing

- Every request-path query must be backed by an index (`WHERE` / `JOIN` / `ORDER BY` columns); forbid unbounded full-table scans on high-cardinality tables.
- Use keyset pagination (`WHERE id > ? ORDER BY id LIMIT ?`), never large `OFFSET`.
- Forbid N+1 queries: batch-load or use `IN` queries so statement count is independent of row count.
- Explicitly list columns in production queries; forbid `SELECT *`, unbounded `IN` lists, unbounded recursive CTEs, and full-table `UPDATE` on request paths.
- Cap batch write sizes (e.g., 500–1000 rows/batch) and bound parameter counts per statement.
- Make slow queries and lock waits observable: logs/metrics include SQL digest, latency, and row count; never log credentials, PANs, or tokens from parameters.

## 4. Migrations and Backfills

- **Two-stage migration governance (prevent dev-phase migration explosion)**:
  1. **Pre-Launch (no live production data)**: Maintain **one single current-state baseline DDL** per project or module (e.g., `0001_baseline.sql` or `bootstrap.sql`). Before the first production deployment, apply every table/column/index change **in place to that baseline and never create `0002+` numbered migrations**; reset and rebuild local/dev/CI test databases from the latest baseline as needed.
  2. **Post-Launch (live production data exists)**: The moment the baseline is applied to production, freeze it permanently. Thereafter, each upcoming feature maps to **at most one unfrozen incremental migration**, amended and squashed in place until it is **actually applied to production (or a declared non-resettable staging DB)**—never bump versions merely because a change was committed to Git or run on a resettable test DB.
- **Production immutability**: Once a migration has executed in production (or a declared non-resettable staging DB), it is immutable (contents, filename, version number, and checksum must never change); fix issues only by appending a forward migration.
- When parallel branches modify the same table on a live system, land the base version on main first and build incremental migrations on top; pre-production migrations remain editable, production migrations are append-only.
- Keep production migrations forward-compatible and multi-step: add column (nullable or with default) → backfill → switchover → cleanup; each step must be independently rollbackable or replayable.
- Use online DDL, shadow tables, or two-phase changes for large tables; state expected lock duration and execution window.
- Backfills must be batched, interruptible, and resumable (cursor/watermark); forbid single-shot full-table updates.
- Migrations document only current state, never historical narratives (Git holds history).

## 5. Idempotency and Deduplication

- Every write endpoint must enforce an idempotency key or natural unique key; retries must be safe (treat unique-key conflicts as idempotent success, e.g., `ON CONFLICT DO NOTHING`).
- Route external side effects through an outbox; consumers maintain an inbox/deduplication table; compensation and rollback paths must have evidence.

## 6. Acceptance Checklist (Required on Every Data-Access Change)

- [ ] No new foreign keys or cascading deletes; referential integrity and delete/archive cleanup are explicitly handled in write paths
- [ ] Every referencing column is indexed (unique index for 1:1) and every referenced column is a primary key or unique index; cross-DB references have orphan reconciliation
- [ ] Transactions contain writes only; preconditions use conditional writes, unique keys, or optimistic locks with no `SELECT`-then-write check-then-act pattern
- [ ] Transactions set explicit timeouts (lock/statement/idle) and lock release paths; failures roll back and crashes recover cleanly
- [ ] Request-path queries are indexed; no `SELECT *`, no N+1, no large `OFFSET`, and no unbounded `IN`
- [ ] Batch writes and backfills are chunked, interruptible, and replayable
- [ ] Pre-launch projects edit the single baseline in place (no `0002+` migrations); post-launch unshipped changes share one incremental migration, and production migrations are untouched (forward-only fixes)
- [ ] No global locks serialize hot paths; lock TTLs include jitter, failure backoff does not amplify retries, and hot rebuilds use per-key singleflight
- [ ] Lock waits are bounded (waiter/queue caps), excess requests fail fast, and rejection rates are observable
- [ ] Duplicate submissions, concurrent claims, and unique-key races have tests or verifiable evidence
- [ ] Slow queries, lock waits, and transaction durations are observable

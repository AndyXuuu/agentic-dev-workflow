# DATA_MODEL — Data Structure (L3)

> L3 data structure derived from L2; records persistence facts only. Create this file only when adding or modifying persistent storage.

## Identity

- ID: `DATA-<DOMAIN>`
- Spec: `SPEC-<DOMAIN>`
- Status: `draft | accepted | executing | done`
- Owner / Change type: `new | alter | backfill | migration-only`

## Data Ownership

| Entity / Table | Owner | Writers | Readers | Cross-Domain Access |
| --- | --- | --- | --- | --- |

## Entities and Value Objects

| Entity | Kind | Purpose | Aggregate |
| --- | --- | --- | --- |

## Tables and Fields

### `<table_name>`

| Field | Type | Nullable | Default | Constraint |
| --- | --- | --- | --- | --- |

## Indexes

| Name | Fields | Kind | Purpose |
| --- | --- | --- | --- |

## Data Invariants

| Invariant | Enforced by | On Violation |
| --- | --- | --- |

## SQL and Transaction Constraints (Default)

> Default conventions are defined in `skill: ax-backend` (`references/sql-conventions.md`); project `AGENTS.md` may only tighten them.

- Do not use database foreign keys or cascading deletes; enforce referential integrity on the write path and handle child records explicitly on delete/archive (aligned with `Enforced by` in `Data Invariants`).
- Transactions wrap writes only: enforce preconditions via conditional writes, unique keys, or optimistic locking; document transaction boundaries, isolation level, and `lock_timeout`/`statement_timeout`/`idle_in_transaction_session_timeout`.
- Every lock must specify an owner, acquisition timeout, max hold duration, and release path; migrations and backfills must be batched, interruptible, and replayable, and DDL must never share a transaction with backfill writes.
- Pre-launch projects amend a single baseline in place (forbidding `0002+` migrations); post-launch projects freeze the baseline, fold each unshipped change into one incremental migration until production execution, and append forward-only fixes afterward.
- Indexes must support request-path queries; use keyset pagination rather than large `OFFSET`.

## DDL

```sql
-- Include only this change; keep separate from baseline schema
```

## Migration and Rollback

- Forward / Rollback:
- Backfill / Lock & Downtime Impact / Post-Migration Verification:

## Cross-cutting Concerns

- Permissions: who may read/write, unauthorized failure mode, audit requirements
- Concurrency: contention points, isolation level, idempotency key
- Capacity: volume assumptions, query limits, archival/retention cleanup

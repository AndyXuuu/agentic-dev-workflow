---
name: ax-backend
description: Project-agnostic backend implementation and review workflow for non-trivial changes across APIs, RPCs, services, domain rules, DDD/OOP modeling, authorization, databases, transactions, caching, queues, events, external integrations, migrations, or backend bugs. Covers contracts, data ownership, consistency, concurrency, idempotency, security, and verification. Do not use for clear, localized, low-risk changes eligible for the AGENTS.md Fast Path.
---

# Backend Engineering

Treat this skill as "how to execute backend engineering," and treat target project rules, source contracts, and source code as "what to build." Never let a generic workflow override a project's own architecture or code-generation boundaries.

## 0. Determine the Execution Path First

Before reading project adoption docs or quality checklists, read the applicable `AGENTS.md`, and inspect the working tree, target files, nearby existing Owners, and minimal verification entry points.

If the change fully qualifies for the Fast Path, stop loading the rest of this skill, `references/backend-project-adoption.md`, and quality checklists: complete the localized edit and minimal verification directly within the existing Owner. If the scope is unclear, or if the change touches contracts, data, transactions, concurrency, permissions, security, dependencies, generated artifacts, external integrations, or deployment, continue with the standard workflow.

## Boundaries with Other Engineering Skills

- For non-trivial changes, `ax-pipeline` orchestrates end-to-end stages, `ax-prd`/`ax-arch` own requirements and architecture, and `ax-backend` governs backend-specific engineering decisions and quality.
- When requirements and design are already clear, pair this skill with `ax-dev`; this skill supplements contract, data, concurrency, external call, and runtime boundary decisions.
- Do not use this skill for pure frontend visual tasks; for cross-stack contract changes, pair with `ax-frontend` and treat the source contract Owner as authoritative.

## 1. Onboard to the Target Project

If the target repository has an applicable `AGENTS.md`, read it in full first; if absent, log it as a governance gap. Then read relevant architecture/module docs and [references/backend-project-adoption.md](references/backend-project-adoption.md) to locate:

- HTTP/RPC/event/schema source contracts and generation commands
- API, domain/service, persistence, queue, cache, and external integration Owners
- Authorization, identity, billing, error, logging, metrics, and tracing Owners
- Transaction boundaries, data ownership, migration directories, and rollback procedures
- Unit, integration, contract, migration, and end-to-end test locations
- Lint, static analysis, test, build, and pre-deployment verification commands

If documentation, source contracts, generated artifacts, and source code conflict, flag the conflict and confirm the authoritative source before proceeding. Never hand-edit generated files to work around a conflict.

## 2. Capture Requirements in the Spec

When a change does not qualify for the Fast Path, capture requirements inside the `ax-sdd` spec under `goal` / `terms` / `rules` / `io` / `in_scope` / `out_of_scope` / `acceptance` / `assumptions`, and add backend-specific details: affected modules and files, API/event contract changes, data and permission boundaries, and data retention policies. Do not create a separate requirements document.

If any ambiguity could alter behavior, data models, API/event contracts, permissions, billing, security, data retention, or user flows, clarify before proceeding.

## 3. Pass the Design Gate

When a change does not qualify for the Fast Path, search and report:

- Existing Owners, analogous implementations, and dependency direction
- Reusable services, repositories, clients, validators, mappers, policies, errors, and test fixtures
- API, domain, persistence, messaging, cache, and external I/O boundaries
- Data ownership, transactions/locks, duplicate writes, concurrency, partial failures, and recovery behavior
- Test locations, code-generation commands, and verification commands

Never duplicate business rules inside handlers/controllers, never bypass formal interfaces to read or mutate another service's data, and never introduce a parallel client, error, or authorization implementation.

## 3.5 Domain Modeling and Code Design

Non-trivial backend implementations must have an explicit domain model, not just a "working transaction script":

- Structure along DDD lines: Bounded Context -> Aggregate Root / Entity / Value Object -> Repository interface -> Domain Service -> Application Service; the transport layer handles only protocol, identity, validation, and mapping.
- Aggregate roots enforce invariants and state transitions; cross-aggregate collaboration goes strictly through domain services, domain events, or application services; the domain layer must not depend on frameworks, transport, SQL, or provider SDKs.
- Express the domain model using the language's encapsulation, interfaces, and composition: enforce valid state at construction, keep behavior on types, define narrow consumer-side interfaces, and inject dependencies; avoid anemic models and primitive obsession.
- Use ubiquitous business naming, single responsibility, explicit invariants, and local readability; forbid God services, duplicated rules, and layering for its own sake.
- Read [references/ddd-oop-quality.md](references/ddd-oop-quality.md) during implementation and review; structural thresholds and generation boundaries follow project rules.
- When registering or remediating legacy debt around DDD/OOP or god files, specify closable criteria per Section 7 of that reference (scope baseline / unit bar / evidence / non-regression / automated gate); do not start or close without every criterion defined.
- Every non-trivial change must clearly answer: what is the aggregate, where is the transaction boundary, who enforces each invariant, how cross-domain communication works, and how the domain behavior is verified via external-boundary black-box tests.

### 3.6 Comments and FLOW Anchors (Business in FLOW, Code Documents Only Technical Hazards)

- **Business rules live solely in `SPEC + FLOW`—never duplicate in code comments**: Do not restate workflow steps, business conditions, or state transitions in source comments (zero dual-source drift); orchestration/domain entrypoints carry at most a single-line FLOW anchor (e.g., `// Flow: FLOW-<DOMAIN>-NNN`) so humans, AI agents, and `ax-seg` can jump directly to the spec.
- **Implicit technical contracts and side effects (mandatory, exported or not)**: Whenever a hard low-level constraint cannot be inferred from the function name and type signature alone, state it in one concrete sentence right beside the function/interface:
  - Lock preconditions and concurrency boundaries (e.g., caller must hold lock, `SELECT ... FOR UPDATE` inside a transaction);
  - Transaction and atomicity guarantees (e.g., writes `0600` temp file + `fsync` before atomic `rename`);
  - Paid external calls, irreversible I/O, idempotency-key semantics, or non-obvious failure policies (e.g., `fail-open`, retry/fallback);
  - Security and redaction invariants (e.g., never interpolate DSN credentials into error messages);
  - Shared infrastructure components reused across multiple FLOWs and public library APIs without a 1-to-1 FLOW node (document technical contracts and invariants).
- **Self-explanatory code gets no comments**: Routine route forwarders, single-file private pure helpers (type conversions, field mappers, simple parsers, short predicates, obvious accessors), and standard wrappers already covered by OpenAPI/CONTRACT **do not take doc comments**; forbid boilerplate restating function names or FLOW prose; never hand-edit comments in generated or third-party code; omit historical/migration narratives.
- **Review criteria**: Retire overall `documented X/Y` percentage checks and `doc baseline` ledgers; review checks only two things—accurate `FLOW` anchors on orchestration entrypoints with zero duplicated business prose, and no missing technical contract / side-effect / security hazard notes (`SEV-M` when missing; `SEV-B` when a high-risk security, billing, lock, or data-write hazard is undocumented and not directly inferable from code or contracts).

### 3.7 Audit Rules

- Audit logging is risk-triggered: accountability, security, funds/billing, regulated/compliance data, cross-Owner/cross-tenant actions, destructive/bulk/export operations, and privileged configuration or secret changes.
- Default to structured logging + `pass / issue record`; do not create audit tables without a risk trigger, and never add auditing speculatively "in case it is useful later."
- Audit records must include at least `actor/action/object/result/reason/time/trace_id`, written to an independent sink without duplicating full business payloads.
- Audit records answer "who did what to which resource, when, with what outcome, and why," requiring immutability, controlled access, and defined retention.
- Read requests, list/detail queries, metrics, message deliveries, and alert evaluations/notifications are not audit events.
- Changes to alert rules, silences, notification channels, permissions, secrets, or privileged configuration are audit events; alert firing, deduplication, retries, and deliveries are operational observability.
- Reviews, gates, and evidence are not audit events; never write `SDD gate` outcomes into audit tables.

### 3.8 Checks and Issue Tracking

- Default to structured logging with complete business payloads (no truncation, no masking); credentials, tokens, PANs, and secrets must never enter logs.
- Do not build extra check ledgers or tables; passing checks simply pass, and failures or risks go into the project's issue tracker.
- Do not copy verification materials per feature/REQ; execute `SDD gate` in full per global rules.
- Always refer explicitly to `SDD gate` and `issue record`; never use a bare `gate`.

### 3.9 Transaction Rules

- Transactions must contain only writes that must commit atomically; never pack read models, aggregations, full table scans, external calls, or entire use cases inside a transaction.
- Never perform network, LLM, HTTP, S3, queue, or file waits, `sleep`, or unbounded retries inside a transaction; route external side effects through an outbox or post-commit execution.
- Use short transactions to claim, conditionally update, or lock rows, then commit immediately; never use long transactions to paper over unique-key contention or lock waits.
- Move heavy reads, analytics, and metrics out of write transactions; use snapshots, rollup tables, or asynchronous projections.
- Specify isolation levels, lock ordering, and lock/statement timeouts explicitly; bound and instrument lock-wait and deadlock retries.
- Concurrency, idempotency, partial failure, rollback, and compensation must have verifiable evidence; instrument transaction duration, lock waits, and commit/rollback failures.
- Favor tail-latency performance and fault isolation over transactional tidiness: split facts that do not require atomic commit and coordinate via outbox/saga.
- Forbid database foreign keys and cascading deletes; replace foreign-key relationships with `reference column + index` (every reference column must be indexed; 1:1 relationships require a unique index); unique constraints are the only hard guarantee for idempotency.
- Write-only inside transactions: enforce preconditions with conditional writes, unique keys, or optimistic locking; forbid `SELECT`-then-write check-then-act patterns, and read back mutated values via `RETURNING` or affected row counts.
- Every lock must have an exit and release path: attach an owner, acquisition timeout, maximum hold duration, and release mechanism (TTL/lease/crash recovery); set `lock_timeout`, `statement_timeout`, and `idle_in_transaction_session_timeout` explicitly.
- Forbid global locks and lock stampedes: partition locks by business key/shard; add jitter to TTLs, avoid amplifying retries on failure, use per-key singleflight for hot rebuilds, cap waiters, and fail fast on timeout.

For default SQL and data-access rules (DDL, indexing, pagination, migrations, idempotency, and acceptance checklist), see [references/sql-conventions.md](references/sql-conventions.md).

## 4. Design the Minimal Backend Change

- Start from the source contract: when OpenAPI, GraphQL, protobuf, event schemas, or DDL are authoritative, edit the source first and regenerate.
- Entry layers handle protocol, identity, input validation, and response mapping; business rules stay in domain/services; persistence is owned by repositories/models.
- Every piece of data has exactly one write Owner; cross-module access goes through formal interfaces, and transactions span only a single consistency boundary.
- Write operations must define duplicate submission handling, concurrency, idempotency keys, transaction isolation, locking, partial failure, compensation, and recovery.
- External calls must use project timeouts; retries must be bounded, backed off, observable, and restricted to safe/idempotent operations.
- Async jobs must define delivery and consumption semantics, deduplication, ordering, retries, dead-letter handling, and replayability.
- Schema changes must specify forward/backward compatibility, migration ordering, backfill, verification, and rollback/mitigation plans.
- Implement only the agreed minimal solution; compatibility shims, new dependencies, and cross-Owner refactors require explicit user approval.

### Backend Size Guidance

- Inherits global "Code Size and AI Maintainability" principles; applies equally to classes, single files, functional modules, and other non-OOP styles; line counts only trigger a structural review.
- Size trigger thresholds (300 lines for backend files / 400 lines for routing and wiring) and splitting rules live in `ax-structure-review` under "Size Trigger Thresholds" and "Splitting Rules"; exceeding a threshold triggers a review, not an automatic split. Project rules may tighten thresholds by language or architecture.
- When exceeding a threshold, check whether protocol mapping, business rules, transactions, persistence, authorization, and external I/O are tangled together, and how much unrelated context must be loaded to change one use case; split strictly along real Owner, transaction, or test boundaries.
- Classify generated contracts, migrations, schemas, and static mappings before evaluating size. For legacy god files, rely on behavioral tests, a freeze on unrelated growth, and boundary-by-boundary extraction rather than mechanical layering or pointless single-implementation interfaces just to shrink line counts; see `ax-structure-review` ("Splitting Rules") for split criteria and `references/ddd-oop-quality.md` §3–4 for OOP responsibility standards.

Read [references/backend-quality-checklist.md](references/backend-quality-checklist.md) during implementation and review.

## 5. Maintain Cross-Stack Contracts

- Keep a strictly one-way pipeline across source contracts, generated projections, client copies, and generated code.
- When a backend contract changes, update the source definition and backend validation first, then regenerate Swagger/schemas/clients and other derived artifacts.
- Frontends and other consumers must never become backend contract Owners and must never hand-patch derived types.
- Verify compatibility against the project's versioning policy for added/removed fields, enums, defaults, nullability, error codes, and pagination semantics.
- Update consumer tests and canonical documents alongside contract changes; confirm any unauthorized consumer behavior changes before proceeding.

## 6. Verify Behavior

All tests must follow the iron rule of `skill: ax-test` (**FLOW-based external black-box testing**): never add internal unit tests, never add white-box unit tests under `internal/`, and never backfill tests after implementation; load `skill: ax-test` before writing or modifying any test.

Execute bug fixes in order: reproduce at the external black-box boundary and record pre-fix failure output (`red_before_green`), implement the minimal fix, and confirm the black-box regression test passes (never modify production source code of a live production service solely for test convenience).

For features, cover the relevant black-box scenarios defined by `FLOW` (happy path, Failure & Recovery table, concurrency/idempotency):

- Happy path, invalid input, and edge cases (table-driven through external entry points)
- Authentication, authorization, and tenant/state boundaries
- Duplicate/concurrent requests, transaction rollback, and partial failure
- Timeouts, retries, dependency failures (external dependencies injected via contract stubs), and recovery
- Contract, migration, and nearby regression risks

Locally, run targeted black-box tests that directly prove the modified `FLOW`/`ACC` (using `-run` or exact test files—never pass off a whole-package run as per-ACC evidence) alongside scoped static analysis or type checks. Escalate to cross-domain black-box integration tests when touching cross-service/module Owners, public contracts, migrations, transactions, or high-risk logic; if full test suites, audits, and builds are owned by CI/release gates, execute them at that gate rather than repeating them mechanically in every local edit loop. For the Fast Path, run only the minimal black-box check directly tied to the localized change. Report only genuinely executed results; remote environments, production data, or paid API calls require separate authorization.

## 7. Delivery

When delivering, report:

Close with the `ax-sdd` handoff block and include backend-specific details:

- Contract, ownership, transaction, and reuse decisions
- Modified files and generated artifacts, plus migration and release ordering
- Unverified items in `gaps`, with rollback instructions placed after the handoff block

Update existing project canonical documents whenever behavior, contracts, schemas, permissions, or deployment procedures change; do not create duplicate docs.

## Relationship to Contracts

The Fast Path referenced in this skill is an **independent track** (localized defects and fixes, no spec written) outside SDD. Once a change affects business rules, input/output contracts, or external behavior, it cannot use the Fast Path: write and get acceptance on the business spec via `ax-sdd` first, then use this skill to fill in domain engineering decisions (Owner, state, contracts, data, concurrency, security, and verification evidence) without inventing a separate tiering system or requirements document.

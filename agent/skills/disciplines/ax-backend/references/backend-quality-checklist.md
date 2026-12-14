# Backend Quality Checklist

## Contracts and Boundaries

- Changes start from the canonical source contract; generated artifacts are never hand-edited.
- Handlers/controllers handle only protocol, identity, input validation, and response mapping.
- Business rules, authorization, billing, formatting, and error mapping stay inside their existing Owners.
- Cross-module and cross-service calls go through formal interfaces; no direct reads or writes across another Owner's data boundary.
- Third-party SDKs are isolated behind adapters/clients; the domain layer does not depend on vendor types.

## DDD / OOP and Structure

- Evaluated against the six-dimension rubric in [ddd-oop-quality.md](ddd-oop-quality.md); a score of `0` in any dimension is blocking.
- Aggregate and transaction boundaries align with data Owners; cross-aggregate operations never mutate another aggregate's tables directly.
- The domain layer does not depend on transport, frameworks, SQL, or third-party SDKs; repository interfaces live in domain and implementations live in infra.
- Domain rules and invariants are verified strictly through external black-box tests derived from `FLOW`/`ACC` (no new internal unit tests).

## Data and Consistency

- Every dataset has a single write Owner, and each transaction spans one true consistency boundary.
- Duplicate writes, concurrency, locks, isolation, idempotency keys, and unique-constraint semantics are explicit.
- Partial failures have atomic rollback, compensation, retry, or manual recovery paths.
- Migrations are ordered, verifiable, and re-entrant wherever possible; large-table locking and backfill risks are assessed.
- Release ordering supports coexistence of old and new versions; irreversible changes have mitigation and recovery plans.

## External Calls and Async Processing

- External calls enforce timeouts; retries are bounded, use backoff, and apply only to safe/idempotent operations.
- Rate limits, circuit breakers, graceful degradation, and dependency-failure feedback follow project policy.
- Producers and consumers define at-least-once / at-most-once semantics, deduplication, ordering, and replayability.
- Worker failures are never silently dropped; dead-letter queues, alerts, and manual recovery entry points are explicit.
- Scheduled jobs and webhooks handle duplicate executions, out-of-order delivery, signature verification, and expired requests.

## Security and Observability

- Inputs are validated at trust boundaries; authentication never substitutes for authorization, and tenant/resource boundaries are verifiable.
- Secrets, tokens, PII, and payment data are never hardcoded and never appear in logs or error responses.
- Errors preserve root causes internally while public errors never leak internal implementation details or sensitive data.
- Structured logs, metrics, and traces pinpoint key state transitions and failures without double-counting.
- Structured log fields include at least `event/action/object/result/trace_id/timestamp`; functional actions log complete business payloads without truncation or masking; credentials, tokens, PANs, and secrets never enter logs; project security rules take precedence.
- Auditing is enabled only for accountability, security, funds/billing, compliance, cross-Owner/cross-tenant actions, destructive operations, or privileged config changes; records include at least `actor/action/object/result/reason/time/trace_id`, go to an independent sink with controlled retention, are never faked with general logs, never create per-feature audit tables, and never duplicate full payloads; reviews, gates, and evidence are not audit events.

## Testing and Delivery

- All tests are external black-box tests driven by `FLOW` (or single-step `not-required` `ACC`); no new `internal/` unit tests and no post-implementation test backfills.
- New features and bug regressions capture pre-implementation failure output (`red_before_green`), followed by green runs on targeted black-box cases after implementation.
- Coverage spans the `FLOW` main path, Failure & Recovery table, authorization, concurrency, idempotent replays, and external stub fault injection.
- Contract tests verify compatibility; migration tests verify pre/post data integrity and repeated execution.
- Assertions check only externally observable facts (responses, real DB/Redis state, requests received by external stubs), with no imports of internal packages and no mocking of internal dependencies.
- Targeted black-box checks, cross-domain black-box verification, and CI/release gates are kept distinct; whole-package passes never substitute for per-ACC evidence; reverse-aligning live production services never alters production source code.
- Deployment/migration ordering, remaining risks, unverified items, and rollback/recovery procedures are explicitly reported.

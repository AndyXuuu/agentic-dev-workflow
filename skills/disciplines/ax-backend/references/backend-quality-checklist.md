# Backend Quality Checklist

## Contracts and boundaries

- Start from the canonical source contract and regenerate projections.
- Keep protocol, identity, input validation, and response mapping at the boundary.
- Keep business rules, permissions, billing, formatting, and errors in their established Owner.
- Use formal interfaces across modules and isolate third-party SDKs behind adapters.

## Data and consistency

- Give each write one Owner and each transaction a real consistency boundary.
- Define duplicate writes, concurrency, locks, isolation, idempotency, partial failure, compensation, and recovery.
- Make migrations ordered, verifiable, and as repeatable as practical; assess locks and backfills.
- Define compatibility while old and new versions coexist.

## External and asynchronous work

- Bound timeouts and retries; retry only safe or idempotent operations with backoff.
- Define delivery semantics, deduplication, ordering, replay, dead letters, alerts, and manual recovery.
- Define webhook signatures, expiry, duplicate delivery, and out-of-order handling.

## Security and observability

- Validate only the accepted threat model and guarantee level.
- Validate inputs, authentication, authorization, tenant and resource boundaries at trusted edges.
- Protect secrets and sensitive data; preserve causes without leaking internals.
- Make logs, metrics, traces, audits, retention, and deletion match project requirements.

## Acceptance and delivery

- Keep the same observable failure evidence before and after a bug fix.
- Test only scenarios affected by the change: success, invalid input, boundaries, permissions, concurrency,
  duplicates, dependency failure, contracts, migrations, and runtime behavior.
- Separate focused, risk-triggered aggregate, and CI/release gates. Report unverified items and rollback.

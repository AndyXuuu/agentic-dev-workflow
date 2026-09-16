---
name: ax-backend
description: Apply reusable backend practices for APIs, services, domain rules, data, consistency, security, integrations, and migrations.
---

# Backend Engineering

Use project rules, source contracts, and existing code as the authority for the target behavior. Apply only
the checks relevant to the changed boundary.

## Route

Read `AGENTS.md`, the worktree, target Owner, nearby callers, and the narrowest acceptance entrypoint. Use Fast
Path for local low-risk changes. In an SDD-for-DDD project, consume the selected `ax-sdd` contract as the source for
requirements, architecture, acceptance, and any S2 boundary evidence.

## Boundaries

- Start from the source contract: OpenAPI, GraphQL, protobuf, event schema, or DDL.
- Keep protocol validation and mapping at the boundary; keep business rules in the domain/service Owner.
- Give each write one data Owner. Keep transactions within one consistency boundary.
- Define duplicate, concurrency, idempotency, isolation, partial failure, compensation, timeout, retry, dead-letter,
  replay, migration, compatibility, and recovery behavior when relevant.
- Keep generated projections derived from their source contract and update them through generation.
- Reuse existing validators, mappers, wrappers, and dependencies. Add compatibility layers only in an accepted scope.

## DDD

Preserve aggregate invariants and dependency direction. Keep application coordination thin and infrastructure
details outside the domain model unless an accepted architecture records an exception.

## Verification

Run the narrowest business, contract, static, or type check that proves the changed result. Broaden for public
contracts, migrations, transactions, cross-Owner changes, or explicit project gates. Report evidence and gaps.
Base durable tests on business facts, public contracts, invariants, security boundaries, migration results, and
confirmed regressions. Internal methods, helpers, and call graphs do not create separate test purposes.

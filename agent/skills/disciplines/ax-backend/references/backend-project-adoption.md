# Backend Project Adoption

Complete this inventory when onboarding to a new project; never assume language, framework, directory layout, or deployment topology.

## Authoritative Sources

| Topic | Where to Look | What to Confirm |
| --- | --- | --- |
| Engineering rules | `AGENTS.md`, contributing guides, CI | Gates, prohibitions, verification, and delivery format |
| Behavior | PRDs, acceptance tests, domain specs | Whether current behavior and planned behavior are clearly separated |
| Contracts | OpenAPI, GraphQL, protobuf, event schemas | Source files, generated artifacts, and compatibility policy |
| Data | DDL, migrations, schema registry | Write Owners, transactions, backfills, and rollback paths |
| Architecture | Module docs, dependency rules | API / domain / persistence / integration boundaries |
| Operations | Config, deploy manifests, runbooks, SLOs | Environments, timeouts, observability, and recovery |

If multiple documents cover the same topic, identify the canonical owner and report any conflicts; never create a third document to work around a conflict.

## Owners and Dependencies

Use `rg --files`, `rg`, and actual call graphs to locate:

- routes / handlers / controllers / resolvers
- application / domain / services / use cases
- repositories / models / queries / migrations
- RPC / event producers and consumers
- cache, queue, scheduler, outbox, and worker components
- authn/authz, tenant, billing, validation, and error handling
- third-party clients and adapters
- config, secrets, logging, metrics, and tracing
- unit, integration, contract, migration, and smoke tests

Never guess Owners from conventional directory names. Record permitted dependency directions, cross-module invocation mechanisms, and forbidden access boundaries.

## Contract Pipeline

For every public or cross-module contract, document:

1. Source definition
2. Generation / publish command
3. Backend projection or server stub
4. Consumer copy / generated client
5. Compatibility and contract tests

If a consumer repository holds only a copy, state explicitly that it is not the source contract Owner.

## Data and Runtime Boundaries

- Confirm the write Owner of every table, collection, and stream.
- Confirm transactions, locks, isolation levels, idempotency, and duplicate-consumption policies.
- Confirm cache source of truth, invalidation, stampede/penetration protection, and degradation behavior.
- Confirm external call timeouts, retries, rate limits, circuit breakers, and audit requirements.
- Confirm deployment ordering, migration windows, rollback constraints, and production-operation approvals.

## Verification Commands

Confirm three distinct layers from project scripts, build configs, CI, and docs: (1) local minimal behavioral tests and scoped static checks; (2) cross-Owner, cross-module, contract, and migration integration tests plus their trigger conditions; and (3) CI/release-owned full test suites, coverage, audits, builds, packaging, deployment, and environment verification. Never collapse all three layers into a mandatory local checklist run on every edit; if a layer is missing, log it as a gap rather than inventing substitute commands.

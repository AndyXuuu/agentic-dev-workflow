# Backend Project Adoption

Verify the project before implementation. Do not assume language, framework, paths, or deployment.

## Canonical sources

| Topic | Locate | Confirm |
| --- | --- | --- |
| Rules | `AGENTS.md`, contribution guide, CI | gates, prohibitions, delivery |
| Behavior | PRD, business Test Flow, domain specs | current truth vs plan |
| Contracts | OpenAPI, GraphQL, protobuf, event schema | source, projections, compatibility |
| Data | DDL, migrations, schema registry | write Owner, transactions, rollback |
| Architecture | module docs, dependency rules | API/domain/persistence/integration boundaries |
| Runtime | config, deploy, runbooks, SLOs | environment, timeout, recovery |

Resolve conflicting sources to one canonical Owner. Do not add a third document to bypass a conflict.

## Owner discovery

Use files, imports, callers, and configuration to locate routes, handlers, application/domain services, persistence,
RPC/events, queues, caches, workers, authentication, tenancy, billing, errors, observability, external clients,
and acceptance entrypoints. Record allowed dependencies and prohibited access.

## Contract and runtime chain

For each public or cross-module contract record source definition, generation/publish command, provider projection,
consumer copy/client, compatibility policy, and business evidence. Confirm data write Owners, transaction and lock
boundaries, idempotency, cache truth, external timeout/retry, deployment order, migration windows, and rollback limits.

## Verification

Identify focused local checks, cross-Owner gates, CI/release gates, runtime setup, Owners, and trigger conditions.
Do not turn every available command into a fixed local checklist; record missing evidence as a gap.

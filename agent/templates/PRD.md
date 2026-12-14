# PRD — Domain Decomposition (L1)

> L1 owns intent, domain structure, scope, capability list, and success criteria; behavioral rules/triggers/I/O belong to L2, and detailed acceptance criteria belong to L3.
> `accepted` may only be granted by the User or Domain Owner; `<...>` denotes required placeholders.

## Identity

- ID: `PRD-<DOMAIN>-NNN`
- Source REQ: `REQ-...`
- Status: `draft | accepted | superseded`
- Owner / Accepted by:
- Supersedes: (`none` if not superseding a prior PRD)

## Goal and Background

- Goal: (one-sentence business goal and observable outcome)
- Background: (current facts, motivating trigger, existing constraints)

## Actors

| Actor | Goal | Observable Value |
| --- | --- | --- |

## Journeys

> User-facing journeys only; internal steps and trigger conditions belong to L2.

| Journey | Scenario / Entrypoint | User-Observable Outcome | Related CAPs |
| --- | --- | --- | --- |

## In Scope / Out of Scope

- In scope:
- Out of scope: (decided by)

## Success Outcomes

| Outcome | Verification Method | Related REQ / CAP |
| --- | --- | --- |

## Bounded Contexts

> Partition by invariants, data ownership, linguistic ambiguity, and rate of change; document both responsibilities and explicit non-responsibilities.

| Context | Responsibilities | Data & Invariants | Not Responsible For | Rate of Change | Classification |
| --- | --- | --- | --- | --- | --- |

## Aggregates

| Aggregate | Root | Entities / VO | Invariants | Transaction Boundary |
| --- | --- | --- | --- | --- |

## Domain Events

| Event | State Change | Consumers | Sync / Async | Idempotency Key |
| --- | --- | --- | --- | --- |

## Context Map

| Upstream | Downstream | Relation | Contract owner | Note |
| --- | --- | --- | --- | --- |

## Capability List

> List capability names, business value, and priority only; triggers, steps, and acceptance direction belong to L2.

| CAP ID | Capability | Context | Business Value | Priority | Covers REQ |
| --- | --- | --- | --- | --- | --- |

## Naming and Terms

> Single canonical definition point for domain terminology: one concept, one ID, one name, one-sentence definition, one Owner.

| Term ID | Name | Definition | Owner | Disallowed Synonyms |
| --- | --- | --- | --- | --- |

## Open Questions

| Q ID | Question | Impacted CAP | Decision Owner | Checkpoint |
| --- | --- | --- | --- | --- |

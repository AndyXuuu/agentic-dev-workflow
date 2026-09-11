---
name: ax-sdd
description: Apply Specification-Driven Development (SDD) to constrain Agent work that builds a Domain-Driven Design (DDD) model.
---

# SDD for DDD

SDD is the Agent control layer. It records observable behavior, ownership, boundaries, change deltas,
acceptance, and reconciliation. DDD is the business design layer. It defines bounded contexts, entities,
value objects, aggregates, services, events, invariants, and context relationships. SDD constrains what
may change and how it is accepted; DDD determines how behavior is modeled and implemented.

SDD Domains organize specifications. An SDD Domain may map to a DDD bounded context or capability, but
the terms are not interchangeable. `profile: domain-sdd` is an internal schema identifier.

## Progressive disclosure

Use the smallest sufficient read set:

1. **R0 — route:** read the project `AGENTS.md`, `sdd/manifest.json`, and `sdd/index/domains.json`.
  Return `out-of-sdd` when the project lacks explicit SDD-for-DDD adoption.
2. **R1 — domain closure:** when a behavior contract changes, read the primary Domain metadata, PRD,
   SPEC, Logic Flow, Test Flow, direct Contract/Data/Acceptance artifacts, and traceability.
3. **R2 — DDD decision:** when a model boundary, Aggregate, invariant, Context Map, event, or dependency
   direction changes, read the corresponding model sections and project Architecture artifacts.
4. **R3 — full model:** read the complete model and all affected closures for migration, rule or validator
   changes, ownership conflicts, or project-wide integrity review.

Report `read_level` and the actual files read. Progressive disclosure limits input size while preserving
all acceptance and reconciliation requirements.

## Core rules

- Use DDD to define the business model. Use SDD to constrain Agent decisions and verify observable results.
- Record material DDD boundary decisions in an accepted SDD Architecture, SPEC, Contract, or Data Delta.
  A new boundary becomes an accepted design change through a canonical artifact.
- Select DDD classes, folders, frameworks, CQRS, Event Sourcing, microservices, or repositories from project
  evidence. Simple CRUD may use a simple model and needs only behavior, data constraints,
  and acceptance.
- Start a new project with one general-purpose SDD Domain. Split only when an independent business outcome,
  distinct DDD model or invariant boundary, and traceable business Owner are present. Independent lifecycle,
  data, acceptance, low coupling, or change/release capability strengthen the case; independent deployment
  is optional. A Domain requires business evidence beyond a technical layer.
- Record each Domain's `business_owner` and `artifact_owner`; the Domain `owner` field is the artifact and
  routing Owner unless the project contract defines a more precise mapping.
- Scope Dictionary terms by Context/Domain. Same-named terms may represent different concepts.
- Record Aggregate Root, invariants, consistency and transaction boundaries, concurrency behavior, and
  cross-Aggregate coordination when business rules require them. Keep Application orchestration thin.
- Record Context Map relationship type, contract Owner, translation/ACL, communication, and failure recovery.
  `depends_on` is navigation metadata; Context Map records the relationship contract.
- Keep Domain Events internal to their context unless an Integration Event contract explicitly defines the
  external version, compatibility, idempotency, replay, and compensation behavior.

## Change control

Use `sdd/work/<change-id>.json` as the only active SDD work source. Store accepted Change Delta, frozen
work items, progress, and reconciliation state there; current artifacts hold verified truth.

- Known behavior, boundary, invariant, contract, data, or acceptance changes require an accepted Delta
  before implementation.
- New material domain knowledge discovered during implementation pauses affected items, updates the Delta,
  and re-freezes the packet before work continues.
- Implementation-only changes keep the accepted SDD scope.
- Agent Todo is a one-way projection of the packet. Rebuild it from the packet when missing or conflicting.
- Merge the accepted Delta into current artifacts only after implementation, Oracle evidence, traceability,
  and reconciliation pass; then delete the packet.

## Routing and acceptance

Choose one primary Domain from the Domain Index. Add an affected Domain only when its owned contract changes.
Use S1 for one Domain/Owner and S2 for cross-Domain, public contract, data, permission, security,
concurrency, migration, generated projection, external side effect, or release changes.

For S1/S2, confirm the canonical Owner, observable behavior, failure/recovery result, Requirement IDs,
Oracle IDs, Logic Flow coverage, and any required DDD model decisions. Return:

```text
status: out-of-sdd | accepted | gap | blocked
classification: S1 | S2 | null
read_level: R0 | R1 | R2 | R3
primary_domain: <id> | null
affected_domains: [<id>, ...]
closure: <actual files read>
requirements: [REQ-...]
oracles: [ORACLE-...]
work_id: <id> | null
work_status: not-required | draft | frozen | executing | blocked | ready-to-merge
blockers: <exact source or decision>
```

An `accepted` result authorizes implementation of the specified scope. Implementation, release, and project-gate
status require their own evidence. Use the project's existing SDD validation entrypoint; project tooling owns
CLI, generators, validators, bundlers, archives, and lifecycle.

## Canonical artifacts

Current artifacts contain verified behavior and boundaries only. Use PRD for purpose and journeys, SPEC
for observable rules and results, Logic Flow for stable collaboration and facts, Test Flow for business
proof, and technical artifacts for precise contracts, data, architecture, operations, and quality.

Every Requirement has one canonical Domain Owner and at least one owned Test Flow. Traceability lists the
artifacts that define or verify that Requirement; unrelated artifacts link through traceability when needed.
Use only project-owned validation and report the actual closure and evidence.

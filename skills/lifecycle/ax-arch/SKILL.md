---
name: ax-arch
description: Design module boundaries, data flow, contracts, migrations, and recovery for confirmed architecture decisions.
---

# Architecture

Design a maintainable change from verified current code. In a project adopting SDD for DDD, consume the selected
`ax-sdd` contract and add only architecture decisions named by that contract; do not open a larger design flow for
an L0 or S1 change.

## Discovery

- Read project rules, the accepted contract, relevant terms, existing similar behavior, Owners, callers, and the
  narrowest acceptance entrypoint.
- State verified facts, assumptions, alternatives, affected modules, data flow, contracts, migration, recovery,
  reuse, and rollback.
- Resolve every material assumption before encoding it in a contract or architecture artifact.

## DDD architecture

- Model bounded contexts, aggregates, invariants, events, ports, and dependency direction from business evidence.
- Record material model decisions in the accepted S2 Boundary Contract or its named project artifact.
- Keep application orchestration thin and protect aggregate invariants at the aggregate boundary.
- Treat deployment boundaries as optional evidence, not a definition of a bounded context.

## Delivery

Return the smallest design that satisfies the accepted behavior, with affected Owners, risks, and verification.
Limit the design to accepted scope, verified security needs, canonical documents, and approved compatibility layers.

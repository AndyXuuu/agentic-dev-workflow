---
name: ax-dev
description: Implement and verify the selected contract and design for non-trivial code changes.
---

# Development

Implement the accepted contract and design. Keep one active acceptance criterion and stop when it passes.

## Handoff

In a project adopting SDD for DDD, consume the accepted L0, S1, or S2 contract from `ax-sdd`. `ax-dev` owns
implementation only; contract routing and acceptance remain with the selected contract and project gates.

Before editing, confirm the accepted behavior/design, affected Owners and callers, reusable logic, acceptance
entrypoint, and resolved material assumptions. Return the dependent path when any boundary is missing.

Define verification from the selected contract's observable result. Keep one business-level check when internal
methods, helpers, classes, or components implement the same behavior; add a narrower check only for a distinct stable
contract, invariant, security boundary, migration, or confirmed regression.

## Implementation

- Follow local patterns and keep business rules in the established domain/service Owner.
- Preserve aggregate invariants, data ownership, dependency direction, permission checks, and external-call limits.
- Search before adding helpers, validators, mappers, wrappers, rules, or dependencies.
- Avoid duplicate identities, lifecycles, contracts, compatibility shims, and unapproved security controls.

## Acceptance

Run the narrowest business check that proves the observable result. Broaden for changed public contracts,
migrations, cross-Owner behavior, high-risk boundaries, or project gates. Report files, behavior, evidence, and gaps.

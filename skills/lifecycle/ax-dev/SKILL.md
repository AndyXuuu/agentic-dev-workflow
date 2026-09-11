---
name: ax-dev
description: Implement and verify accepted requirements and design for non-trivial code changes.
---

# Development

Implement the accepted contract and design. Keep one active acceptance criterion and stop when it passes.

## Handoff

In a project adopting SDD for DDD, consume the executable `ax-sdd` result. `ax-dev` owns implementation only;
Spec grading, Requirement and Oracle definition, Work Packets, and Todo state remain with `ax-sdd`.

Before editing, confirm the accepted behavior/design, affected Owners and callers, reusable logic, acceptance
entrypoint, and resolved material assumptions. Return the dependent path when any boundary is missing.

Define tests from the accepted business result and an independent oracle. Keep one business-level test when internal
methods, helpers, classes, or components implement the same behavior; add a narrower test only for a distinct stable
contract, invariant, security boundary, migration, or confirmed regression.

## Implementation

- Follow local patterns and keep business rules in the established domain/service Owner.
- Preserve aggregate invariants, data ownership, dependency direction, permission checks, and external-call limits.
- Search before adding helpers, validators, mappers, wrappers, rules, or dependencies.
- Avoid duplicate identities, lifecycles, contracts, compatibility shims, and unapproved security controls.

## Acceptance

Run the narrowest business check that proves the observable result. Broaden for changed public contracts,
migrations, cross-Owner behavior, high-risk boundaries, or project gates. Report files, behavior, evidence, and gaps.

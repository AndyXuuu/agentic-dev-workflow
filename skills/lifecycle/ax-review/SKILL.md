---
name: ax-review
description: Review delivery readiness, requirement fit, architecture, acceptance evidence, security, compatibility, release risk, and rollback.
---

# Delivery Review

Review the accepted scope against verified evidence. In an SDD-for-DDD project, consume the SDD reconciliation
result and use its Spec, Todo, and acceptance contracts as the source of truth.

## Review

- Confirm the implementation matches accepted behavior, DDD boundaries, Owners, contracts, data, permissions,
  security, concurrency, migration, external effects, and recovery semantics.
- Confirm each in-scope Requirement maps to a work item and Oracle, and each selected Oracle has business evidence.
- Check that current artifacts contain accepted truth only and that the work packet is ready for merge or is blocked.
- Review compatibility, observability, deployment, rollback, and residual risk only when the changed boundary requires it.
- Distinguish verified facts, assumptions, gaps, and follow-up debt.

## Result

Report readiness, affected files and Owners, actual acceptance evidence, unresolved blockers, residual risk, and
rollback or recovery information. Claim CI, release, production, or visual success only with matching evidence.

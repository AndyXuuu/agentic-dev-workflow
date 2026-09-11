---
name: ax-structure-review
description: Review code ownership, dependency direction, responsibilities, duplication, abstractions, state, effects, and maintainability.
---

# Code Structure Review

Review structure as a read-only activity; implement only when the user explicitly requests it. Use governance
reviews for AGENTS.md, Skills, orchestration, and workflow rules.

## Review scope

- Identify the real Owner of each changed responsibility and trace callers, dependencies, state, and side effects.
- Check protocol/UI boundaries, domain/service ownership, data writes, transaction and concurrency boundaries,
  dependency direction, abstraction fit, duplication, and local reasoning cost.
- Treat files over 500 lines and methods over 50 lines as review triggers. Classify generated, vendored, migration,
  schema, fixture, static-data, and declarative files before applying size signals.
- Recommend the smallest extraction or consolidation supported by evidence. Avoid mechanical splitting, forwarding
  layers, needless interfaces, deep inheritance, and broad rewrites.
- In DDD code, review bounded-context, aggregate, invariant, domain-service, event, and infrastructure boundaries;
  confirm that the accepted SDD contract records any material model change.

## Result

Report findings with file evidence, severity, impact, minimal remediation, verification, and residual risk. Separate
confirmed defects from assumptions and unrelated follow-ups.

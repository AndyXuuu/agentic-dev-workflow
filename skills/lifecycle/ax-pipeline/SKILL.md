---
name: ax-pipeline
description: Route non-trivial work through requirements, SDD for DDD, architecture, implementation, acceptance, and delivery.
---

# Software Engineering Pipeline

Use one critical path. Select Fast Path for explicit, local, low-risk work; otherwise use this workflow.

## Route

1. Read `AGENTS.md`, identify the primary Owner, and select the required Skills.
2. For a new project, establish its Owner with `ax-project-bootstrap` first.
3. Determine whether the project adopts SDD for DDD. Without adoption, use the project's canonical contract.
   With adoption, delegate Domain routing, Spec status, Change Delta, Logic Flow, Work Packet, Todo projection,
   and reconciliation to `ax-sdd`.
4. Consume the SDD result (`out-of-sdd`, `accepted`, `gap`, or `blocked`) as the contract source.

## Stages

1. Route the risk and Owner.
2. Clarify requirements with `ax-prd` when the canonical contract is missing or incomplete.
3. Design with `ax-arch` for ownership, contract, data, security, concurrency, migration, or recovery decisions.
4. Implement with `ax-dev` and affected discipline Skills.
5. Accept against the project contract or SDD Test Flow and Oracle.
6. Review and deliver when the changed risk requires it.

## Controls

- Keep current artifacts factual and active work in the SDD Work Packet.
- Stop only the dependent path when a material requirement, ownership, contract, data, security, or feasibility
  decision changes; update the owning contract before continuing.
- Before stopping a Work Item, apply the Intervention Control rules in `AGENTS.md`. Evidence/prerequisite
  waits use `intervention.type = none` and may remain blocked. Cross-workspace work uses an outbox/intake
  handoff and never asks the primary user. Only owner decisions, environment provisioning, release approval,
  or genuine user-choice ambiguity may create a pending intervention.
- Verify the narrowest stable business boundary. Broaden only for confirmed cross-Owner risk or project gates.
- Reuse valid evidence and inspect aggregate containment before repeating checks.
- Keep one canonical PRD, design, Spec, Test Flow, Todo, review, and delivery artifact for each topic.

The `ax-sdd` Skill and its model reference own all SDD-for-DDD semantics and fields. This Skill owns lifecycle
ordering only; SDD tooling and lifecycle state remain owned by `ax-sdd` and the project.

---
name: ax-prd
description: Turn ideas, bugs, or ambiguous requests into scoped requirements, journeys, risks, decisions, and acceptance criteria.
---

# Requirements and Outcome Contract

Use this Skill when the outcome, scope, actors, or acceptance are unclear, or when an S2 Boundary Contract needs
requirements discovery. Do not create an additional outcome document for an L0 task or an independently executable S1 slice. `ax-sdd`
owns tier routing; this Skill supplies only the missing outcome information.

## Output

Produce the smallest outcome contract needed by the selected tier: goal and observable outcome, current evidence,
actors, terminology delta when material, scope, acceptance criteria, risks, open decisions, and assumption status.
For S2, include the affected boundaries and required recovery or release decisions.

## Rules

- Separate desired outcomes from diagnoses and implementation proposals.
- Verify material premises or mark them as explicit decisions before using them as inputs.
- Register only concepts with observable identity, lifecycle, public/persistent contract, security/data boundary,
  or behavior-relevant naming collision.
- Keep one canonical Owner per outcome and link supporting contracts rather than duplicating rules.
- Keep requirements implementation-neutral unless a technical constraint changes the outcome or risk.

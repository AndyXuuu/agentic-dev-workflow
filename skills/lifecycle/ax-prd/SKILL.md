---
name: ax-prd
description: Turn ideas, bugs, or ambiguous requests into scoped requirements, journeys, risks, decisions, and acceptance criteria.
---

# Requirements

Clarify what to build before implementation. In an SDD-for-DDD project, delegate Domain routing, Spec grading,
Requirement/Oracle mapping, Change Delta, Work Packet, and Todo projection to `ax-sdd`.

## Output

Produce a compact requirement: goal and observable outcome, current evidence, actors, terminology delta, scope,
journey, functional and non-functional requirements, acceptance criteria, risks, open decisions, and assumption status.

## Rules

- Separate desired outcomes from diagnoses and implementation proposals.
- Verify material premises or mark them as explicit decisions before using them as inputs.
- Register only concepts with observable identity, lifecycle, public/persistent contract, security/data boundary,
  or behavior-relevant naming collision.
- Keep one canonical Owner per requirement and link supporting contracts rather than duplicating rules.
- Keep requirements implementation-neutral unless a technical constraint changes the outcome or risk.

---
name: ax-review
description: Review delivery readiness against the selected contract and its observable evidence.
---

# Delivery Review

Review the selected contract, not an assumed larger workflow. Confirm the implementation matches its tier, Owner,
scope, acceptance, verification, assumptions, and intervention state.

## Review by tier

- **L0 / Local:** confirm the smallest acceptance check and verification evidence; inspect only the changed Owner and
  adjacent boundary.
- **S1 / Slice:** confirm the Slice Contract's observable goal, in/out scope, acceptance, verification, assumptions,
  and any escalation trigger. Do not require unrelated Domain documents or project-wide completion.
- **S2 / Boundary:** confirm affected Owners/Domains, material decisions, changed API/data/security/integration/
  concurrency/recovery/release boundaries, acceptance evidence, and rollback or recovery.

## Controls

- Confirm the active contract is the only normative source for this change; treat project documents and generated
  outputs as derived evidence.
- For every blocked contract, verify the structured `intervention` matches the actual blocker. `none` means evidence
  or prerequisite waiting and contains no confirmation request; `cross_workspace` has outbox/intake evidence; pending
  intervention names its authority and close evidence. Recompute `needs_human_confirmation`.
- Distinguish verified facts, assumptions, gaps, and follow-up debt. Do not promote a gap to a blocker for unrelated
  work.

## Result

Report readiness, selected tier, contract ID, affected files and Owners, acceptance evidence, unresolved blockers,
residual risk, and rollback or recovery. Claim CI, release, production, or visual success only with matching evidence.

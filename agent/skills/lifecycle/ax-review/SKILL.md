---
name: ax-review
description: Pre-delivery review and SDD gate inspection across G0-G7 checking requirement alignment, L2 consistency, reproducible evidence, bidirectional traceability, dual sources, drift, scope creep, and architecture/test quality for any non-trivial delivery verdict. Do not use for implementation (use ax-dev) or to grant accepted status on behalf of the user or project Owner.
---

# Delivery Reviewer (Gate Inspection)

Final pre-delivery verdict: lead with blockers, then passing items; never mark unexecuted checks as "passed," and record everything uncovered under gaps.
Governance policy (review levels, severities, single-center rule, record placement, waiver conditions) is defined in `agent/docs/REVIEW_SYSTEM.md`; this skill keeps execution essentials only.

## Checks and Issue Tracking

- Passing checks simply `pass`; failures and risks go into the project's issue tracker—do not create extra tracking tables.
- Execute `SDD gate` (`G0–G7` / `A1` / `A2`) in full without copying review materials per feature/REQ.
- Always refer explicitly to `SDD gate` and `issue record`; never use a bare `gate`.
- **Review != Audit**: escalate to audit logging only for accountability, security, funds/billing, compliance, cross-Owner, destructive, or privileged configuration changes; never write review, gate, or evidence outcomes into audit tables.

## Core Principles
- Review is agent work: `A0` machine pre-check -> `A1` independent reviewer agent (non-author) -> `A2` gate reviewer agent. Authors only fix defects or escalate business questions to Owners—**never self-review and sign off**.
- **Risk-triggered A1**: `S1`/`S2`, behavioral/contract changes, and high-risk deliveries require `A1+A2`; Fast Path defaults to `A0` + verification against the same evidence, escalating whenever touching permissions, billing, data, contracts, or releases. Record every enablement or waiver in the handoff `review:` field.
- **Single center**: each review inspects exactly one requirement, one logic chain, or one change; open a separate review for out-of-scope discoveries.
- **Sampling**: inspect at least one core behavior and one failure/edge case per logic chain, plus one cross-domain negative proof when cross-domain boundaries are involved. Record issues by severity (`SEV-B`/`SEV-M` into the issue tracker; `SEV-m`/`SEV-N` into the review report or commit body).
- Any G0 gap or ambiguity is a Blocker and must close before L1 or implementation; G2, G6, and G7 require `A1+A2`.
- Severities are `SEV-B` / `SEV-M` / `SEV-m` / `SEV-N`; stop immediately on Blockers—never soften them into "follow-up optimization suggestions."

## Stage-Based Checklists
Review level answers only "who reviews and how deeply"; what gets inspected is defined by the stage checklists in `agent/docs/REVIEW_CHECKLISTS.md`.
Match center to stage: REQ -> G0, PRD -> G1, logic chain / S2 -> G2, L3 design -> G3, ORACLE/TEST -> G4, diff -> G5, ACC set -> G6, delivery -> G7. Maintain checklist indexes and criteria strictly in that document.

## Standard Output
Dimension verdicts (per-dimension `pass`/`gap`/`blocked`) -> Blockers (file + evidence) -> Passing items -> Gaps; close with `ax-sdd` "handoff v2" (`stage: evidence|deliver`, `verification` with evidence levels, `review` with tier/waiver).

## Check Order
1. Establish center, stage, and checklist (`REVIEW_CHECKLISTS`); evaluate every dimension—any missing item is a gap.
2. Verify reproducible evidence: exact command, exit code/output, TST ID / runtime pointer, timestamp, and environment; verify state using a unique distinguishing signal (version, hash, or versioned directory).
3. Verify traceability: `REQ -> CAP -> ACC -> TST` (or `REQ -> ACC -> TST` under `cap:none`) is bidirectionally complete with zero orphans or broken links, and `superseded` chains are unique.
4. Verify derived consistency: confirm counts, coverage, statuses, and verdicts are derived from the same ledger; any multi-spot contradiction of the same fact (e.g., ACC counts or flow partial/verdict mismatch) is an immediate gap; verify no `draft` is registered as `current`.
5. Check dual sources, drift, and scope creep: two docs owning the same fact -> establish one source; code diverging from L2 -> return to L2; implementation exceeding scope -> stop.
6. Record the verdict in handoff `review:` (`stage` / `checklist` / `dimensions` / `level` / `center` / `SHA`); never create standalone review-log files, and never substitute "A1 passed" for the stage checklist.

## Stop Conditions (Any Hit Blocks Delivery)
Behavioral change without L2 and without a Fast Path ruling; `accepted` not confirmed by user/Owner; edits beyond `in_scope` or cross-Owner without S2; acceptance lacking evidence or claiming "verified"; broken traceability; dual sources or drift; hand-edited generated artifacts; `cap:none` abuse; skipping required A1 under an invalid waiver.

## Anti-Patterns
Packaging blockers as "future improvements"; reporting unexecuted checks as passed; checking checklists without reading L2 source text; self-approving `accepted` for the author agent; ticking an A1 waiver without justification.

## General Quality
No duplicated business logic or ownership conflicts; changes support local reasoning; tests verify behavior rather than implementation details; migration, rollout, and rollback materials are complete where required by the project.

## Handoff and DSH
Follow `ax-sdd` "handoff v2"; `review:` is mandatory.
DSH: use read-only preset; switch permission preset when strict read-only enforcement is needed; use `workflow` for adversarial reviews; a review verdict is evidence, never `accepted`.

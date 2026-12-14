---
name: ax-pipeline
description: End-to-end software engineering orchestration (SDD v2) mapping G0-G7 gates to L0-L4 artifacts and lifecycle skills across intake, domain decomposition, specification, contract design, test-first, implementation, evidence, and delivery. Use for non-trivial features, bugs, refactors, and high-risk deliveries; do not use for clear, localized, low-risk Fast Path changes (run Fast Path directly without expanding the pipeline), replacing project release workflows, or self-approving accepted status.
---

# Software Engineering Pipeline (SDD v2 / v0.8)

For non-trivial changes, determine the track first, then advance gate by gate; if any exit criterion is missing, stop at the current gate.

## When to Use / Not Use
Use: Orchestrating non-trivial features, bugs, refactors, and high-risk deliveries.
Do not use: Localized, low-risk changes eligible for the Fast Path (do not expand the pipeline); never replaces project release workflows (use `ax-release`).

## Standard Outputs (Stage -> Gate -> Artifact -> Skill)
| Stage | Gate | Artifact | Skill |
| --- | --- | --- | --- |
| 0 Intake | G0 | L0 REQ, routing | `ax-prd` |
| 1 Domain | G1 | L1 (optional), CAP ownership | `ax-prd` |
| 2 Spec | G2 | L2 S1/S2 accepted | `ax-sdd` |
| 3 Contract | G3 | L3 CONTRACT/DATA/FLOW/MODULE (by trigger) | `ax-arch` |
| 4 Test-first | G4 | ORACLE+TEST (`slices/<id>/`), red-before-green evidence | `ax-test` |
| 5 Implement | G5 | Code + generated artifacts (Owner paths and slice dir) | `ax-dev` |
| 6 Evidence | G6 | Per-ACC evidence + evidence level | `ax-test` / Lead |
| 7 Deliver | G7 | Complete traceability, `delivery/<domain>.md` updated, S1 slice merged into domain current and cleaned up | `ax-review` / Lead |

The S1 minimum set is five artifacts (`REQ`/`SPEC`/`ORACLE`/`TEST`/`DELIVERY`); add others strictly by trigger without creating empty documents.
Review each stage against the corresponding checklist in `agent/docs/REVIEW_CHECKLISTS.md`; `A1`/`A2` govern review tier, not a substitute for stage checklists.

## Execution Order
1. Route: Fast Path (no spec written) vs. SDD (author L2 and obtain acceptance); default to SDD when ambiguous.
2. L0 -> L1: register REQ, partition slices, and perform DDD decomposition + CAP registration when needed (see `ax-prd`).
3. L2: author spec and get acceptance; S1 may combine acceptance of SPEC/ORACLE/TEST in one approval, whereas S2 approves separately (see `ax-sdd`).
4. L3: contract-first placement per `ax-arch`; mark `N/A` if no contract changes apply.
5. Test-first: 7-field ACC -> TST -> capture red-before-green; 6. Implement in strict `ax-dev` order; 7. Classify evidence per `ax-test`; 8. Review delivery per `ax-review`.

## Stop Conditions
L2 not `accepted`, S1 combined acceptance missing, scope exceeded, evidence mismatch, cross-Owner or shared boundary not upgraded to S2, slice colliding on shared files, or release authorization required—stop and record (which layer stopped, what is missing, who decides, and which gate resumes execution).

## Domain Routing and Change Control
Frontend -> `ax-frontend` (UI, state, design system, accessibility); Backend -> `ax-backend` (contracts, data ownership, consistency, security); Full-stack / multi-repo uses both, registering a single source-contract Owner while consumers hold derived projections only.
Project stacks, paths, commands, and business rules come solely from project `AGENTS.md` and source code—never bake them into global skills.
Mid-flight requirement or architecture change: pause coding -> restate the change -> identify impacted L1/L2/contracts/data/tests/ledgers/releases -> update affected layers and obtain re-acceptance -> resume from the earliest impacted gate.

## Anti-Patterns
Turning a Fast Path fix into heavyweight documentation; skipping G1/G2 to code immediately; self-approving `accepted`; running full CI on every local edit loop; checking stage names without verifying gate exit criteria.

## Handoff and DSH
- Handoff follows `ax-sdd` "handoff v2"; Fast Path uses a 4-line report (root cause / change / single reproducible evidence / remaining risks).
- DSH mapping: requirements/architecture -> `ax-arch` (read-only + plan mode); implementation -> `ax-dev`; testing -> `ax-test`; delivery review -> `ax-review` (read-only); multi-stage/parallel/structured runs use `workflow` (template `references/pipeline.workflow.js`, hooks `phase`/`log`/`agent`/`pipeline`/`parallel`, returning commands and evidence).
- Parallel discipline: after dispatching workers, the Lead continues non-overlapping independent work (tooling, docs, another domain) and collects results in later turns rather than idling.
- Wait discipline: wait only for results that genuinely block the next step (`wait_agent` <= 60s); on timeout, advance independent work and collect on the next turn rather than hanging the Lead on long waits.

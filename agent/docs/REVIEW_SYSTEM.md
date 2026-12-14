# Review System (Agent-Led × Tiered & Staged)

> Applies to: S1/S2 deliveries, behavior/contract changes, and Fast Path fixes requiring a record. Review is **the Agent's job**;
> tiered by risk by default (see §2.1): high-risk work requires independent Agent review, while low-risk work needs only A0 + same-evidence verification so Fast Path never turns into a review bureaucracy.
> Review is blocking: do not advance to the next stage until the current stage passes. Record current facts only; Git holds the history.
> **Single-Center Principle**: every review revolves around a single focal center (one requirement, one logic chain in one domain, one contract/data change, or one delivery unit); never mix unrelated topics into one review.
> **Stage checklists** live in `agent/docs/REVIEW_CHECKLISTS.md`: `A0`/`A1`/`A2` decide *who reviews and how deeply*, `OWNER-D` decides *who makes business calls*, and the stage checklist defines *what gets checked*.

## 0. Review Units (Fix the Center Before Reviewing)

| Review Unit | Center | Boundary | Checklist |
| --- | --- | --- | --- |
| Requirement Review | One REQ / one slice intent | Review gaps, scope, and acceptance intent only; not implementation | `G0/REQ-v1` |
| Domain Review | One domain's PRD + its REQ set | Review domain boundaries, CAP coverage, REQ aggregation, terminology, and scope only | `G1/DOMAIN-v1` |
| Spec Review | **One logic chain** in one domain (rule cluster + matching ACCs) | Review this chain's rules/IO/invariants/criteria only; do not expand to the whole domain | `G2/SPEC-v1` |
| Design / Contract / Data Review | One L3 artifact (`DATA`/`CONTRACT`/`FLOW`/`MODULE`) | Review projection alignment, source contract, data Owner, compatibility/migration/rollback only | `G3/L3-v1` |
| Test Review | One `ORACLE`/`TEST` slice | Review `ACC→TST`, assertion sources, negative proofs, and evidence layers only | `G4/TEST-v1` |
| Implementation Review | Diff for one behavioral change | Review this change and its tests only; no drive-by refactors | `G5/CODE-v1` |
| Evidence / Delivery Review | ACC set for one delivery unit | Review this unit's `ACC→Evidence→Ledger` only | `G6/EVID-v1`, `G7/DELIVER-v1` |

- State upfront before starting: `center / scope / input artifacts / expected verdict`; log out-of-scope findings under "Out-of-Scope Observations" and open a separate review unit.
- Never produce sprawling "full audit" reports; split large domains by logic chain and issue separate verdicts.
- Only security, data-corruption, or production-outage risks may escalate across boundaries immediately—and even then, log them separately without polluting the current unit's verdict.
- Multiple units may be dispatched in parallel to distinct review Agents, each issuing an independent `pass`/`blocked` verdict.

## 1. Roles (Who Reviews, Who Decides)

| Role | Responsibilities | Constraints |
| --- | --- | --- |
| Author Agent | Authors artifacts/code, answers clarifications, fixes review findings | **Never reviews its own output**; never self-approves |
| Machine Gate | Validators / tests / scripts | Structural and executable checks only; never judges semantics |
| Review Agent (Independent) | Reviews against checklists; outputs `SEV-B`/`SEV-M`/`SEV-m`/`SEV-N` findings with evidence | Must run in a separate context from the author; read-only; may suggest fixes without editing artifacts |
| Gate Review Agent | Lead / independent reviewer; aggregates findings and rules `pass`/`blocked` | High-risk changes require cross-review across a different model or session |
| Decision Owner (Human) | Business-fact calls, requirement clarifications, `accepted` | Makes business trade-offs only; does not perform formatting or semantic review |

In one sentence: **machines scan first, Agents review, Agents verify gates, and humans decide business facts and acceptance.**

## 2. Review Levels (Agent Review Depth)

| Level | Executor | Trigger | Notes |
| --- | --- | --- | --- |
| `A0` Machine Pre-Check (on demand) | Validator (`--all`) / tests / scripts | Migrations, bulk cleanup, delivery spot-checks | Failure blocks immediately; not a per-edit gate |
| `A1` Independent Agent Review | Independent review Agent | Before every `accepted` and every implementation delivery | Mandatory; outputs structured findings; never self-review |
| `A2` Gate Agent Review | Lead / independent reviewer Agent | G0/G2/G6/G7; cross-domain/auth/billing/data/release | High-risk changes require a different model/session cross-review |
| `OWNER-D` Owner Decision (not a review level) | Business Owner (human) | Business ambiguity, scope/priority trade-offs, `accepted` | Does not perform line-by-line format review |

**Levels and content are orthogonal**: `A0`/`A1`/`A2` are review levels, while `OWNER-D` is an Owner decision (not a level); what gets checked is governed by the stage checklists in `REVIEW_CHECKLISTS.md`. The same level loads different checklists at different stages—passing A1 at one stage never substitutes for another stage's checklist.

Authors have no "self-review pass" gate; **whenever A1 is enabled, a non-author Agent must execute it** (a separate context or subagent session suffices).

**Timing of independent verification**: execute A1 **once after** spec/requirement changes are complete (not on every edit or every commit); run the machine validator only during migrations, bulk cleanups, or suspected structural drift—never as a substitute for A1 semantic verification.

### 2.1 A1 Waivers (By Risk, Not Process Ritual)

| Change | Default Review | Escalation Trigger |
| --- | --- | --- |
| Fast Path defect fix (no business semantic change) | A0 + author proof (same before/after evidence) | Touches auth, billing, data, contracts, cross-Owner, or release |
| Pure docs / templates / rule wording | A0 or human spot-read | Alters rule semantics or gates |
| S1/S2, behavioral or contract change, high-risk delivery | A0 + A1 + A2 | Cross-model / cross-session review for high risk |

A waiver never waives proof: evidence levels, traceability, and the no-bypass rule still hold; record the waiver rationale in the handoff or delivery note.

## 3. Stages (What Agents Check & Exit Criteria)

| Stage | Review Target | Stage Checklist | Exit Criteria | On Failure |
| --- | --- | --- | --- | --- |
| G0 Intake | REQ | `G0/REQ-v1` | No `blocked` across six dimensions; A2 gate pass; `admitted` | Log Open Question for Owner decision; block entry to L1 |
| G1 Domain | PRD (optional) | `G1/DOMAIN-v1` | No `blocked` on domain boundaries, REQ aggregation, CAPs, or success criteria; Owner confirms business facts | Return to REQ/PRD |
| G2 Spec | L2 SPEC / S2 | `G2/SPEC-v1` | Closed rule–criteria–evidence loop, no placeholders, cross-domain escalated to S2; A1 independent check + A2 gate + Owner `accepted` | Block; do not implement |
| G3 L3 | DATA/CONTRACT/FLOW/MODULE | `G3/L3-v1` | Single source contract, clear data Owner, projections aligned with L2 | Return to L3 |
| G4 Test-first | ORACLE/TEST + source contracts | `G4/TEST-v1` | Seven ACC fields, executable TSTs with FLOW attribution, source contracts updated & generated first, Red Evidence or gap declaration | Do not implement |
| G5 Code | diff | `G5/CODE-v1` | Owner paths only, generated boundaries untouched, structure/concurrency/idempotency/test quality verified | Fix and re-review |
| G6 Evidence | Evidence & ledger | `G6/EVID-v1` | Every ACC reproducible with honest level; unverified explicit; A1 + A2 | Cannot mark `done` |
| G7 Deliver | Traceability / ledger / rollback | `G7/DELIVER-v1` | Complete traceability, consistent ledger, rollback materials, review conclusions & issue placement complete; A2 + Owner | Return to owning layer |

Stages may be compressed for small changes but never skipped; G0 clarification, G2 criteria, and G6 evidence are non-negotiable.

## 4. Severities & Blocking

| Level | Meaning | Handling |
| --- | --- | --- |
| `SEV-B` Blocker | Requirement gap/ambiguity, behavior/contract/auth/billing/data mismatch, missing criteria, fabricated evidence, dual source | Halt immediately; no progress until fixed and re-reviewed |
| `SEV-M` Major | Boundary, structural, or test-coverage deficiency | Must close before delivery |
| `SEV-m` Minor | Wording, naming, or non-blocking improvement | Log; may follow up later |
| `SEV-N` Nit | Style suggestion | Optional |

**Work ordering**: the prioritized issue list is the sole source of work ordering (`SEV-B > SEV-M > SEV-m`, tie-broken by blocking/dependencies). REQ `Priority` is baseline metadata only and does not drive execution order; without a separate scheduling system, REQs do not need to be bucketed into `P0–P3`.

Review Agents must cite `file:line / evidence / recommendation`; never disguise a Blocker as a "future optimization suggestion".

## 5. Requirement Clarification: Owners Decide Business Facts Only

- When a Review Agent finds ambiguous goals, unclear scope, undecidable acceptance, or missing authority → log an **Open Question** (ID, question, impact, decision-maker, `needed-by`).
- An open Blocker question halts progress: do not enter PRD/SPEC/implementation, and never substitute assumptions.
- **Decision-makers answer business facts only** (what is wanted, scope, priority, rule trade-offs, acceptance); never ask them to review formatting, wording, or implementation details.
- Write clarified conclusions back into REQ (`Goal`/`Constraints`/`Acceptance intent`); remove the open status upon closure without retaining edit history.
- Only non-blocking questions may proceed under explicit assumptions, with a checkpoint and escalation trigger attached.

## 6. Review Loop (Agent-Led)

```
Artifact / Code Change
  → Fix center / stage / checklist (REVIEW_CHECKLISTS)
  → A0 Machine pre-check (on demand; fail-fast)
  → A1 Independent Review Agent (read-only; per-dimension pass/gap/blocked + SEV-B/SEV-M/SEV-m/SEV-N + evidence)
  → Author Agent fixes (fix only, no arguing; never delete or weaken criteria)
  → Re-review (same or fresh A1; all blocked/Blockers must close)
  → A2 Gate Review Agent checks checklist coverage, evidence, and verdicts (does not redo A1 semantics)
  → Owner decides business facts / acceptance only
```

- The Author Agent has only two valid responses to findings: fix them, or escalate a business-fact question to the Owner.
- Forbidden: author self-approval, Review Agent editing artifacts directly, citing "tested" in place of evidence, downgrading Blockers to suggestions.

## 7. Review Conclusions & Issue Placement (No Persisted Review Records)

- **Never persist review records to disk**: do not create `REVIEW_RECORD` files or `docs/audit/reviews/` directories; review outputs are not archived as standalone files.
- **Conclusion placement**: write `stage` / `checklist` / `dimensions` (per-dimension `pass`/`gap`/`blocked`) / `level` / `center` / `SHA` / reviewer / decision (`pass`/`blocked`) into the handoff `review:` field or commit body.
- **Issue placement**: log `SEV-B`/`SEV-M` in the open-issues entry point (`docs/open-issues.md`); put `SEV-m`/`SEV-N` in the report or commit body.
- **Live verification**: every review must verify the live SHA and artifact counts (`coverage`/`flow`/`ACC`) on the spot—never cite stale conclusions that disagree with the current workspace. Historical review files under `docs/audit/` are archives only, never live inputs.
- Review conclusions do not enter `sdd/` and never substitute for Owner `accepted`.

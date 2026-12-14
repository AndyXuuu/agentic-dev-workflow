---
name: ax-sdd
description: Spec-Driven Development (SDD v2) workflow that turns requirements into L0 REQ -> L1 domain breakdown -> L2 specs (S1 single-domain / S2 cross-domain boundary) -> L3 standard artifacts -> L4 code and evidence, requiring acceptance before implementation and closing with ORACLE criteria, TST cases, bidirectional traceability, and G0-G7 gates. Use for changes to business features, rules, I/O, external contracts, or cross-owner semantics; not for quick bug fixes or local tweaks (Fast Path), requirement intake (ax-prd), or L3 design (ax-arch).
---

# Spec-Driven Development (SDD v2 / v0.8)

In one sentence: **turn business specifications into verifiable text first, then implement and accept strictly against the spec**, so executing the same requirement ten times produces the same outcome.
Fast Path fixes defects without writing specs; SDD defines business behavior and requires a spec first; when in doubt, treat the task as SDD.
Specs record current truth only (current behavior and current design)—never changelogs, revision history, "old vs. new" comparisons, or migration provenance; history lives in Git.

## SDD Integrity

SDD engineering must remain complete: business behavior always follows this Skill's artifact chain, acceptance rules, and gates. Never reduce SDD's spec, Flow, contract, test, or evidence requirements based on project phase or "feature-level checks".

## When to Use / Not Use
Use for: changes to business features, business rules, inputs/outputs, external contracts, or cross-Owner business semantics (any business-driven DB migration lives inside that business SDD's L3 `DATA` artifact or S2 migration section).
Do not use for:
- Bug fixes, local implementation tweaks, or dependency/config adjustments—use Fast Path (one fix + one reproducible piece of evidence + short report);
- Pure technical migration plans, traffic cutovers, or operational recovery that do not alter business semantics—use a single-file execution plan (e.g., `docs/ops/<topic>-plan.md`, deleted/archived when finished) and **never create standalone `REQ` or `sdd/slices/`**;
- Backfilling black-box tests for live services—attach criteria and test cases directly to the protected domain's `sdd/specs/<domain>/{oracle,test}.md` (or reverse-align that domain spec if missing), and **never create a standalone "testing SDD" slice**.

## Artifact Chain and Fixed Outputs
L0 REQ (intent & source) -> L1 PRD (optional: domain structure) -> L2 SPEC (single source of behavioral truth) -> L3 projections (ORACLE/TEST/DATA/CONTRACT/FLOW/MODULE) -> L4 evidence (DELIVERY). Conflicts are resolved in favor of L2; never edit specs to match code.
- Section shapes follow templates: S1/S2 in `templates/SDD_SLICE.md` / `templates/SDD_BOUNDARY.md`; domain in `templates/SPEC_DOMAIN.md`; L3 criteria/test/data/logic in `templates/ORACLE.md` / `TEST_PLAN.md` / `DATA_MODEL.md` / `LOGIC_FLOW.md`; L4 in `templates/DELIVERY.md`.
- **S1 minimal set** = five artifacts: REQ + SPEC + ORACLE + TEST + DELIVERY; add others only when triggered, never create empty documents.
- **S2** captures cross-domain deltas only: boundary table, cross-domain contracts/events, failure responsibility, compatibility & rollback, boundary invariants, and references to both domains' ACCs; never duplicate either domain's rules or criteria text.

## Single SDD Standard

All projects use the same `sdd/` schema, directory layout, artifact types, and G0–G7 gates; projects may only supply Owners, tech stack, commands, and generated boundaries—never a project-specific SDD profile or an alternate path layout. Existing divergent structures are treated as migrations, never coexisting permanently.

## Draft, S1 Slice, Current Isolation, and Closure

- `current` holds domain-level accepted truth; active S1 slices (`sdd/slices/<S1-id>/`) and S2 drafts describe only the pending delta and must not modify `current` specs before acceptance.
- A draft's `status` must remain `draft`; agents must never self-approve `accepted`.
- **S1 delivery closure (mandatory at G7)**: once an S1 passes G6 verification, merge its stable rules, IO, invariants, ACC, TST, DATA, and FLOW into domain-level `specs/<domain>/{spec,oracle,test}.md`, `data/<domain>.md`, and `flows/<domain>.md`, update `traceability.json` and `delivery/<domain>.md`, and **delete the closed `sdd/slices/<S1-id>/` directory (history stays in Git)**. Leaving `done` slices around creates dual sources of truth and is strictly prohibited.
- **S2 archiving**: after `accepted`, merge into `current` and archive the draft per the project's `AGENTS.md` registration/merge mechanism.
- Production code and `current` artifacts remain frozen until `accepted`; drafts/slices are not a second source of truth—on conflict, `current` represents live state and pending slices/drafts represent proposed deltas.

## Derived Facts and Structural Pre-Checks

- Counts (REQ/ACC/TST/FLOW), coverage status, and verdicts must be derived from IDs, ledgers, or checkers; never hand-maintain them across multiple documents.
- Before Owner review / `accepted`, verify: IDs exist, REQ/CAP/ACC/TST/FLOW bidirectional references resolve, counts align, status matches verdict, and no `draft` is registered as `accepted`/`current`.
- A structural check failure is a blocking gap; claiming "the design is semantically complete" never overrides a structural contradiction. If a project lacks a validator entrypoint, recompute via project scripts and record the evidence.

## Directories and Files (R7)
`sdd/index/{domains,modules}.json`; `sdd/slices/<S1-id>/{spec,oracle,test}.md`; `sdd/specs/<domain>/spec.md`; `sdd/contracts/S2-<slug>.md`; `sdd/data/<domain>.md`; `sdd/delivery/<domain>.md`; `sdd/traceability.json`.
One directory per slice, with no shared slice-level files; S1 ID = directory name; while active, ORACLE/TEST live inside the slice and fold back into domain-level `specs/<domain>/{oracle,test}.md` at G7 before deleting the slice directory; DELIVERY always appends at the domain level.

## Required L2 Spec Sections
`id`/`status`/`owner`, `goal`, `terms`, `rules`, `io` (>=1 concrete example), `invariants`, `in_scope`/`out_of_scope`, `acceptance` (verdict summary + ACC-ID only), `verification`, `assumptions`, `intervention`.
Group logic chains by CAP: trigger/preconditions, steps & state, outputs, error outputs, and invariants—behavioral descriptions, not implementation steps.

## ORACLE: Acceptance Criteria (Sole Decidable Source in L3)
```text
### ACC-<DOMAIN>-NNN — <Title>
- Passes when: <observable fact>
- Fails on: <mandatory failure conditions, including paths that must not succeed>
- Where: <response / log / metric / database state / UI state>
- Evidence: <command + exit code + TST ID or evidence pointer>
- Evidence level: automated | manual | unverified
- Protects: <REQ-ID / CAP-ID>
- Negative proof: must | should | exempt — <proof, or exemption rationale and approver>
```
Evidence levels: `automated` (command + exit code + TST) / `manual` (executor, timestamp, observable output, reviewer) / `unverified` (gap pointer; cannot be marked `done`).
The reviewer for manual evidence may be a **non-author agent session** (record the session/subagent identifier) rather than a second human; the author still must not self-review.
Negative proof: `must` for auth/billing/consistency/idempotency; `should` for other key criteria; `exempt` requires rationale and approver.

## TST: Tests (L3; See `ax-test` for Admission, Layers, and Assertion Quality)
```text
### TST-<DOMAIN>-NNN — <Title>
- Protects: ACC-<DOMAIN>-NNN
- Flow: FLOW-<DOMAIN>-NNN (Node #n; if no flow, write `none` + `not-required` rationale)
- Preconditions / Observable checks / Boundary cases
- Evidence layer: BlackBox | Browser | Manual (legacy Integration counts as BlackBox; adding new Unit tests is prohibited)
- Evidence level: automated | manual | unverified
- Assertion source: spec | contract | fixture | bug report
- Verification: <copyable command + expected exit code / key output>
```
- Assertions derive from criteria, contracts, invariants, or known counterexamples—never reverse-engineered from implementation constants. All behavioral tests are external black-box tests driven by `FLOW` (or `not-required` single-step `ACC`); adding new internal unit tests or retrofitting tests after implementation is prohibited. Organize tests per slice `test.md`.

## CAP Ownership and Traceability
Domains with an L1 PRD register CAPs in the PRD; S1 slices without a PRD register CAPs in the slice or declare `cap: none` and collapse the chain to `REQ -> ACC -> TST`.
With a PRD, trace `REQ -> CAP -> ACC -> TST -> evidence`: every REQ has >=1 ACC, every ACC has >=1 TST, every TST points back to an existing ACC, and evidence resolves. Orphans or broken links fail the check; IDs are scoped per domain and never reused. Numbering ranges: domain 001–099, slices 100–999 (segmented per slice).
Planned evidence is allowed pre-implementation (`level: unverified|planned` + expected/reason/owner); G6 and delivery require `automated` or `manual`.
Run `validate-sdd` on demand for structural spot checks (domain spec Rules<->Acceptance bidirectional alignment, resolvable S2 ACC references); it is not required as a per-change gate.

## Content Quality (G2)

Self-check L2 specs against `G2/SPEC-v1` in `agent/docs/REVIEW_CHECKLISTS.md`; reviewers evaluate dimension by dimension (atomic rules, complete conditions, concrete IO examples, invariants, all seven ACC fields, current truth only, cross-domain boundaries, single source of behavior).

## Execution Order and Gates
States: `draft -> accepted -> executing -> done` (exceptions: `blocked`, replaced: `superseded`). Progression order: SPEC accepted -> ORACLE accepted -> TEST accepted -> executing -> done.
**Combined S1 acceptance**: a single Owner approval may flip SPEC/ORACLE/TEST states together and record one acceptance event; S2 and cross-domain changes are approved separately. Only the user or project Owner may grant `accepted`—agents never self-approve. Once `accepted`, `rules`/`io`/`acceptance`/`verification` are frozen.
Reviews are agent-led: A0 machine pre-check -> A1 independent non-author agent review -> A2 gate-agent review; the author only fixes defects or escalates business decisions to the Owner. G0 gaps/ambiguities are Blockers (see `agent/docs/REVIEW_SYSTEM.md`).

| Gate | Exit Criteria (Decidable) | Approver |
| --- | --- | --- |
| G0 Intake | REQ complete; observable goal; SDD vs. Fast Path route decided | Lead |
| G1 Domain | L1 accepted: domain split, glossary, capability list, scope, success criteria (compressible for small requests) | Product / Domain Owner |
| G2 Spec | L2 accepted: rule-criteria-evidence loop closed, no placeholders, cross-domain elevated to S2; independent verification passed | Domain Owner (user confirmed) |
| G3 Contract | Source contract updated and projections generated; mark N/A with rationale if no contract change | Implementer |
| G4 Test-first | Acceptance tests exist; pre-implementation failure evidence (Red) or non-automatable gap declared | Implementer |
| G5 Implement | Edits confined to Owner paths; cross-domain via S2; generated boundaries untouched by hand | Implementer |
| G6 Evidence | Every ACC has reproducible evidence + evidence level; `unverified` items explicitly flagged | Lead (+ CI) |
| G7 Deliver | Bidirectional traceability complete, L3 synced, ledger updated, S1 slice folded into domain `current` and deleted, superseded specs marked/archived | Lead / User |

## Independent Verification (Upon Completing Spec/Requirement Changes)

Run one independent verification **after completing** any L0/L1/L2 change (not on every edit or commit):

1. Executed by a **non-author** agent or separate session reading the raw L2 spec + ACC/TST + evidence and checking against G2/G6 checklists;
2. Outputs `pass|blocked` plus SEV-B/SEV-M findings (`file:line` + evidence), recorded under `review:` in the handoff (do not create a separate review record file);
3. The author only applies fixes or escalates business decisions to the Owner and never self-reviews; `accepted` remains exclusively with the user/Owner;
4. For automated structural checks, run `validate-sdd --all sdd` only during migrations, bulk cleanups, or structural drift spot checks—not as a per-change gate.

## Read Levels and Intervention
Naming convention: L0–L4 = artifact layers, G0–G7 = gates, R0–R3 = read levels (within the read section, bare R-numbers refer to read levels).
R0: rules / domain index / module index (routing); R1: selected domain L1/L2 and direct evidence (single domain); R2: affected domains' contracts, data, permissions, integration, and recovery (cross-domain); R3: full model (integrity / migration / ownership). Read only the current layer + direct upstream + domain index, and report the exact files read.
`intervention` starts at `{"type":"none","status":"not-needed"}`; set non-none only for authority, environment, release, or user choice (`owner_decision` / `cross_workspace` / `environment_provision` / `release_approval` / `user_choice`).

## Stop Conditions
L2 not `accepted`, scope exceeded, evidence failing to match acceptance criteria, or discovering cross-Owner/shared boundaries mid-implementation—stop and return to the corresponding layer. Record the stop: layer stopped at, what is missing, who decides, and the re-entry gate upon resumption.

## Anti-Patterns
1. Using a change name or temporary prefix as a requirement or domain name, or creating a change before requirements are clear.
2. Stuffing decision archaeology into specs; turning acceptance files into release logs; registering the same artifact in multiple places or repeating fields across layers.
3. Writing internal per-method unit tests, retrofitting tests after implementation, or deriving expectations from implementation constants; writing criteria without verification, or rules without criteria.
4. Relying on diagrams without textual rules; mistaking pages/routes/endpoints for completed features; using a lightweight process to disguise schema/interface/cross-domain changes.
5. Editing dual sources in parallel during migration; leaving delivered S1 slices alongside domain specs; quietly editing specs to match code.

## handoff v2
```text
stage: intake | domain | spec | contract | test | implement | evidence | deliver
status: routed | accepted | blocked | escalated | done
tier: S1 | S2 (use L0 | L1 during requirement stages)
contract / artifacts / owner / read_level / closure / business
ids: <REQ/CAP/ACC/TST; write cap:none if no CAP>
acceptance: <observable pass/fail summary>
verification: <command, exit code, evidence level, TST ID / evidence pointer>
review: A0 | A1 | A2 (include reviewer agent session ID when A1 is used; state exemption rationale if exempt)
intervention / gaps
```

## DSH Mapping
- For business tasks, author and get acceptance on the spec via this Skill first, then advance stages through `skill: ax-pipeline`; do not load this Skill for bug fixes.
- Use `ax-arch` / `ax-review` presets for read-only stages; switch to a read-only permission preset when strict read-only enforcement is needed.
- Parallelism discipline: continue non-overlapping independent work after dispatching; use `wait_agent` only when genuinely blocked on the next step, and cap at <=60s.
- `verification` must be runnable or explicitly referenced with an evidence level—never write just "verified". Subagent (`subagent`/`workflow`) output is evidence that the primary agent audits against the spec, not acceptance by itself.

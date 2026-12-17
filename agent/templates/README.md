# templates — Template Directory (v0.7)

> Aligned with `SDD_METHOD` v0.7. Templates define artifact shape only; project-specific facts live in each project's `AGENTS.md`. `>` denotes guidance notes; `<...>` denotes required placeholders.

## Source of Truth and Projections

| Layer | Artifact | Single Source of Truth For | Template | Authority |
| --- | --- | --- | --- | --- |
| L0 | Original Requirement | Who wants what, origin, and constraints | `REQ.md` | Requester |
| L1 | Domain Decomposition | Intent, domain structure, capability list | `PRD.md` | Product / Domain Owner |
| L2 | Domain Specification | Behavior that must hold today | `SPEC_DOMAIN.md` / `SDD_SLICE.md` / `SDD_BOUNDARY.md` | Domain Owner |
| L3 | Engineering Artifacts | Data, logic flows, acceptance criteria, tests | `DATA_MODEL.md` / `LOGIC_FLOW.md` / `FLOW_COVERAGE.md` / `ORACLE.md` / `TEST_PLAN.md` | L2 (rebuildable) |
| L4 | Delivery Evidence | Whether acceptance truly holds | `DELIVERY.md` | Lead + User |
| Review | Tiered stage review verdict (written to handoff/commit body, not saved to disk) | Pass/block rationale | `REVIEW_RECORD.md` (field template) | Reviewer / Lead / Owner |
| Issues | Open issue intake (removed on close) | Evidence and fix scope | `OPEN_ISSUES.md` | Lead / Issue Owner |
| Migration | Legacy SDD migration checklist | Migration steps and acceptance | `SDD_MIGRATION.md` | Lead / Project Owner |
| Gate | Zero-latency Git `pre-commit` hook template (locks `accepted` specs + blocks `internal/` unit tests) | Deterministic pre-commit gate | `PRE_COMMIT_HOOK.sh` | Project Owner |

Rule: **L2 is the single source of truth for behavior**; L1 owns intent and domain structure; L3/L4 are derived projections and evidence. Resolve conflicts by revising the authoritative layer.

## Minimal Set and Trigger Matrix

> **S1 minimal set = 5 artifacts (`REQ + SPEC + ORACLE + TEST + DELIVERY`)**; **S2 appends** a lean boundary contract.

| Artifact | Trigger Condition | Fallback When Untriggered |
| --- | --- | --- |
| `REQ.md` / `PRD.md` | Always / large scope, cross-domain, multi-capability, or contested domain boundaries | Fold into REQ and L2 |
| `SDD_SLICE.md` | Single-domain slice | — |
| `SDD_BOUNDARY.md` | Cross-domain writes, public API/data/permissions/migrations, or external side effects | No S2 needed for intra-domain work |
| `ORACLE.md` / `TEST_PLAN.md` | Always | — |
| `DATA_MODEL.md` / `LOGIC_FLOW.md` | Persistence changes / multi-step, async, state-machine, or cross-domain flows | Reference existing docs / skip diagrams for single-step ops |
| `FLOW_COVERAGE.md` | Any L3 delivery with CAPs | Mandatory; one row per CAP |
| `DELIVERY.md` | Always (domain-level ledger) | — |

## Directory Structure

> One directory per slice prevents parallel slices from contending on the same files; keep one delivery ledger per domain.

```text
sdd/
  slices/<S1-id>/{spec.md, oracle.md, test.md}
  specs/<domain>/spec.md
  contracts/            # Source contracts
  flows/COVERAGE.md     # Flow decision per CAP (modeled / not-required)
  delivery/<domain>.md  # Delivery ledger
  index/{domains.json, modules.json}  traceability.json
```

> Slice-level IDs: `ORACLE-<DOMAIN>-<slice>` / `TESTPLAN-<DOMAIN>-<slice>`; `DELIVERY` remains domain-level.

## Field Ownership

> Each field is owned by exactly one layer; downstream layers reference by ID and never copy prose.

| Field | Single Owner | Other Layers |
| --- | --- | --- |
| Source / Verbatim / Priority / Admission / Slicing | L0 `REQ.md` | Reference REQ ID |
| Goal / Background / Actors / Journeys / Success Criteria / Domain Structure / Capability Name & Value | L1 `PRD.md` | L2 defines behavioral scope and references CAP |
| Rules / I/O / Invariants / Triggers & Steps / Scope | L2 SPEC | L3 references only |
| Criteria Body / Tests / Verification Commands | L3 `ORACLE.md` + `TEST_PLAN.md` | L2 lists ACC ID + one-line conclusion only |
| Data Schema / DDL / Migration | L3 `DATA_MODEL.md` | FLOW omits field-level schema |
| Stage / Evidence / Closure | L4 `DELIVERY.md` | Other layers cite evidence pointers only |
| Cross-Domain Events / Idempotency / Compatibility Window / Rollback | S2 `SDD_BOUNDARY.md` | Participating domains do not duplicate the boundary table |

## ID Namespaces and Status

> Format: `<NS>-<DOMAIN>-NNN`; omit `-NNN` for single-file domain artifacts; use `<NS>-<DOMAIN>-<slice>` for slice artifacts. Never reuse or backfill IDs.

| NS | Purpose | Format |
| --- | --- | --- |
| `REQ` | Original requirement | `REQ-<DOMAIN>-NNN` |
| `PRD` / `SPEC` | Domain decomposition / Domain spec | `<NS>-<DOMAIN>` |
| `S1` / `S2` | Slice / Boundary contract file | `<NS>-<slug>` |
| `CAP` / `FLOW` | Capability / Logic flow | `<NS>-<DOMAIN>-NNN` (`CAP` may be `none`) |
| `ACC` / `TST` / `TERM` / `INV` | Acceptance criterion / Test / Term / Invariant | `<NS>-<DOMAIN>-NNN` |
| `DATA` / `DELIVERY` / `UNIT` | Data model / Ledger / Delivery unit | `<NS>-<DOMAIN>` / `UNIT-<DOMAIN>-NNN` |
| `ORACLE` / `TESTPLAN` | Slice acceptance criteria / Test plan | `<NS>-<DOMAIN>-<slice>` |

Status progression: `SPEC accepted -> ORACLE accepted -> TEST accepted -> executing -> done`. **S1 Combined Acceptance**: a single Owner approval marks SPEC, ORACLE, and TEST as `accepted` together (recorded as one acceptance event); S2 contracts and domain specs are still accepted separately.

## Content Rules

- Keep section headings in stable English; automated validators locate sections by heading name.
- Once `accepted`, placeholders, empty list items, and empty table rows are prohibited; criteria and tests must state observable facts only.
- Under `Identity`, place `ID`, `Tier`, `Status`, `Owner`, `Intervention`, and `Supersedes` each on its own line.
- Store verbatim evidence with its `level` in `DELIVERY.md`; when removing a capability, remove its spec, criteria, tests, docs, and ledger rows in the same change.

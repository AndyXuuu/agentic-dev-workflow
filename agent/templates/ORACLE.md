# ORACLE — Acceptance Criteria (L3)

> L3 single decidable acceptance source holding only criteria and evidence pointers; one file per slice (`sdd/slices/<S1-id>/oracle.md`).

## Identity

- ID: `ORACLE-<DOMAIN>-<slice>`
- Spec: `S1-<slice>` / `SPEC-<DOMAIN>`
- Status: `draft | accepted`
- Owner:

## Usage Rules

- One observable conclusion per ACC; `Where` must be an externally observable surface.
- `Protects` references a `REQ-ID` or `CAP-ID`; slices without a PRD may set CAP to `none`.
- Three tiers of negative proof: `must` (permissions, billing, consistency, idempotency) requires a negative test case or a "fails-when-broken" record;
  `should` is recommended wherever practical; `exempt` requires a justification and approver.
- Evidence level: `automated` requires command + exit code; `manual` uses the table below; `unverified` may never be marked `done`.

## Criteria

### ACC-<DOMAIN>-NNN — <Observable Result>

- Passes when:
- Fails on:
- Where:
- Evidence:
- Evidence level: `automated | manual | unverified`
- Protects: `<REQ-ID | CAP-ID>`
- Negative proof: `must | should | exempt` — `<details; for exempt, include justification + approver>`

## Manual Evidence

> All four columns are mandatory for `level: manual`, and `Reviewer != Executor`. Delete this table or write `none` when no manual evidence exists; never leave an empty table.

| ACC ID | Executor | Timestamp | Observable Output | Reviewer |
| --- | --- | --- | --- | --- |

## Coverage Matrix

> Bidirectional traceability: `REQ -> CAP -> ACC -> TST -> Evidence`; without a PRD, degrade to `REQ -> ACC -> TST`.

| REQ ID | CAP ID | ACC ID | TST ID | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |

## Gaps and Exemptions

| ACC ID | Gap or Exemption Rationale | Accepted By | Checkpoint |
| --- | --- | --- | --- |

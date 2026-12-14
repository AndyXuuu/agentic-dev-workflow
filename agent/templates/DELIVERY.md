# DELIVERY — Delivery Ledger (L4)

> L4 records observable evidence only; acceptance is governed by L2/ORACLE. One row per delivery unit, no skipped stages, and every piece of evidence must declare its `level`.
> Maintain one ledger per domain (`sdd/delivery/<domain>.md`), appending slices as `UNIT` rows.

## Identity

- ID: `DELIVERY-<DOMAIN>`
- Requirements: `REQ-...`
- Spec / Oracle: `SPEC-<DOMAIN>` + `ORACLE-<DOMAIN>-<slice>`
- Owner / Updated at:

## Ledger

| Unit ID | Kind | Stage | Source | Evidence | Closure |
| --- | --- | --- | --- | --- | --- |

## Row Template

```yaml
unit_id: <stable ID, never reused>
kind: feature | fix | migration | docs | release
stage: prd | sdd | code | delivery
source: <upstream path or ID>
evidence:
  - level: automated | manual | unverified
    command: <command or manual procedure>
    result: <exit code + key output; for manual, record observable output>
    at: <ISO timestamp>
    executor / observable_output / reviewer: <required for manual>
closure: open | done | blocked | deferred | out-of-scope
closure_ref: <evidence pointer for done; decision reference for deferred/out-of-scope>
```

## Evidence Levels

| Level | Required Fields | Supports `done` |
| --- | --- | --- |
| automated | command / result / at | Yes |
| manual | plus executor / timestamp / observable output / reviewer (reviewer != executor) | Yes (after review) |
| unverified | gap reason and designated verifier | No |

## Stage and Evidence Rules

| Stage | Entry Criteria | `done` Condition | Accepted By |
| --- | --- | --- | --- |
| prd | REQ admitted | PRD `accepted` | Product / Domain Owner |
| sdd | REQ admitted; PRD `accepted` | SPEC `accepted` with complete rules, criteria, and verification | Domain Owner |
| code | SPEC `accepted`; contracts updated | Edits confined to Owner paths; tests failed before implementation and pass after | Implementer |
| delivery | G6 evidence complete | Every ACC has leveled evidence; zero `unverified`; traceability intact | Lead (+ CI) |

## Closure Rules

- Never mark `open` work as `done`; `done` requires verbatim verifiable evidence and an unbroken traceability chain.
- `manual` evidence missing any required field degrades to `unverified`; `unverified` items record gaps only and may never close as `done` or be reported as verified.
- `deferred` and `out-of-scope` items must include a `closure_ref` (decision reference and decision-maker).

## Release and Rollback (if applicable)

- Release Order / Compatibility Window / Rollback Steps / Release Evidence:

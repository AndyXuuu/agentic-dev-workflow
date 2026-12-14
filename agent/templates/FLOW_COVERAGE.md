# FLOW COVERAGE — <scope>

> One row per CAP; this is the single source of truth for flow completeness, not test coverage.
> Neither `required` nor `untriaged` is permitted before delivery; every unmodeled CAP must provide a `not-required` justification.
> Record current facts only; change history belongs in Git.

## Identity

- Scope: `<project / domain>`
- Owner: `<Project Owner / Lead>`
- Date: `<YYYY-MM-DD>`
- Flow root: `sdd/flows/`

## Status

- `modeled`: a `FLOW-<DOMAIN>-NNN` exists and its FLOW ID/Feature/CAP pass the coverage checker; steps, data, S2 refs, and doc anchors are verified by A1 sampling and H5 parsing. **Does not imply A1/A2 sign-off**; see handoff `review:` for review status.
- `required`: flow modeling is required by the trigger rules but has not been created yet (**gap**).
- `not-required`: single-step, stateless, no data flow, and no cross-domain interaction; justification is mandatory.
- `untriaged`: not yet evaluated (**prohibited before delivery**).

## Coverage

| CAP | Domain | Flow required | Status | FLOW | Reason / Evidence |
| --- | --- | --- | --- | --- | --- |
| `CAP-ADMIN-001` | admin | yes | modeled | `FLOW-ADMIN-001` | 6 steps, permission transaction, writes `admin_*` / `casbin_rule` |
| `CAP-ALERT-006` | alert | yes | modeled | `FLOW-ALERT-001` | 7 steps, ingest + query, crosses `S2-alert-nexus-monitoring` |
| `CAP-...` | `<domain>` | no | not-required | — | Single-step query, no state mutation, no cross-domain calls |

## Summary

- Total CAPs: `<N>`
- Modeled: `<N>`
- Required gap: `<N>` (must be 0 to deliver)
- Not required: `<N>`
- Untriaged: `<N>` (must be 0 to deliver)

> Formula: coverage is 100% only when `modeled + not-required = total` and `required = untriaged = 0`.
> Summary counts, flow matrix status, and the coverage verdict must all be derived from the same ledger/checker—never hand-copied across multiple places. Fix the ledger first on any discrepancy.

## Rules

- Exactly one row per CAP; never merge or omit entries.
- `Flow required = yes` -> `Status` must be `modeled` or `required`; `modeled` requires a FLOW ID.
- For `modeled` rows, `Reason / Evidence` may be `—`; step counts, reads/writes, S2 refs, and ACC/TST links are derived from the flow by the checker/H5 rather than duplicated manually.
- `Flow required = no` -> `Status` must be `not-required`, and `Reason / Evidence` must be concrete and non-empty.
- Trigger criteria: multi-step (>=3), async, state machine, cross-domain S2, external side effects, or compensation/idempotency.
- Simple CRUD, single-step queries, stateless operations, no data reads/writes, and no cross-domain calls may be marked `not-required`.
- Every `modeled` flow must have TST ownership (`Flow:` + node refs in TST) covering at least the main path, failure/recovery, and boundaries; this table tracks flow decisions only, not test counts.
- Confirmed by the Project Owner/Lead; the author may mark `modeled` (indicating the flow exists) but may not self-approve A1/A2—review verdicts must come from an independent reviewer (non-author).

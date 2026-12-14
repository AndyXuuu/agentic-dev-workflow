# Review Verdict (Write to Handoff / Commit Body, Not to Disk)

> Do not persist review records as files: never create `docs/audit/reviews/` or `REVIEW_RECORD` files.
> This template defines only the **verdict fields** to include in the handoff `review:` block or the closing/delivery commit body.
> Route findings by severity: `SEV-B`/`SEV-M` -> `docs/open-issues.md`; `SEV-m`/`SEV-N` -> report or commit body.

## Identity

- Stage: G0 / G1 / G2 / G3 / G4 / G5 / G6 / G7
- Checklist: `<stage>/<checklist-id>` (see `agent/docs/REVIEW_CHECKLISTS.md`)
- Center (single focal point):
- Level: A0 / A1 / A2 (A1/A2 must be conducted by a non-author agent)
- Reviewer (non-author):
- Subject / SHA:
- Artifact counts (e.g., coverage/flow/ACC, verified live):
- Date:

## Dimensions

| Dimension | Result (pass/gap/blocked) | Evidence (file:line / command output) |
| --- | --- | --- |
|  |  |  |

## Findings

| Severity (`SEV-B`/`SEV-M`/`SEV-m`/`SEV-N`) | Location | Finding | Evidence | Disposition (open-issues / report / commit) |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

## Decision

- Result: `pass | blocked`
- Blocking findings:
- Owner decision (business facts / `accepted` only):

## Review Level and Exemption

- Level: A0 | A1 | A2
- Exemption rationale when A1 is not used (per `REVIEW_SYSTEM` §2.1):

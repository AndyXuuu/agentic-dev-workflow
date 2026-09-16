# S1 Slice Contract

This is the complete active contract for one independently executable outcome owned by one Domain/Owner. It does not
require unrelated requirements, design, traceability, or test documents. Escalate this contract to S2 when an S2
trigger appears.

## Identity

- ID:
- Tier: S1
- Domain:
- Owner:
- Status: draft | accepted | executing | blocked | done
- Intervention: {"type":"none","status":"not-needed"}

## Observable goal

## In scope

## Out of scope

## Acceptance (observable pass/fail)

1.

## Verification

- Command or evidence:
- Expected result:

## Assumptions and checkpoints

| Assumption / deferred decision | Why this slice can proceed | Checkpoint or escalation trigger |
| --- | --- | --- |

## Direct evidence read

- Project rule / Domain metadata:
- Contract, data, behavior, or acceptance references:

## Escalation triggers

- [ ] Cross-Owner or cross-Domain behavior or contract.
- [ ] Public API, persistence, schema, migration, permission, identity, payment, or security behavior.
- [ ] Generated output, external side effect, concurrency, recovery, release, or model-boundary behavior.

When blocked, keep `status: blocked` and classify the blocker with the structured `intervention` object. Evidence,
prerequisite, verification, acceptance, and reconciliation waits use `{"type":"none","status":"not-needed"}`; do not infer
human intervention from the word “confirm”.

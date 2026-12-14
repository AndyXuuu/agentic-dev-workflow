# S1 Slice Contract

> Single-domain, single-owner business outcome that can be accepted independently. Escalate to S2 whenever a cross-domain boundary trigger is hit. See `README.md` for the five-artifact S1 minimal set.
## Capability Registration (CAP)
> Reference `CAP-<DOMAIN>-NNN` if a PRD exists; otherwise register the capability here. If capabilities are not split out, set `cap: none` and degrade traceability to `REQ -> ACC -> TST`.

| CAP ID | Capability | Trigger / Value |
| --- | --- | --- |
| `CAP-<DOMAIN>-NNN` or `none` |  |  |

## Identity

- ID:
- Tier: S1
- Domain:
- Owner:
- Status: draft | accepted | executing | blocked | done
- Intervention: {"type":"none","status":"not-needed"}

## Goal and Background

_One-sentence goal; reference PRD/REQ for background._

## Terms

| Term ID | Name | Definition | Owner |
| --- | --- | --- | --- |

## Rules

1.

- Exceptions / Precedence:

## Inputs and Outputs

| Scenario | Input | Expected Output | Error Output |
| --- | --- | --- | --- |

## Invariants

-

## Scope

- In scope:
- Out of scope:

## Acceptance (Pass/Fail Criteria Derived from Business Rules and I/O)

> Reference ACC IDs only; full criterion bodies live in ORACLE.

1.

## Verification

- Command or evidence source / Expected result:

## Assumptions and Checkpoints

| Assumption / Deferred Decision | Why Safe to Proceed | Checkpoint or Escalation Trigger |
| --- | --- | --- |

## Escalation Triggers (S1 -> S2)

- [ ] Cross-owner/cross-domain impact, public API, persistence, permissions, security, migrations, concurrency, or release
- [ ] Introduces a new independent permission identity, approval/audit boundary, or external system access authorization (escalate to S2 even within a single domain)

## Combined Acceptance (S1)

> A single Owner approval marks this spec, ORACLE, and TESTPLAN as `accepted` together, recorded as one acceptance event.
> S2 boundary contracts and domain specs are still accepted separately and never combined.

## Delivery Closure (G7 Backflow and Cleanup)

> An S1 slice is an incremental isolation unit during delivery, never a long-lived second source of truth.

1. After passing G6 acceptance, merge stable rules, I/O, invariants, ACCs, TSTs, DATA, and FLOWs back into domain-level `sdd/specs/<domain>/{spec,oracle,test}.md`, `sdd/data/<domain>.md`, and `sdd/flows/<domain>.md`;
2. Update `sdd/traceability.json` (pointing artifacts to domain-level anchors) and the corresponding ledger row in `sdd/delivery/<domain>.md`;
3. **Delete the entire `sdd/slices/<S1-id>/` directory** (history is preserved in Git); never leave `status: done` or "Phase-1 transitional" slices lingering in `sdd/slices/` alongside the domain spec.

## When Blocked

Keep `status: blocked` and classify via `intervention`; waiting on evidence, verification, or acceptance is always `none`.

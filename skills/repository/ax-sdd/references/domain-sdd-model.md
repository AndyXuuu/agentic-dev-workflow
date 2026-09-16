# Tiered SDD Model for DDD

This is the normative model for `ax-sdd`. DDD defines the business model; SDD defines the smallest task contract
that constrains observable behavior, ownership, boundaries, decisions, and verification.

## One contract model

Every non-trivial task selects one tier and one active contract:

| Tier | Boundary | Contract |
| --- | --- | --- |
| L0 / Local | One Owner; implementation-only; no observable or public/persistent boundary change | Goal, Owner, scope, smallest acceptance check, verification |
| S1 / Slice | One Domain/Owner; one independently executable observable outcome; no S2 trigger | Slice Contract |
| S2 / Boundary | Cross-Owner/Domain, public or persistent contract, data, permission, identity, payment, security, migration, generated output, external effect, concurrency/recovery, release, or model boundary | Boundary Contract with decisions, impact, acceptance, verification, and recovery |

The tier is a risk boundary, not a project-size label. A draft Domain or incomplete PRD does not block an independent
S1 contract. An unresolved decision blocks only the contract that depends on it. An S1 escalates to S2 when new facts
introduce an S2 trigger.

## Contract fields

Every active contract contains:

- `id`, `tier`, `status`, and one accountable `owner`;
- observable `goal`, `in_scope`, `out_of_scope`, `acceptance`, and `verification`;
- unresolved `assumptions`, each with a checkpoint or escalation trigger;
- a structured `intervention` object.

S1 adds `domain` and the direct references needed to verify the slice. S2 adds affected Domains and Owners, changed
contracts/data/security, material decisions, impact, and rollback or recovery. Project tools may project these fields,
but the active contract is the source of truth.

## Intervention

Every active contract starts with:

```json
{"type":"none","status":"not-needed"}
```

Allowed types are `none`, `owner_decision`, `cross_workspace`, `environment_provision`, `release_approval`, and
`user_choice`. `blocked` and `intervention` are independent. Evidence, prerequisite, verification, reconciliation,
and acceptance waits use `type: none`; pending non-`none` requires a real external authority, environment, release Owner, or
unresolved user choice. Derive `needs_human_confirmation`; never accept it as an input. Apply the remaining
intervention rules from `AGENTS.md`.

## Read levels

| Level | Read | Use |
| --- | --- | --- |
| R0 | Project rules, SDD manifest, Domain Index | Route S1/S2 and identify the Owner |
| R1 | Selected Domain metadata and only direct behavior, contract, data, and acceptance material | Execute an S1 Slice Contract |
| R2 | Affected Owner contracts, architecture, data, security, integration, and recovery material | Execute an S2 Boundary Contract |
| R3 | Full model and graph | Explicit system-wide integrity, migration, validator, or ownership-conflict review |

Report the tier, read level, and actual files read. Do not load or complete unrelated documents.

## DDD responsibility

Use DDD evidence for language, aggregates, invariants, context relationships, events, and dependency direction.
Record a DDD decision in the S2 Boundary Contract when it changes a model boundary, invariant, integration, data
ownership, or recovery behavior. Simple CRUD needs only behavior, data constraints, and acceptance. Technical layers
do not become Domains without an independent business outcome and Owner.

## Acceptance

Acceptance is an implementation-independent observable pass/fail result from the active contract. L0 uses its smallest
check. S1 uses Slice Contract acceptance and verification. S2 uses Boundary Contract acceptance plus evidence for each
named risk boundary. Project-specific tests, documents, and generated projections are derived evidence; they do not
replace the active contract.

## Handoff

```text
status: out-of-sdd | routed | accepted | blocked | escalated | done
tier: L0 | S1 | S2 | null
contract_id: <id> | null
read_level: R0 | R1 | R2 | R3
owner: <owner> | null
domain: <id> | null
affected_domains: [<id>, ...]
closure: <actual files read>
acceptance: <observable pass/fail summary>
verification: <command or evidence>
intervention: <structured intervention object>
blockers: <exact source or decision>
```

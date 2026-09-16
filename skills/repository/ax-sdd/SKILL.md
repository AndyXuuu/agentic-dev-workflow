---
name: ax-sdd
description: Route Agent work through a proportionate SDD contract for DDD systems.
---

# Tiered SDD Contract

SDD is the task-control layer. DDD is the business-model layer. SDD defines the smallest contract that makes a
change executable, observable, owned, and verifiable; DDD defines the meaning of the business behavior and its model.

Every non-trivial task selects exactly one tier and one active contract. Do not create a larger document set merely
to satisfy a process shape.

## Tiers

| Tier | Use when | Active contract |
| --- | --- | --- |
| **L0 / Local** | One Owner, implementation-only, no observable behavior or public/persistent boundary changes | A task record with goal, Owner, scope, smallest acceptance check, and verification |
| **S1 / Slice** | One Domain/Owner, one independently executable observable outcome, no S2 trigger | A Slice Contract |
| **S2 / Boundary** | Cross-Owner/Domain or any public API, persistence, data, permission, identity, payment, security, migration, generated output, external side effect, concurrency/recovery, release, or model-boundary change | A [Boundary Contract](../../../templates/SDD_BOUNDARY.md) with decisions, impact, acceptance, verification, and recovery |

The tier is selected before implementation and may only move upward when new facts introduce a higher-tier trigger.
An incomplete Domain or PRD is context, not a gate. Only the contract whose acceptance depends on an unresolved
decision is blocked.

## Route and reads

1. Read the project `AGENTS.md` and identify the Owner.
2. If the project explicitly adopts SDD, read `sdd/manifest.json` and `sdd/index/domains.json` to route S1/S2.
3. Select L0, S1, or S2 from the changed boundary; do not start by loading every Domain document.
4. Read only the closure required by the selected contract and report the files actually read.

Read levels:

- **R0 — route:** project rules, SDD manifest, and Domain Index.
- **R1 — slice:** the selected Domain metadata and only the direct behavior, contract, data, or acceptance material
  needed by the Slice Contract. Missing material may be stated as an assumption in that contract.
- **R2 — boundary:** affected Owner contracts, architecture, data, security, integration, and recovery material for
  a Boundary Contract.
- **R3 — system:** explicit project-wide integrity, migration, validator, or ownership-conflict review only.

Progressive disclosure limits context. It does not create a requirement to complete unrelated documents.

## Contract rules

Every active contract contains:

- `id`, `tier`, `status`, and one accountable `owner`;
- observable `goal`, `in_scope`, `out_of_scope`, `acceptance`, and `verification`;
- unresolved `assumptions` with a checkpoint or escalation trigger;
- a structured `intervention` object.

S1 additionally records `domain` and the smallest direct references used to verify the slice. S2 additionally records
`affected_domains`, affected Owners, contract/data/security changes, material decisions, impact, and recovery or
rollback. A project may project these fields into its own tools; the contract remains the source of truth.

Use this intervention shape for every active contract:

```json
{"type":"none","status":"not-needed"}
```

Allowed types are `none`, `owner_decision`, `cross_workspace`, `environment_provision`, `release_approval`, and
`user_choice`. `blocked` and `intervention` are independent. Evidence, prerequisite, verification, reconciliation, and
acceptance waits use `type: none`; only a real external authority, environment, release Owner, or unresolved user choice
uses a pending non-`none` type. Apply the intervention rules in `AGENTS.md`; never infer intervention from words such
as “confirm”. `needs_human_confirmation` is derived and is not an input.

## Execution and escalation

- L0 executes after the smallest check is stated.
- S1 executes from the accepted Slice Contract. It does not require unrelated requirements, design, traceability,
  or test documents. Project security or release gates may add evidence without changing the active contract.
- S2 executes from the accepted Boundary Contract. Load architecture or domain Skills only for the boundary the
  contract names. Record migration, security, external effects, concurrency, recovery, and release evidence when
  their trigger is present.
- Stop only the dependent contract when an assumption or decision is unresolved. Unrelated L0/S1 work continues.
- Escalate an S1 contract to S2 when implementation discovers a listed S2 trigger; update the contract before the
  dependent work continues.
- Close the contract with the same observable acceptance and verification stated at intake. Keep project-specific
  documents and generated projections derived from the contract, not competing sources.

## DDD decisions

Use DDD evidence to decide language, aggregates, invariants, context relationships, events, and dependency direction.
Record a DDD decision in the S2 Boundary Contract when it changes a model boundary, invariant, integration, data
ownership, or recovery behavior. Simple CRUD needs only behavior, data constraints, and acceptance.

## Handoff

Return this compact result:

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

`accepted` authorizes only the named contract. Implementation, release, and project-gate claims require their own
evidence. Use the target project's existing validation entrypoint when the project provides one.

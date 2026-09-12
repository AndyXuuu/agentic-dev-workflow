# SDD Model for DDD Development

This is the normative model for `ax-sdd`. SDD (Specification-Driven Development) constrains Agent work;
DDD (Domain-Driven Design) defines the business model being built. SDD records observable behavior,
ownership, boundaries, deltas, acceptance, and reconciliation. DDD defines language, bounded contexts,
aggregates, services, events, invariants, and context relationships. Neither replaces the other.

## Responsibility boundary

| Concern | DDD owns | SDD constrains |
| --- | --- | --- |
| Language | Context-scoped ubiquitous language and model meaning | Term identity, scope, Owner, conflicts, and changes |
| Model | Subdomains, bounded contexts, aggregates, entities, value objects, services, events, invariants | Accepted boundaries, dependencies, Requirements, and affected scope |
| Behavior | Domain rules and collaboration | Observable Requirements, Logic Flows, Oracles, and deltas |
| Technology | Application/domain/infrastructure structure, ports, adapters, persistence mapping | Allowed dependency direction, data ownership, compatibility, and migration results |
| Evolution | Collaborative discovery, modeling, coding, and feedback | Work Packet, review, re-freeze, traceability, and acceptance |

SDD Domains organize specification documents. `sdd/domains/` remains separate from DDD source code. An SDD
Domain may map to a bounded context or capability; bounded contexts use an SDD Domain when specification routing
needs it. API, UI, database, queue, deployment, and other technical layers require business evidence before they form a Domain.

## Progressive disclosure

| Level | Read | Enter when | Result |
| --- | --- | --- | --- |
| R0 | Project `AGENTS.md`, `sdd/manifest.json`, `sdd/index/domains.json` | Every task | SDD adoption, route, and primary Domain |
| R1 | Primary Domain metadata, PRD, SPEC, Logic Flow, Test Flow, direct Contract/Data/Acceptance, traceability | A behavior contract changes | Smallest executable SDD closure |
| R2 | Relevant DDD, Aggregate, Context Map, Event sections and project Architecture | A model boundary, invariant, event, or dependency changes | Reviewable DDD/SDD delta |
| R3 | This full model, all affected closures, and the complete manifest graph | Rule/model migration, validator change, Owner conflict, or integrity review | Full model review and reconciliation |

Upgrade only when the task meets the level's trigger. Report the level and actual files read; limited reading
preserves the same acceptance requirements.

## Domain granularity

- Start a new project with one general-purpose SDD Domain.
- Split only when an independent business outcome, a distinct DDD model or invariant boundary, and a traceable
  business Owner are present.
- Independent lifecycle, data, acceptance, low coupling, and change/release capability strengthen the case;
  independent deployment is optional.
- Record `business_owner` for the business result and `artifact_owner` for SDD maintenance. The Domain `owner`
  field is the artifact/routing Owner unless the project contract defines a precise mapping.
- Keep technical concerns, shared capabilities, CRUD resources, and single implementation steps as supporting
  artifacts or content inside an existing Domain.
- Merge Domains when evidence shows a shared outcome, model/invariant boundary, or business Owner. Preserve stable
  IDs where practical and remove empty entries after traceability migration.

## Complexity levels

- **Simple CRUD:** behavior, data constraints, and acceptance. Add tactical DDD structures when they provide business value.
- **Business-rule model:** add Aggregate Root, protected invariants, consistency/transaction boundary, and
  concurrency behavior when any business state transition, multi-field invariant, lifecycle/approval rule,
  multi-object atomic operation, or non-database business rule exists.
- **Cross-context model:** add Context Map, Integration Contracts, event semantics, idempotency, retry,
  compensation, replay, and recovery when any cross-context call, asynchronous event, external side effect,
  cross-Owner synchronization, or eventual consistency exists.

Complexity is a modeling budget, not a project-size label. Add CQRS, Event Sourcing, microservices, or extra
Domains when evidence supports them.

## DDD minimum contract

Record these in Architecture, SPEC, Data, Contract, or Dictionary artifacts as applicable:

- Context/Domain: purpose, scoped language, model boundary, `business_owner`, `artifact_owner`, upstream and
  downstream relationships, and excluded concepts.
- Aggregate: Root, protected invariants, consistency boundary, transaction boundary, concurrency rule, and
  cross-Aggregate interaction. The Root is the entry point for protected state.
- Use case: trigger, Application orchestration, Domain rules, durable facts, and external effects. Application
  code coordinates; Domain rules remain in the Domain model.
- Domain Event: internal fact, producer invariant/state change, consumers, and reliability semantics.
- Context Map relation: `from`, `to`, `relationship`, `contract_owner`, `translation`, `communication`, and
  `failure_recovery`. Supported relationship labels include `partnership`, `customer-supplier`, `conformist`,
  `anti-corruption-layer`, `open-host-service`, `published-language`, and `separate-ways`.

`depends_on` is navigation metadata; Context Map records the relationship contract. Domain Events remain internal
unless explicitly published. An Integration Event requires an explicit Contract artifact with Owner, version, compatibility,
idempotency, replay, compensation, and observable failure behavior.

Default dependency direction keeps Domain Model independent of transport, persistence, and concrete infrastructure;
projects may record justified exceptions and their verification.

## Canonical artifact contract

Current artifacts contain verified current truth only:

- PRD: purpose, actors, journeys, scope, exclusions, and outcomes.
- SPEC: observable behavior, rules, states, permissions, idempotency, data, security, and compatibility boundaries.
- Logic Flow: stable triggers, Owners, facts, effects, failures, recovery, and cross-context collaboration; express
  business collaboration rather than class or function call graphs.
- Test Flow: business proof linked to journeys, Requirements, Flows, and Oracles; express observable business outcomes.
  Test cases protect business facts, stable contracts, invariants, security boundaries, migration results, or confirmed
  regressions. Methods, helpers, classes, components, call order, and internal branches are implementation detail and
  do not create separate test purposes.
- Contract/Data/Architecture/Operation/Quality: precise technical boundaries and their Owners.

Every Requirement has one canonical Domain Owner and at least one owned Test Flow. Traceability lists the
artifacts that define or verify it; unrelated artifacts need not repeat its text.

## Required layout

```text
sdd/
├── manifest.json
├── index/domains.json
├── work/<change-id>.json
├── domains/<domain-id>/{domain.json,prd.md,spec.md,logic-flow.md,test-flow.md}
├── dictionary/{objects.md,logic-terms.md}
├── contracts/  data/  architecture/  operations/  quality/
├── acceptance/traceability.json
└── assets/
```

`work/` is Git-ignored and contains active packets only. Current artifacts contain verified truth; proposals,
tasks, progress, history, archives, Agent reasoning, source-code copies, and generated results belong to their Owners. Every current artifact
outside `work/` is registered in the manifest and reachable from the Domain Index, Dictionary, or Traceability
roots. Keep Mermaid architecture and flow projections in their owning artifact; use that artifact as the diagram index.

## Manifest contract

The manifest root allows only `schema_version`, `profile`, `system`, `artifacts`, `domain_index_artifact`,
and `traceability_artifact`. The profile is `domain-sdd`, version `1`. `system.status` is `draft` or `current`.
Each artifact requires `id`, `kind`, `path`, `status`, and `owner`; optional `references` are unique, existing,
non-self, acyclic IDs. Asset artifacts also require `sha256`, `source`, and `license`. Allowed kinds are:
`domain-index`, `domain-metadata`, `prd`, `specification`, `logic-flow`, `test-flow`, `dictionary`, `contract`,
`data`, `architecture`, `operation`, `quality`, `ui`, `acceptance`, `traceability`, and `asset`.

The two root fields must point to exactly one `domain-index` at `index/domains.json` and one `traceability` at
`acceptance/traceability.json`, with matching status. Unknown fields, duplicate roots, invalid paths, cycles,
or unreachable artifacts fail validation.

## Domain Index contract

`index/domains.json` is the only Domain navigation graph. Each Domain entry records `id`, `label`, `owner`,
`parent`, `children`, `purpose`, artifact IDs, terms, dependencies, contracts, data, supporting artifacts, and
the split evidence used to justify the Domain. IDs are unique; parent/child and dependency graphs are acyclic.
The Index stores no Requirement prose, schema fields, flow steps, acceptance cases, source paths, or task state.

The initial Index contains one general-purpose `system` Domain. Each Domain owns metadata, PRD, SPEC, at least
one Logic Flow, and at least one Test Flow. Technical artifacts remain supporting references unless they own an
independent product outcome and satisfy the Domain split rule.

## Work Packet contract

An active packet contains `schema_version`, `id`, `status`, `classification`, `primary_domain`,
`affected_domains`, `baseline`, `delta`, `acceptance`, and `items`. Packet status is `draft`, `frozen`,
`executing`, `blocked`, or `ready-to-merge`; item status is `pending`, `in-progress`, `blocked`, or `done`.
Each item has one Owner, one Flow or observable result, at least one Requirement and Oracle, dependencies,
affected artifacts/implementation/projections, `done_when`, and an `intervention` object. Dependencies are acyclic. `draft` packets keep Todo
projection pending; `ready-to-merge` requires all items done and passed Oracle evidence.

The `intervention` object is the canonical blocker classification:

```json
{"type":"none","status":"not-needed"}
```

Allowed `type` values are `none`, `owner_decision`, `cross_workspace`, `environment_provision`,
`release_approval`, and `user_choice`. `type = none` MUST use `status = not-needed`, contain no
human-confirmation request, and may coexist with `blocked = true`. For any other type with
`status = pending`, require `authority`, `why_agent_cannot_resolve`, `required_decision_or_action`,
and `close_evidence`; include `options` when choices exist. `cross_workspace` also requires an
outbox/intake handoff and MUST NOT address the primary user. `release_approval.authority` MUST be the
configured release Owner.

`needs_human_confirmation` is derived only as:

```text
intervention.type in {owner_decision, environment_provision, release_approval, user_choice}
and intervention.status == pending
```

Packets MUST reject a manually supplied value that disagrees with this computation.

`baseline.artifacts` stores SHA-256 digests of the frozen closure. Digest changes block the packet until the
affected Delta and items are reviewed and frozen again. Delta operations are `ADDED`, `MODIFIED`, `REMOVED`,
or `RENAMED`; each target points to its final canonical artifact. Acceptance projections remain in the packet
until delivery. Todo state is written after packet state and remains a one-way projection from the packet.

## Acceptance and validation

Traceability records each Requirement's canonical Domain Owner, defining artifacts, and Oracles. Every Requirement
has at least one Oracle and appears in at least one owned Test Flow; every Oracle protects at least one Requirement.
Acceptance boundaries are implementation-independent, observable pass/fail conditions.

`current` requires all registered artifacts to be current, complete, reachable, and resolved. A project may keep
`draft` templates while adoption is incomplete. Use the target project's existing SDD validation entrypoint;
ordinary document changes stay within document validation.

## Routing result

Return this compact handoff:

```text
status: out-of-sdd | accepted | gap | blocked
classification: S1 | S2 | null
read_level: R0 | R1 | R2 | R3
primary_domain: <id> | null
affected_domains: [<id>, ...]
closure: <actual files read>
requirements: [REQ-...]
oracles: [ORACLE-...]
work_id: <id> | null
work_status: not-required | draft | frozen | executing | blocked | ready-to-merge
blockers: <exact source or decision>
```

`accepted` authorizes the specified implementation scope. Implementation, release, and project gate success require
their own evidence. Use the target project's existing validation entrypoint; project tooling owns CLI, generators,
validators, bundlers, archives, and lifecycle.

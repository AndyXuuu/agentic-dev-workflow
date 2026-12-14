# S2 Boundary Contract

> Required for cross-owner/cross-domain changes or changes to public API, persistence, permissions, security, migrations, external side effects, concurrency, or release boundaries. Document only the cross-domain delta; intra-domain rules, I/O, and detailed criteria remain governed by each domain's SPEC/ORACLE.
> Never register a `draft` as `accepted`/`current`; merge into `current` only after `accepted`, and never alter `current` specs or project registries prior to acceptance. Follow the registration mechanism in the project's `AGENTS.md`.

## Identity
- ID: `S2-<slug>`
- Tier: S2
- Status: draft | accepted | executing | blocked | done | superseded
- Owner:
- Primary Domain / Impacted Domains:
- Intervention: {"type":"none","status":"not-needed"}
- Supersedes: none
## Goal and Background
- One-sentence cross-domain observable outcome:

## Terms

> Register newly introduced cross-domain concepts only; reference intra-domain terms from each domain's SPEC/PRD.

| Term ID | Name | Definition | Owner |
| --- | --- | --- | --- |

## Rules
- Cross-domain rules / exceptions / precedence: (if none, write `No new cross-domain rules; inherit participating domain SPECs`)

## Inputs and Outputs

> Do not duplicate intra-domain I/O samples; cross-domain events and contracts belong in "Data, Security, and External Effects".

- Cross-domain I/O references:

## Invariants

| Boundary Invariant | Participating Domains | On Violation |
| --- | --- | --- |

## Scope
- In scope / Out of scope: (who decided the exclusions)

## Change Boundary

| Boundary / Owner | Current Behavior or Contract | Accepted Change | Compatibility or Rollback Impact |
| --- | --- | --- | --- |

## Decisions
- Rationale + rejected alternatives:

## Data, Security, and External Effects

| Event / Contract | Direction | Idempotency Key | Schema Version | External Side Effects |
| --- | --- | --- | --- | --- |

## Concurrency and Recovery

| Failure Scenario | Owning Domain | Detection Point | Recovery Strategy | Retry Limit |
| --- | --- | --- | --- | --- |

## Migration, Release, and Rollback

- Compatibility Window / Release Order / Migration & Backfill / Rollback Strategy & Order:

## Acceptance

> Reference ACCs from participating domains only; do not duplicate criterion bodies.

| ACC ID | Owning Domain | What Must Hold at the Boundary |
| --- | --- | --- |

## Verification Evidence
- Evidence pointers (TST ID / command / exit code):

## Assumptions and Open Decisions

| Item | Owner / Authority | Checkpoint or Escalation Trigger |
| --- | --- | --- |

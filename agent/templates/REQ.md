# REQ — Original Requirement (L0)

> L0 owns only source, verbatim request, priority, admission, and slicing; background belongs to L1, rules to L2, criteria to L3, and implementation to L4.
> Every REQ must be a genuine business requirement with a traceable requester/source; never reverse-engineer a REQ from L2, code, or implementation, and do not register a REQ without a business source.
> `<...>` denotes required placeholders; record current requirement facts only and leave change history in Git.

## Identity

- ID: `REQ-<DOMAIN>-NNN` (use `REQ-INBOX-NNN` until domain is assigned)
- Status: `intake | analyzed | planned | delivering | delivered | parked | rejected`
- Owner:
- Source: system, link, requester
- Window / Priority / Blocks: (`none` if unblocked)
- Registered at:

## Goal

> One sentence: who benefits and what observable outcome they get; do not expand background here. For module REQs, state the module-level outcome and list the CAP index in `Scope`.

- Goal:

## Verbatim

```text
(Quote the original request verbatim without altering semantics)
```

## Constraints and Acceptance Intent

- Constraints: compliance, compatibility, launch window, budget, dependent systems
- Acceptance intent: business-facing direction for judging "done vs. not done"

## Slicing Scope

> Business scope is defined in L1; this layer records slice boundaries only.

- In scope:
- Out of scope: (who decided the exclusions)

## Open Questions (Clarification Gate)

> Register whenever goal, scope, or acceptance is undecidable or authority is missing; open Blockers must be resolved before entering L1 or implementation. Once clarified, fold conclusions back into Goal/Constraints without keeping history.

| ID | Question | Impact | Owner | needed-by | Status |
| --- | --- | --- | --- | --- | --- |
|  |  |  |  |  | open / resolved |

## Admission Checklist

> All items must pass before entering L1; otherwise mark `parked` or `rejected` with a reason.

- [ ] Goal is observable · Slice is describable · Source is traceable · Acceptance intent is decidable · Owner is explicit
- [ ] Zero open Blocker clarification questions
- [ ] Channel determined (Fast Path items do not enter this pipeline)

## Granularity and Slicing

| Slice | Tier | Domain / Owner | Independently Verifiable Outcome | Depends on |
| --- | --- | --- | --- | --- |
|  | S1 / S2 |  |  |  |

## Admission Outcome

- Outcome: `admitted | parked | rejected`
- Reason / Decision Owner:

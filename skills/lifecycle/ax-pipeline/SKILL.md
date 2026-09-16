---
name: ax-pipeline
description: Route work through the smallest accepted contract, implementation, evidence, and delivery review.
---

# Contract-First Pipeline

Use one critical path. Route every change to exactly one tier before implementation:

- **L0 / Local** — one Owner, implementation-only, no observable or public/persistent boundary change;
- **S1 / Slice** — one Domain/Owner and one independently executable outcome;
- **S2 / Boundary** — cross-Owner/Domain or any material API, data, permission, security, migration,
  concurrency, recovery, external-effect, release, or model-boundary change.

The selected contract is the source of truth. Do not begin with a larger requirements, design, or test package unless
the selected tier requires it.

## Route

1. Read project `AGENTS.md`, identify the Owner, and select the smallest tier.
2. For L0, record goal, Owner, scope, smallest acceptance check, verification, assumptions, and intervention.
3. For S1, accept a Slice Contract with goal, in/out scope, Owner, acceptance, verification, assumptions, and
   intervention. Read only the direct evidence needed by that slice.
4. For S2, accept a Boundary Contract with affected Owners/Domains, material decisions, changed boundaries, impact,
   acceptance, verification, recovery, and intervention. Load architecture and domain Skills only for named risks.
5. If the project adopts SDD, use `ax-sdd` to route the contract and report the tier/read level/files read.

## Stages

1. Route the boundary and Owner.
2. Write or accept the selected contract.
3. Resolve only assumptions that the selected contract depends on.
4. Design with `ax-arch` only for accepted ownership, contract, data, security, concurrency, migration, or recovery
   decisions.
5. Implement with `ax-dev` and affected discipline Skills.
6. Verify the observable acceptance in the selected contract.
7. Review and deliver when the changed boundary requires it.

## Controls

- Keep one active contract per change. Project documents and generated outputs are derived projections; project
  security or release gates may add evidence without changing the active contract.
- Stop only the dependent contract when a decision is unresolved. Unrelated L0/S1 work continues.
- Escalate S1 to S2 before continuing when implementation discovers an S2 trigger.
- Apply the structured intervention rules in `AGENTS.md` to every active contract. Evidence and prerequisite waits use
  `{"type":"none","status":"not-needed"}`; only real authority, environment, release, or user-choice blockers
  create pending intervention.
- Verify the narrowest stable business boundary. Broaden only for a named S2 trigger or project gate.
- Do not create duplicate requirements, design, planning, or test documents to imitate a larger tier.

The selected contract owns routing and acceptance. Project tooling owns commands, generators, validators, bundlers,
archives, and release gates.

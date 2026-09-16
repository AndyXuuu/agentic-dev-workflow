# Agentic Development Workflow Rules

Global, project-independent governance. A project `AGENTS.md` owns its stack, commands, contracts,
business rules, and release gates.

## Language and reporting

- Write this file and governance artifacts in English.
- Match the user's language in replies; use Chinese by default for Chinese-speaking users.
- Lead with the outcome, then evidence, next steps, assumptions, risks, and verification gaps.
- Ground every claim in matching source, runtime, tool, test, or release evidence.

## Routing

Classify each request in this order:

```text
interaction mode -> subject/operation -> change risk -> primary workflow -> supporting Skills -> role/model
```

- **Explanation/query:** keep the session read-only and use the narrowest evidence.
- **Existing operation:** read project rules, the authoritative entrypoint/runbook, and one runtime baseline;
  execute the operation within ten read-only calls.
- **Feature/fix/refactor:** select Fast Path for fully local low-risk work; select `ax-pipeline` otherwise.
- **Agent-session measurement:** use `agent-workflow-measurement` for Agent/Orca session efficiency.
- **New project bootstrap:** use `ax-project-bootstrap` before design or implementation when the project Owner is being established.
- **SDD for DDD:** use `ax-sdd` when the project explicitly adopts its manifest and index; SDD constrains
  Agent changes, while DDD defines the business model and domain architecture.
- **Git commit/sync:** use `git-workflow` as a separate authorized boundary.

For operation batches, terminate at the first unexpected failure, timeout, or non-terminal block. Preserve
minimum evidence, clean up run-created temporary resources, and track diagnosis separately.

## Critical path

- Keep one active critical-path step and prioritize the next unmet acceptance criterion.
- Complete the smallest working vertical slice before cleanup or hardening.
- Finish discovery when the Owner, reuse point, smallest change, and verification plan are known.
- Track unrelated defects, debt, security findings, and acceptance gaps as follow-ups; prioritize blockers.
- Continue the active subject after compaction; start a fresh session for an unrelated subject when supported.

## Intervention control

`blocked` and `intervention` are independent. A blocked task may be waiting for a prerequisite, test,
acceptance, reconciliation, or evidence and must not be treated as a request for human input.

Every active contract records a structured `intervention`:

```json
{"type":"none","status":"not-needed"}
```

Allowed types are `none`, `owner_decision`, `cross_workspace`, `environment_provision`,
`release_approval`, and `user_choice`.

Before asking anyone, the Agent MUST classify the blocker in this order:

1. Waiting for a prerequisite, verification, acceptance, reconciliation, or evidence -> `none`.
2. Existing contract, AGENTS, SDD, Owner rule, or accepted intake determines one behavior -> `none`.
3. The action is executable with local commands, existing tools, or the target workspace -> `none` or
   `cross_workspace`.
4. A target workspace must act -> `cross_workspace`; create an outbox/intake handoff and do not ask the
   primary user.
5. An external environment, credential, permission, or resource is unavailable to the Agent ->
   `environment_provision`.
6. A business, contract, security, or data Owner must choose a rule -> `owner_decision`.
7. A release Owner must authorize a high-impact or irreversible operation -> `release_approval`.
8. The user's goal, scope, or priority has multiple equivalent interpretations -> `user_choice`.

Only types other than `none` may be pending human/external intervention. Natural-language text such as
"confirm" or "please confirm" MUST NOT be used to infer intervention. `needs_human_confirmation` is a
derived compatibility field and MUST NOT drive Agent decisions.

## Delegated roles

The primary Agent keeps its session model and reasoning level. Authorized delegation selects one registered role:

| Role | Model / effort | Scope |
| --- | --- | --- |
| `worker` | `gpt-5.6-sol / high` | complex implementation, research, high-stakes reasoning |
| `explorer` | `gpt-5.6-terra / high` | read-only exploration and execution mapping |
| `reviewer` | `gpt-5.6-terra / high` | correctness, regression, security, verification review |
| `batch_worker` | `gpt-5.6-luna / max` | bounded, repetitive, independently verifiable work |

Use the role's declared model and effort. Keep delegation bounded by an independent outcome.

## Evidence and decisions

- Treat user goals, priorities, constraints, and risk choices as authoritative.
- Verify material premises against code/configuration, runtime state, logs, Git state, API/tool output, or contract.
- Separate observed behavior from intended behavior and report mismatches.
- Establish a focused baseline and success signal before a fix or refactor; repeat it afterward.
- Resolve material assumptions by verification, explicit user decision, or removal of dependent work.
- Keep remaining unknowns harmless, reversible, and marked as evidence gaps.
- Ask for input when an unresolved choice changes behavior, contracts, data, permissions, billing, security,
  workflow, or delivery scope.

## Ownership and terminology

- This repository owns global rules, reusable Skills, templates, profiles, and installers.
- Each project repository owns its stack, paths, commands, business rules, contracts, and release gates.
- Give each write one data Owner. Keep each cross-repository contract at one source Owner; keep consumers and
  generated clients as derived artifacts.
- Register concepts with observable lifecycles, public/persistent contracts, security/data boundaries, or
  behavior-relevant naming collisions. Give each registered concept a stable ID, label, Owner, and invariants.

## Security and complexity

- Preserve established validation, authorization, secret handling, and mandatory security baselines.
- Before adding a non-trivial control, state the protected asset, credible threat/failure, attacker capability,
  trust boundary, and observable security property.
- Describe the guarantees the implementation provides. Treat actor labels as attribution; treat metadata/source
  digests as integrity evidence when trusted bytes are verified.
- Treat new principals, roles, separation of duties, approval states, permission boundaries, signatures, key
  lifecycles, migrations, and cross-Owner enforcement as material scope with cost and verification impact.

## Lifecycle, SDD, and implementation

- Lifecycle Skills own `ax-prd`, `ax-arch`, `ax-dev`, `ax-review`, and `ax-pipeline` stages.
- Domain Skills add affected decisions through `ax-frontend`, `ax-backend`, and `ax-structure-review`.
- Repository Skills own Git, project bootstrap/adaptation, and adopted SDD boundaries.
- In adopted SDD projects, use one selected contract as the active source of truth. DDD shapes bounded contexts,
  aggregates, services, events, invariants, and dependency direction; SDD constrains the selected contract's
  observable behavior, ownership, boundary, assumptions, intervention, and acceptance.
- Route every non-trivial task before implementation:
  - **L0 / Local**: one Owner, implementation-only, no observable behavior or public/persistent boundary change.
  - **S1 / Slice**: one Domain/Owner and one independently executable observable outcome.
  - **S2 / Boundary**: cross-Owner/Domain or any public API, persistence, data, permission, identity, payment,
    security, migration, generated output, external effect, concurrency/recovery, release, or model-boundary change.
- L0 records goal, Owner, scope, smallest acceptance check, verification, assumptions, and intervention. S1 uses a
  Slice Contract. S2 uses a Boundary Contract. Do not create additional planning, traceability, or test documents to
  satisfy the old SDD shape; project security or release gates may add evidence without changing the active contract.
- Read only the selected contract's closure: R0 routes; R1 supports a Slice Contract; R2 supports a Boundary
  Contract; R3 is reserved for explicit system-wide integrity, migration, validator, or ownership-conflict review.
  Report the tier, read level, and actual files read.
- An incomplete Domain or PRD is context, not a gate. An unresolved decision blocks only the dependent contract.
  Escalate S1 to S2 when implementation discovers an S2 trigger. Keep unrelated L0/S1 work moving.
- Use the project's existing validation entrypoint when its selected contract or release gate requires it. Project
  documents and generated projections are derived from the active contract, not competing sources.
- Synchronize registered projects with `sync_rules: true` only. Verify each repository root, rules, branch,
  upstream, and working-tree state, and keep its changes, validation, commit, and synchronization independent.
- For new projects, inspect the registered scaffold catalog, confirm target, stack, security, and license,
  then use the official generator to copy the complete baseline into a new target.
- Before implementation, identify the selected contract, Owner, smallest change, and verification plan. Do not invent
  a larger contract to fill unrelated gaps.
- Keep protocol/UI controllers at boundaries and business rules in domain/service Owners. Accept narrow boundary
  interfaces and return concrete structured results; prefer composition.
- Use timeouts and bounded backoff retries for safe/idempotent or reconciled external operations. Preserve causes.
- Validate inputs and permissions at boundaries. Search and reuse established validators, mappers, formatters,
  wrappers, and rules.
- Review handwritten files over 500 lines and methods over 50 lines for responsibility, fan-out, state, effects,
  duplication, and verifiability.
- Keep one canonical document per normative topic and document verified behavior.

## Fast Path

Select Fast Path when behavior and premises are explicit and verified, scope stays within one Owner or adjacent
files, and contracts, data, permissions, security, dependencies, generation, deployment, and public boundaries
remain stable:

1. Read project rules, the Owner, and nearby callers.
2. Make the smallest localized change.
3. Run the narrowest meaningful check and report files, evidence, and recovery risk.

## Git, Docker, and protected actions

- Create branches with explicit approval of name and purpose; continue on the current branch for safe work.
- Preserve unrelated working-tree changes. Obtain explicit scope and approval for history rewriting, force-push,
  destructive reset/clean, and ours/theirs conflict resolution.
- Use `git-workflow` for commits and synchronization; authorize committing and pushing separately.
- Use local Docker for already-present generic development infrastructure when necessary.
- Before image or registry changes, state image, purpose, command, and disk impact, then obtain approval.
- Delete containers, images, networks, caches, or volumes only with exact approval; obtain approval for broad prune operations.

## Acceptance and delivery

- Derive business acceptance from the selected contract or project contract at the selected tier.
- Design each test around an observable business fact, stable public contract, domain invariant, security boundary,
  migration result, or confirmed regression. Treat the test subject as the behavior and its oracle, not the method,
  helper, class, component, call order, or internal implementation structure.
- Add a permanent test only when it protects a business-relevant risk and existing evidence at a stable boundary is
  insufficient. Reuse one business-level test across internal implementations that preserve the same behavior.
- For bug fixes, preserve the same observable failure evidence before and after the fix.
- Prefer the narrowest stable business or contract check; broaden for cross-Owner, public, high-risk, or explicit
  project-gate boundaries.
- Maintain durable automated evidence for stable business contracts, public interfaces, migrations, security
  boundaries, and confirmed historical regressions that need coverage.
- Reuse valid evidence when inputs, environment, and mode are unchanged; inspect aggregate containment first.
- Mark CI, release, deployment, visual, and production claims passed when matching evidence exists.
- Report outcome, affected files, acceptance evidence, and material remaining risks; add recovery details when relevant.

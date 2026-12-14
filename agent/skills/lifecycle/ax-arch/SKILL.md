---
name: ax-arch
description: Architecture design and L3 standard artifacts deriving accepted L2 specs into DATA, CONTRACT, FLOW, and MODULE (plus architectural constraints for ORACLE-TEST) on a contract-first basis, covering module placement, data and migrations, interfaces, logic flows, cross-cutting concerns, and multi-repo source/projection ownership. Use for pre-implementation design and refactoring plans; do not use to author L2 behavior rules (use ax-sdd) or write implementation code (use ax-dev).
---

# Architect (L3 Standard Artifacts)

Derive L3 artifacts from accepted L2 specs according to impact scope; L3 is a projection, and L2 wins on any conflict.

## When to Use / Not Use
Use: Before implementation, to specify DATA/CONTRACT/FLOW/MODULE placement, migrations, and multi-repo source/projection relationships.
Do not use: Writing L2 behavioral rules (use `ax-sdd`) or implementing code (use `ax-dev`).

## Standard Outputs (By Trigger)
| Artifact | Trigger | Location |
| --- | --- | --- |
| DATA | Persistent facts, indexes, migrations, or backfills | `sdd/data/<domain>.md` (template `templates/DATA_MODEL.md`) |
| CONTRACT | External APIs, cross-domain ports, generated artifacts, or event schemas | Source contract files; boundary doc `sdd/contracts/S2-<slug>.md` |
| FLOW | A standalone functional behavior (multi-step >= 3 / async / state machine / cross-domain), not a domain route map | Long-term home `sdd/flows/<domain>.md` (during an active slice, may stage in `slices/<id>/flow.md` and merge back to domain level at G7; template `templates/LOGIC_FLOW.md`) |
| FLOW COVERAGE | Flow decision for every CAP; zero `required`/`untriaged` entries before delivery | `sdd/flows/COVERAGE.md`; template `templates/FLOW_COVERAGE.md` |
| MODULE | New domain/module, path change, or verification command change | `sdd/index/modules.json` |
| ORACLE/TEST | Any behavioral change | During an active slice, place in `slices/<S1-id>/{oracle,test}.md` (never dual-write with domain level); at G7 delivery closeout, merge back into `specs/<domain>/{oracle,test}.md` and remove the slice directory (see `ax-test`; templates `templates/ORACLE.md` / `TEST_PLAN.md`) |

Slice and domain spec locations: `sdd/slices/<S1-id>/{spec,oracle,test}.md` and `sdd/specs/<domain>/spec.md`. One slice owns one directory; slice-level files are never shared, and the S1 ID equals the directory name.

Review L3 artifacts against `G3/L3-v1` in `agent/docs/REVIEW_CHECKLISTS.md` (source contracts, data Owners, projection alignment, zero dual sources).

## Execution Order
1. Confirm L2 is `accepted`, along with the slice/domain directory, Owner, and module index (fill gaps or log them); if not `accepted`, perform read-only investigation only.
2. Contract-first: edit source contracts -> regenerate -> never hand-edit generated files; if no contract changes apply, record `N/A` with rationale.
3. DATA: entities, fields, indexes, invariants, DDL, migration/rollback plan, and data ownership (one write Owner per fact).
4. CONTRACT: document only inputs, outputs, errors, permissions, and compatibility windows explicitly named in L2; register a single source Owner across repos, with consumers holding derived projections only.
5. FLOW: assign one `FLOW-<DOMAIN>-NNN` per standalone functional behavior, attached to one `Primary module` (either a same-domain module or a host module whose `serves_domains` in `modules.json` includes this domain), with cross-module calls listed in `Uses modules`. Step tables must make reads, writes, calls, events, outputs, and failures explicit, tagging nodes with CAP/ACC and giving every node a document anchor. `Cross-domain` allows only `none` or a single S2 ID (no prose, no multiple values), and an S2 flow must reference the S2 ID in at least one step; reference S2 IDs without copying contract prose. Mark async steps with idempotency keys, retries, and compensation; domain entry route diagrams are not flows.
   Maintain `sdd/flows/COVERAGE.md` concurrently: mark every CAP `modeled` or `not-required`; `required` / `untriaged` means L3 is incomplete; `modeled` indicates only that the flow exists and passed structural checks (A1/A2 sign-offs are separate).

   Summary counts, flow matrix statuses, and coverage verdicts in COVERAGE must all be derived from the same ledger/checker; never hand-maintain two copies. If matrix statuses contradict the verdict (e.g., `partial` entries alongside "0 partial"), fix the ledger before review.
6. MODULE: map domain -> module -> paths -> `source_contracts` -> verification commands -> dependencies. Enforce one path per module and an acyclic dependency graph; modules and `source_contracts` are declared by the project (never assume API/RPC tiers or `.api`/`.proto` files); register cross-domain hosting explicitly via `serves_domains` instead of inventing empty modules.
7. Cross-cutting concerns: document according to impact scope (permissions, billing, data, security, performance, observability, recovery, compatible rollout); omissions are risks.

## Stop Conditions
L2 is not `accepted`; changes cross an Owner, shared contract, persistence, permission, concurrency, or external side-effect boundary without upgrading to S2; generated artifacts diverge from sources—stop and escalate rather than silently expanding scope.

## Anti-Patterns
Partitioning domains by code directories or technical layers; modules writing across domain boundaries; hand-editing generated artifacts; implementing before defining contracts; replacing textual rules with diagrams; padding empty documents for completeness.

## Handoff and DSH
Follow `ax-sdd` "handoff v2": include `artifacts` (`path=status`), `ids`, and `gaps`.
DSH: use read-only preset + plan mode, submitting the plan via `exit_plan_mode`. Plans must specify exact files to edit, who owns each write, and how to verify; `write_scopes` must match Owner paths.

# Review Checklists (Stage × Content)

> Levels (`A0`/`A1`/`A2`) and Owner decisions (`OWNER-D`) answer *who reviews and who decides*; this document answers *what is reviewed and how it is judged*.
> One review = **one center + one stage checklist + one level**; see `agent/docs/REVIEW_SYSTEM.md` for single-center rules, severities, and recording paths.
> Each dimension has only three outcomes: `pass` (criteria met), `gap` (`SEV-M`, close before delivery), `blocked` (`SEV-B`, halt).
> History and rationale live in Git; this document holds current checklists only.

## 0 Usage

1. Fix the center: one REQ, one PRD, one logic chain, one contract or data change, one diff, or one ACC set.
2. Select the stage and checklist from the table below; never mix multiple stages in a single review.
3. Run `A0` on demand for machine-checkable items (produces candidates only—never judges semantics); `A1` evaluates each dimension; `A2` verifies checklist coverage, evidence support, and conclusion consistency only.
4. Record the conclusion in handoff `review:`: `stage` / `checklist` / `dimensions` / `level` / `center` / `SHA`; do not create separate review record files.

**Outcome mapping**: `blocked` → `SEV-B` (halt immediately); `gap` → `SEV-M` (close before delivery); `pass` → approved; `SEV-N` goes into suggestions only.
**REQ unit**: capability REQ or module REQ; a module REQ is valid only when the module has a single business outcome (defined in `SDD_METHOD.md` §3).

| Stage | Artifact | Checklist | Default Level | Minimum Evidence |
| --- | --- | --- | --- | --- |
| G0 | L0 REQ | `REQ-v1` | A0 + A1 (A2 gate) | Fields, duplicate candidates, `REQ→CAP→ACC/TST` |
| G1 | L1 PRD | `DOMAIN-v1` | A0 + A1 | Domain boundaries, CAP list, REQ aggregation, Success criteria |
| G2 | L2 SPEC / S2 | `SPEC-v1` | A1 + A2 | Rules/ACC/current-fact check/cross-domain |
| G3 | L3 DATA/CONTRACT/FLOW/MODULE | `L3-v1` | A0 + A1 | Source contract, data Owner, projection alignment |
| G4 | L3 ORACLE/TEST | `TEST-v1` | A0 + A1 | `ACC→TST`, assertions, negative proofs |
| G5 | diff | `CODE-v1` | A1 (A2 for high-risk) | Owner, generated boundaries, structure, tests |
| G6 | Evidence / Ledger | `EVID-v1` | A1 + A2 | Per-ACC proof, level, four manual-evidence elements |
| G7 | Delivery | `DELIVER-v1` | A2 | Traceability, ledger, scope, rollback, review conclusions & issue placement |

## G0 Requirement Review (`REQ-v1`)

Input: one REQ + same-domain REQ set (for deduplication). Output: `pass`/`gap`/`blocked` across six dimensions + evidence.

| Dimension | Checks | `pass` | `blocked` | Evidence |
| --- | --- | --- | --- | --- |
| Duplication | Multiple REQs for the same capability; synonymous concepts; REQ restating PRD/SPEC; same Owner/CAP clustering | One independently acceptable outcome per REQ; unique TERM per synonym; unique CAP ownership; CAP index in a module REQ is not duplication | Two active REQs for the same capability; REQ merely restates SPEC; diverging synonyms | Duplicate pairs + merge/supersede recommendation |
| Ambiguity | Whether Goal states subject + condition + observable outcome; whether acceptance intent is decidable | Two independent reviewers reach the same pass/fail verdict on the REQ | Vague verbs/phrases ("support / optimize / improve / per current rules / per existing logic"); only says "defer to SPEC" | Verbatim excerpt + counterexample |
| Underspecification | Owner/Source/Proposer/Date/Priority/In/Out/Dependencies/Open Q/Assumptions | All fields complete; every Open Q has Owner + checkpoint | Missing Owner/Source/Out; Open Blocker without a decision-maker | Field table |
| Granularity / Unit | One independently acceptable outcome per REQ; module REQ only when the module has a single business outcome | Capability or module REQ has a single observable outcome; module Scope may list CAP index | One REQ bundles multiple independently acceptable outcomes; module REQ has only a CAP list with no module outcome; split by code modules/CRUD | REQ unit + Scope |
| Consistency / Conflict | TERM ID/definition/Owner; conflict with existing REQ/PRD/SPEC; supersede | Unique terminology; conflicts resolved with designated authority | Two definitions for one concept; unresolved conflict with an accepted SPEC | Conflict pairs + authoritative source |
| Traceability | `REQ→CAP→ACC→TST` | No orphans or broken links; unique CAP ownership | Broken link, orphan, or dual-attached CAP | Traceability output |

> **Unit model**: capability REQ = one independently acceptable capability; module REQ = one cohesive module's single business outcome (`Scope` lists the CAP index; `Goal`/`Acceptance Intent` states the module outcome). A module REQ must not use a CAP list as its Goal; if a module has multiple independent outcomes, split it.
> **Out / Priority**: an `Out` section that only says "implementation/UI details decided by relevant Owner" is a `gap`; `pass` requires naming an Owner/role and at least one concrete exclusion. `Priority` only needs decidable semantics: either project-level tiers (`P0–P3`) or "baseline value + a single prioritized issue list"; not every REQ needs tiering. Work ordering comes solely from the issue list (`SEV-B > SEV-M > SEV-m`, tie-broken by blocking/dependencies).

**A0 pre-check** (on demand; candidates only, no semantic verdict):

- Field presence; status ∈ `intake|analyzed|planned|delivering|delivered|parked|rejected`;
- Ambiguity blacklist grep (see below);
- Normalized Title/Goal similarity + same-Owner/CAP clustering → duplicate candidates;
- REQs missing CAP/ACC/TST.

Record A0 output in the current report/handoff; A1 must verify every candidate—never treat A0 as a conclusion.

### Duplication Criteria

- Normalization: strip numbering, punctuation, and stop words; retain business nouns and verbs.
- Candidates: same Owner or same CAP + high Title/Goal similarity; unmerged synonym tables.
- Decision: do the two REQs share the same "independently acceptable outcome"? Yes → merge/supersede; No → revise Goals to distinguish them.
- Cross-layer duplication: REQ captures intent, source, and scope only; rules or acceptance criteria prose inside REQ = layer violation (`SEV-M`/`SEV-B`).
- Multiple REQs for one capability: keep one Owner REQ and supersede the rest, or split into distinct acceptable outcomes.

### Ambiguity Criteria

- Decidability test: two independent reviewers evaluate pass/fail on the same REQ independently; disagreement = ambiguous.
- Blacklist (when used as the core rule/goal without subject, condition, and observable outcome): `per current rules`, `per existing logic`, `support`, `optimize`, `improve`, `reasonable`, `as needed`, `etc.`, `related`, `ASAP`, `by the relevant Owner`.
- "Per SPEC/ACC" is only a verification mechanism, never a substitute for stating the business outcome.
- Every `Acceptance Intent` must point to an observable fact (response, state, count, event, or UI surface).

## G1 Domain Review (`DOMAIN-v1`)

Input: one domain's PRD + its REQ set + domain index.

| Dimension | Checks | `pass` | `blocked` |
| --- | --- | --- | --- |
| Boundaries | In-domain vs out-of-domain clear; cross-domain dependencies have S2 or explicit exception | Boundaries align with Owner; no overlapping domains | In-domain rules written into another domain; boundaries punt with "see corresponding doc" |
| REQ Aggregation | Domain REQs cover capabilities with no duplicates or gaps | Every CAP has ≥1 REQ; module REQ has a single module outcome; no duplicate REQs | Uncovered CAP; multiple REQs for one capability |
| Capabilities | CAP name/value/priority/context; no duplicates | One capability per CAP; business language | Two CAPs for one capability; technical layer framed as a capability |
| Success Criteria | Business-observable; cannot merely say "SPEC passes" | Decidable business outcomes | Tautological or unobservable |
| Terminology | One concept, one ID/definition/Owner | No synonym forks | Dual terminology / conflicting definitions for one concept |
| DDD | Bounded contexts, aggregates, events, context mapping—not code directories | Boundaries, invariants, events, and mappings complete | Partitioned by directory or technical layer |
| Scope | Concrete In/Out; named decision-maker for Out | In/Out decidable | Missing Out, `TBD`, or "see corresponding doc" |
| Sizing | Domain neither too coarse nor too fine | Independently acceptable by domain | Single domain mixes multiple ubiquitous languages |

**A0**: domain index, CAP uniqueness, `CAP→REQ` coverage, PRD success-criteria keywords, REQ duplicate candidates.
**Blockers**: overlapping domain boundaries or ownership conflict; duplicate CAPs; duplicate REQs; unobservable success criteria.

## G2 Specification Review (`SPEC-v1`)

Input: one logic chain (rule cluster + ACC) or one S2 contract.

| Dimension | Checks | `pass` | `blocked` |
| --- | --- | --- | --- |
| Atomicity | One rule = one decidable behavior | Single behavior | Single rule mixes multiple actions or states |
| Condition Completeness | Applicable semantics across happy path, error, boundary, auth, and idempotency | Conditions decidable; N/A justified | Missing failure/boundary/auth handling without rationale |
| IO | ≥1 concrete example; inputs, outputs, errors | Reproducible | Field names only or vague prose |
| Invariants | Decidable and consistent with rules | Explicit | Missing or contradictory |
| Criteria | Seven ACC fields; non-empty `Negative proof` | All seven fields complete; concrete negative case | Empty negative proof; tautology |
| Current Facts Only | Describes current behavior/design only | No history, migration, or versioning narrative | Narrative with "formerly / old / migrated / changed to / previously" |
| Cross-Domain | Records boundary delta only and references S2 | Boundary table, contract, and responsibilities | Duplicates both domains' rules; fails to escalate to S2 |
| Consistency / Single Source | One copy per fact | Single source of behavior | Conflicting rules in two places |
| Traceability | `Rule→ACC→TST→Evidence` | End-to-end traceable | Broken link or orphan |

**A0**: validator, ambiguity blacklist grep, ACC fields, dual-source candidates.
**Blockers**: contradictory behavior, missing ACC, placeholders/vague words, second source of behavior, non-current-fact history prose.

**A0 (`draft`/`S2`)**: draft is not registered as `accepted`/`current`; `REQ`/`ACC`/`TST`/`FLOW` IDs exist; counts match matrices/verdicts; single source per fact.
**Blockers (`draft`/`S2`)**: draft registered as `accepted`/`current`; hand-written counts disagree with ledger; flow status contradicts coverage verdict; editing current specs or project registry before `accepted`.

## G3 Design Artifacts (`L3-v1`)

- **DATA**: tables, columns, indexes, migrations, backfills, ownership; one write Owner per fact; no foreign keys or cascades—replace FK relationships with reference columns + indexes (referenced column PK/unique index, referencing column indexed, 1:1 unique index); transactions are write-only, short, with timeouts and release paths; indexes serve query paths; pre-launch projects amend a single baseline in place (forbidding `0002+` migrations), while post-launch projects freeze migration versions upon production execution and append forward-only fixes afterward (defaults in `skill: ax-backend`'s `references/sql-conventions.md`).
- **CONTRACT**: single authoritative source contract; consumers hold projections only; never hand-edit generated artifacts.
- **FLOW**: one flow per independent functional behavior; exactly one `Primary module` (either an in-domain module or a carrier module whose `serves_domains` in `modules.json` includes this domain), with cross-module dependencies under `Uses modules`; step table makes reads, writes, calls, events, outputs, and failures explicit; nodes carry `CAP`/`ACC` and **every node binds a concrete doc anchor**; `Cross-domain` allows only `none` or a single `S2` ID—no commentary or multiple values; if an `S2` is specified, at least one step references that `S2` in Calls/Events or Docs; cross-domain references cite the `S2` without restating contract prose; one `S2` contract has one ID reused across flows; domain entry routing diagrams are not flows.
- **FLOW coverage**: every CAP in `sdd/flows/COVERAGE.md` is `modeled` or `not-required`; `required`/`untriaged` is a `gap`; `modeled` must carry a `FLOW` ID; `modeled` only means the flow exists and passed structural checks—it does not imply A1/A2 sign-off.
- **Derived consistency**: `COVERAGE` Summary, flow matrix status, and coverage verdict must be generated from the same ledger/checker; any contradiction between matrix and verdict is `gap`/`blocked`—never hand-patch one side.
  - A1 sampling: per domain, ≥2 `modeled` flows + all `not-required` entries + all flows carrying an `S2`; A2 signs after A1 closes.
  - Reviews must verify current `modeled`/`required`/`not-required`/`untriaged` counts and current SHA live; never cite stale conclusions that do not match the current workspace (there are no persisted review files to rely on).
- **MODULE**: `domain→module→path→source_contracts→verification`; acyclic dependencies; one module per path; `module`/`source_contracts` are declared by the project without assuming API/RPC layers or `.api`/`.proto`; register cross-domain hosting explicitly via `serves_domains` rather than creating empty modules.
- **Projections**: consistent with L2; never copy L2 rule prose.

**Blockers**: dual write Owners for data; newly added foreign keys/cascades; unindexed reference columns; query-only reads or unbounded lock waits inside transactions; serializing hot paths with global locks or jitterless lock TTLs risking stampedes; mismatched source contracts; projections conflicting with L2; FLOW showing only domain routing with no functional steps or data reads/writes; malformed/multi-valued `Cross-domain` or an S2 flow whose steps never reference the S2; `COVERAGE` with `required`/`untriaged`, `modeled` without a `FLOW` ID, or stale conclusions mismatched against current SHA/counts.

## G4 Testing (`TEST-v1`)

- **All tests are FLOW-based black-box tests**: every new test lives in an independent black-box test directory (adding `*_test.*` under `internal/` is forbidden), never imports internal implementation packages, and never mocks internal dependencies; every new test declares `Flow:` and `Protects: ACC-...` (checked incrementally via `check-flow-tests.mjs --changed`).
- **ACC→TST**: every ACC has ≥1 TST; every TST points back to its ACC; `Verification` targets exact test files/`-run` cases—never pass off broad `go test ./...` runs as per-ACC proof.
- **FLOW→TST**: `1 FLOW = 1 black-box test file`; every `modeled` FLOW covers three black-box scenario classes: happy path, the Failure & Recovery table, and concurrency/idempotency; single-step ACCs without a flow declare `Flow: none` + `not-required` rationale and still test external boundaries in the same black-box directory; a TST's `Flow:` traces to specific nodes.
- **Red-before-Green**: new features and bug fixes require pre-implementation red-test evidence (`red_before_green`); reverse-aligning black-box tests for live production services must never alter production source code.
- **Condition coverage**: `Passes`, `Fails`, and `Negative proof` each have externally observable assertions; inapplicable conditions carry explicit rationale.
- **Shared tests**: verify per ACC that the shared test actually exercises that ACC; if uncertain, add explicit black-box assertions.
- **Assertion sources**: SPEC, contracts, invariants, or known counterexamples—never implementation constants or private structs.
- **Evidence layers**: `BlackBox | Browser | Manual` (new `Unit` layer tests are abolished; legacy `Integration` is treated as `BlackBox`); once a `FLOW`/`ACC` has black-box coverage, brittle internal mirror unit tests may be deleted.
- **Evidence levels**: `automated`/`manual`/`unverified`; see G6 for the four elements of `manual` evidence; marking `Evidence level: automated` when the `Evidence` body contains `unverified` is forbidden.

**Blockers**: adding internal unit tests, importing internal packages, mocking internal dependencies, backfilling tests after implementation (missing `red_before_green`), assertions derived from implementation, missing negative proofs, passing off full-package runs as per-ACC proof, mislabeling `manual`/`unverified` as `automated`, `modeled` flow with no TST, modifying live production source code to accommodate tests.

## G5 Code (`CODE-v1`)

- Edit only Owner-scoped paths; generated artifacts untouched; cross-domain changes routed through S2.
- Clean structure, dependencies, and responsibilities (see `ax-backend` / `ax-structure-review`); no new God services; line counts trigger review rather than acting as arbitrary cutoffs.
- **Transactions**: cover only writes that must commit atomically; no network/LLM/HTTP/queue/file waits, no full-table aggregations, and no unbounded retries inside transactions; explicit isolation, lock ordering, and timeouts; concurrency, idempotency, and rollback backed by evidence; long transactions and lock waits are observable.
- **Method doc comments**: **exported APIs, cross-package/cross-module methods, Port interfaces, core domain methods, types/classes/interfaces (responsibilities and invariants)**, and—**whether exported or not—any function carrying implicit contracts or side effects (lock ordering, transaction boundaries, idempotency keys, auth/security/billing/data-write Owners, migrations, retries/fallbacks, external I/O, or non-obvious error codes)** must have 100% non-empty doc comments stating purpose, key inputs/returns, and failures/side effects—never merely restating the identifier. Single-file private pure helpers (type conversions, field mappers, simple parsers, short predicates, obvious accessors) are exempt from mandatory doc comments—forbid name-restating boilerplate and comment only non-obvious edge cases or "Why"; generated/third-party code is excluded.
- **Doc coverage**: enforce **100% coverage on contract and side-effect boundary methods** in review (Code Graph overall `documented X/Y` is informational only—never flag undocumented private pure helpers as `SEV-M` debt). Missing boundary/high-risk comments are `gap` (`SEV-M`); undocumented public contract, security, funds, or data-Owner methods without other explanatory evidence are `blocked` (`SEV-B`).
- **Baseline semantics**: a doc baseline is strictly an accepted-debt ratchet for contract and side-effect boundary methods (excluding private pure helpers), not a coverage pass verdict; record Owner, review date, and a downward-only target. New modules start at baseline 0; moving modules or paths never resets the baseline.
- **Priority coverage**: until exported contracts, security, billing, data-write Owners, and side-effect boundary methods reach 100%, never claim "doc comments covered"—report only accepted debt or `gap`.
- During implementation, never sneak in internal unit tests or alter black-box test assertions to fit the code; follow Red-before-Green for black-box acceptance (or read-only reverse alignment against live production services without modifying production source).
- Security, concurrency, idempotency, transactions, and external calls obey project boundaries.
- Scope stays strictly within `in_scope`; halt immediately if scope expands.

**Blockers**: editing outside Owner paths, hand-editing generated artifacts, weakening assertions, adding internal white-box unit tests or backfilling tests post-implementation, modifying live production source without authorization, missing evidence.

## G6 Evidence (`EVID-v1`)

- Per ACC: command, exit code, result, test name, timestamp, and environment.
- Honest levels: `automated` has command + exit code; `manual` has executor / timestamp / observable output / independent verifier; `unverified` cannot be marked `done`.
- Independent verifier (`verifier ≠ executor`) with verification timestamp after execution timestamp; evidence timestamp is never earlier than execution.
- Distinguish states with unique signals (version / hash / versioned directory); never pass off stale evidence.
- Traceability matches the delivery ledger.

**Blockers**: missing/stale evidence, mismatched level, broken verification chain.

## G7 Delivery (`DELIVER-v1`)

- Complete bidirectional traceability; L3 synchronized; ledger `done` entries backed by per-ACC proof.
- Scope: `in`/`out`, `deferred`/`out-of-scope` all carry decision references.
- Drafts, slices, and `current`: unaccepted S2 drafts must never be registered as `accepted`/`current`; accepted S1 slices must be merged back into domain-level `specs/<domain>/{spec,oracle,test}.md`, `data/<domain>.md`, and `flows/<domain>.md` at G7 and the slice directory deleted (history stays in Git)—never leave `status: done` slices behind to create a second source of truth.
- Unique supersede/archival records; superseded specs are no longer active.
- Release and rollback materials complete (when required by the project).
- Complete review conclusions (handoff `review:`: `stage`/`checklist`/`dimensions`/`level`/`SHA`); A1/A2 reviewers are non-authors.

**Blockers**: broken links, inaccurate ledger, scope creep, delivered S1 slices left unmerged/uncleaned, missing review conclusions or self-review.

## Cross-Cutting Detection Methods

- **Duplication**: structural first (ID, CAP, TERM, title), then semantic (same "independently acceptable outcome"?); flag cross-layer duplication separately.
- **Ambiguity**: blacklist + dual independent reviewer decidability check + observable-fact test.
- **Underspecification**: six-point check (fields, Owner, Open Q, In/Out, dependencies, assumptions).
- **Conflict / Dual Source**: two conflicting records of the same fact → designate one authoritative source.
- **Scope Creep**: compare diff against `in_scope`; halt on any spillover.
- **Evidence Integrity**: reproducible command, exit 0, unique signal, timestamp/environment/verifier.

## Recording

Required fields in handoff `review:`: `stage`, `checklist`, `level`, `center`, `dimensions` (per-dimension `pass`/`gap`/`blocked`), `findings`, `decision`, `reviewer`/`SHA`. `A2` checks checklist coverage and evidence only without redoing `A1`'s semantic judgment; do not create standalone review record files.

## Maintenance

- Checklists are versioned; projects may append domain-specific items but must never remove universal criteria.
- Modifying checklist criteria equals modifying a gate—follow "request approval before critical changes".

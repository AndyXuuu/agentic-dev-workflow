# Spec-Driven Agentic Development Methodology (SDD v2)

> Draft v0.8, pending review (v0.8 pilot revisions R10–R12: slice numbering, `planned` evidence, auth-triggered S2). In one sentence: **turn requirements into standardized, verifiable artifacts first, then let Agents implement—ten runs of the same requirement yield the same result.**
> Execution protocol lives in `skill: ax-sdd`, templates in `agent/templates/`; rules keep criteria only, while operational depth lives in Skills.

## 0 Goals & Non-Goals

Goals: verifiable requirements (every criterion decides pass/fail and binds to evidence), standardized artifacts (fixed fields/locations/statuses), reproducible execution, humans focused strictly on decisions and acceptance, tests anchored to acceptance.
Non-goals: writing documentation for process theater; chasing 100% autonomy; letting Agents invent business rules.
**Record current facts only**: specs state only behavior and design that must hold today—no changelogs, revision histories, "old vs. new" comparisons, or migration-origin narratives. History belongs in Git and audit logs, never in SDD.

### Notation Reference

| Symbol | Meaning | Used In |
| --- | --- | --- |
| `L0–L4` | Artifact layers: `REQ` → `PRD` → `SPEC` (single source of behavior) → Standard Artifacts → Delivery Evidence | Specs, Skills, templates |
| `G0–G7` | Gates: Intake → Domain → Spec → Contract → Test-first → Implement → Evidence → Deliver | `ax-pipeline` / `ax-sdd` / `REVIEW_SYSTEM` |
| `R0–R3` | Read levels: Routing → Single-domain spec → Cross-domain boundary → Full model | `ax-sdd` read sections |
| `ACC` / `TST` / `CAP` / `REQ` | Stable IDs for acceptance criteria / tests / capabilities / requirement entries | All layers reference IDs only; never repeat prose |

## 0.1 Single SDD Standard

All projects share one SDD schema, directory layout, artifact taxonomy, and gate set; each project supplies only its Owners, tech stack, commands, generated/read-only boundaries, and business facts. Defining project-specific SDD profiles, secondary manifest/domain/flow schemas, or custom project gate waivers is forbidden. Legacy layouts serve solely as migration sources—migrate to the standard and log gaps rather than running two standards indefinitely.

## 1 Two Tracks

| Track | Use For | Output | Write Spec |
| --- | --- | --- | --- |
| **Fast Path** | Bugs, localized tweaks, non-sensitive config, docs; no business semantic change | One fix + same before/after evidence + 4-line report | No |
| **SDD** | Business features/rules, I/O, external contracts, cross-domain semantics (including business-driven schema migrations) | `REQ→PRD→SPEC→Standard Artifacts→Code & Evidence` | Yes |
| **Non-Business Execution Plan** | High-risk technical/legacy migrations, cutovers, or ops recovery with no business semantic change | Single-file execution plan (e.g., `docs/ops/<topic>-plan.md`, deleted/archived when done) | No (forbidden in `sdd/`) |

When business boundaries are unclear, use SDD. Fast Path is not mini-SDD, and SDD is neither bloated Fast Path nor an engineering ticket queue: never create standalone `REQ` or `sdd/slices/` entries for pure technical migration plans, operational cutovers, or black-box test backfills (live-service test backfills attach directly to the protected domain's `sdd/specs/<domain>/{oracle,test}.md`).

## 2 Artifact Chain (`L0–L4`)

| Layer | Artifact | Single-Source Question Answered | Owner |
| --- | --- | --- | --- |
| L0 | `REQ` Raw Requirement | Who wants what, source, and constraints (without rewriting verbatim text) | Requester |
| L1 | `PRD` Domain Decomposition | Goals, journeys, **DDD domain boundaries**, capability list, scope, success criteria | Product / Domain Owner |
| L2 | `SPEC` Domain Spec | Behavior that must hold today: rules, IO, invariants, acceptance, verification | Domain Owner |
| L3 | Standard Artifacts | Data, contracts, logic flows, criteria, tests, module mapping | Architect / Domain Owner |
| L4 | `DELIVERY` | Observable behavior and acceptance evidence | Implementer + Lead |

- **L2 is the single source of behavior**; L1 is the source of intent, L3 is a projection, L4 is evidence; L2 wins any conflict.
- Reuse an existing `accepted` spec on the same topic when available; when replacing behavior, mark the prior spec `superseded` with explicit replacement links.

### 2.1 Single Field Ownership

| Fact | Sole Owner | Other Layers |
| --- | --- | --- |
| Verbatim quote / source / priority / admission / slicing | L0 | Reference `REQ-ID` |
| Goal breakdown / journeys / domains / aggregates / events / context map / success criteria | L1 | Reference `PRD`/`CAP-ID` |
| Term definitions | Project glossary or L1 (pick one) | Write `TERM-ID` only |
| Rules / IO / invariants / logic chains / behavioral scope | L2 | Reference `Rule`/`CAP-ID` |
| Criterion prose (`Passes`/`Fails`/`Where`/`Evidence`) | `ORACLE` | L2 cites `ACC-ID` only |
| Test cases / assertions / commands | `TEST` | Reference `TST`/`ACC-ID` |
| Data models / DDL | `DATA` | Reference table/entity names |
| External APIs & cross-domain contracts | Source contract files | Reference paths only |
| Logic diagrams | `LOGIC_FLOW` | L2 writes text chains only |
| Stage / evidence / closure | `DELIVERY` | Never written into `ORACLE`/`SPEC` |

**CAP ownership**: register in PRD when a PRD exists; otherwise register in S1 or set `cap: none`, downgrading traceability to `REQ→ACC→TST`.

## 3 Requirement Layer (`L0`/`L1`)

**REQ fields**: `id` (`REQ-<DOMAIN>-NNN`, or `REQ-INBOX-NNN` before domain assignment), `source`, `verbatim`, `goal` (one-sentence observable outcome), `window`, `constraints`, `acceptance_intent`, `status` (`intake→analyzed→planned→delivering→delivered`; plus `parked`/`rejected`).
**Admission**: observable goal, clear scope, traceable source, testable acceptance direction, named Owner; otherwise mark `parked`/`rejected` with rationale.
**Source**: every REQ must be a real business requirement with a traceable proposer/source; never register a REQ without a business source or reverse-engineer REQs from L2/code.
**REQ unit**: one independently acceptable business outcome per REQ. Module REQs are permitted only when a cohesive module has a single module-level business outcome (`Scope` lists the module's CAP index; `Goal`/`Acceptance Intent` states the module-level observable outcome); split any module with multiple independently acceptable outcomes. A module REQ must never treat a CAP list as its Goal.
**Slicing**: one requirement → optional L1 PRD → one or more slices; criteria: independently acceptable, single-domain closure preferred, does not cross shared boundaries; every slice declares `out_of_scope` (what is excluded and who decides).
**Naming**: terminology first (ID / name / one-line definition / Owner)—never coin unregistered terms; domains use business nouns; capabilities use `CAP-<DOMAIN>-NNN`; files use `S1-<slug>.md`/`S2-<slug>.md`/`spec.md`; never use implementation names, timestamps/people's names, or change titles as requirement names.
**ID namespaces**: `REQ`/`PRD`/`SPEC`/`CAP`/`FLOW`/`ACC`/`TST`/`TERM`/`INV`/`DATA`/`UNIT`; slice-level `ORACLE-<DOMAIN>-<slice>`/`TESTPLAN-<DOMAIN>-<slice>`; domain-level `DELIVERY-<DOMAIN>`. Monotonically incremented per domain; never reused.
**Numbering ranges (R10)**: domain specs use `001–099`; slices use `100–999` in sequential blocks (`100–199`, `200–299`, …), never reused within a domain; slice CAPs and ACCs share the same range.

**DDD decomposition (L1)**: split bounded contexts by business invariants, data ownership, linguistic ambiguity, and rate of change; aggregates specify root/entities/value objects, intra-aggregate invariants, and transaction boundaries; domain events specify state change, subscribers, sync/async, and idempotency keys; context maps specify relationships and contract Owners; distinguish core/supporting/generic domains; domains are not code directories—map them via the module index.
PRDs state journey `trigger → expected outcome` only, omitting internal steps and CAP details; the capability list records only name, value, and priority. Anti-patterns: partitioning by org chart, directory layout, CRUD tables, or technical layers.

**Mid-flight requirement changes**: stop coding → restate original requirement and delta → identify impacted criteria and blast radius (`L1`/`L2`/contracts/data/tests/ledger/release) → update and re-accept → resume from the earliest impacted gate. Edit directly only when impact is minimal and strictly bounded.

## 4 Vertical Thread: Chain → Criteria → Tests

**Logic chain (L2)**: trigger & preconditions (identity, auth, data state, idempotency key), steps & state (transitions, transaction boundaries, side effects), outputs & errors (rejection conditions—never allow "should fail but succeeded"), invariants. Chains describe behavior, not implementation steps.

**Acceptance Criteria (`ORACLE`)**:
```text
### ACC-<DOMAIN>-NNN — Title
Passes when / Fails on / Where (observable surface) / Evidence (command + exit code + TST-ID)
Evidence level: automated | manual | unverified
Protects: REQ-ID / CAP-ID
Negative proof: must | should | exempt (rationale + approver)
```
Oracle files hold criteria and evidence pointers only; release evidence goes into the ledger. Evidence levels: `automated` = command + exit code + test ID; `manual` = executor / timestamp / observable output / independent verifier (`verifier ≠ executor`); `unverified` = record gap and verifier, cannot be marked `done`. `Negative proof`: `must` for auth, billing, consistency, and idempotency; `should` otherwise; `exempt` requires rationale + approver.

**Tests (`TEST`)**:
```text
### TST-<DOMAIN>-NNN — Title
Protects: ACC-… / Preconditions / Observable checks / Boundary cases
Evidence layer: BlackBox | Browser | Manual (legacy Integration counts as BlackBox; new Unit forbidden)
Assertion source: spec | contract | fixture | bug report
Verification: command + expected exit code / key output
```
Assertions derive from criteria, contracts, invariants, or counterexamples—never from implementation constants. All tests are **external-boundary black-box tests** anchored on a `FLOW` (or a `not-required` single-step `ACC`): independent test directory, no importing internal packages, no internal mocks, Red-before-Green. Adding new internal unit tests or backfilling tests after implementation is forbidden. For live production services, reverse-align black-box tests and specs against running source without modifying production code.

**Traceability**: bidirectional validation across `REQ→CAP→ACC→TST→Evidence`: every REQ has ≥1 ACC, every ACC has ≥1 TST, every TST points to an existing ACC; orphans or broken links fail; S1 without a PRD may set `cap: none`.
**`planned` evidence (R11)**: before implementation, `level: unverified|planned` is allowed if `expected` (planned command/evidence), `reason`, and `owner` are specified; the validator accepts this with a warning, and G6/delivery must replace it with `automated` or `manual` evidence.

## 5 Horizontal Artifacts: Standard Set

**Minimum set**: S1 = five artifacts (`REQ` + `SPEC` + `ORACLE` + `TEST` + `DELIVERY`).

| Artifact | Trigger Condition |
| --- | --- |
| `PRD` | Large requirement, multi-domain, new domain, or domain boundary call needed from Product Owner |
| `DATA` | New/changed persistence, indexes, migrations, or backfills |
| `CONTRACT` | External APIs, cross-domain ports, generated artifacts, or event schemas |
| `FLOW` | An independent functional behavior (≥3 steps, async, state transitions, or cross-domain)—not a domain entry router |
| `FLOW COVERAGE` | Flow decision for every CAP; zero `required`/`untriaged` allowed before delivery |
| `S2` | Cross-domain writes, shared boundaries, auth/identity/payments/security/migrations/concurrency/release |
| `MODULE` index | New domain/module, or changed paths or verification commands |

**Explicit S2 triggers (R12)**: adding or changing an independent auth identity, approval or audit boundary, external-system access grant, or cross-domain data write escalates to S2 even within a single domain.

**Framework-neutral `MODULE`**: a module is whatever implementation/deployment unit the project declares; `source_contracts` may use any path or format (proto, OpenAPI, GraphQL, TS, internal RPC, queue schemas, etc.). Global rules neither assume a two-tier API/RPC split nor require `.api`/`.proto`; the tech stack is owned by the project's `modules.json` and project adapter layer.

**Carrier modules**: a business domain may have no dedicated module of its own and instead be hosted by another domain's module. Register hosting explicitly via `serves_domains` in `modules.json`; a flow's `Primary module` may be either an in-domain module or a carrier module declaring `serves_domains`. Business ownership remains with the flow's domain while implementation ownership belongs to the module—both must be visible on the graph; never fabricate empty modules or fake interface ownership.

Generate artifacts only when triggered—never author empty docs. While a slice is active, store L2/L3 files under `sdd/slices/<S1-id>/{spec,oracle,test}.md` (enabling collision-free parallelism); at G7 delivery closure, merge stable rules/ACC/TST/DATA/FLOW into domain-level `specs/<domain>/{spec,oracle,test}.md`, `data/<domain>.md`, and `flows/<domain>.md`, then delete the closed slice directory (history lives in Git). **S2 writes boundaries only**: identity & one-line goal, boundary table (`current → delta → compat/rollback`), event contract (schema/idempotency key/version), failure responsibility, compatibility window & rollout order, boundary invariants, and references to both domains' ACCs—never full domain rule sets, full IO catalogs, or criterion prose.

**Directory layout**:
```text
sdd/
  index/{domains,modules}.json
  slices/<S1-id>/{spec.md,oracle.md,test.md}   # slice-scoped, parallel-safe
  specs/<domain>/{spec.md,oracle.md,test.md}   # domain-level spec & L3 criteria/tests
  contracts/S2-<slug>.md
  data/<domain>.md
  delivery/<domain>.md                          # domain-level; slices append rows
  traceability.json
```

**Cross-cutting checklist (write when triggered)**: auth/identity, billing/quotas, data & SQL, security & privacy, performance/capacity, observability, recovery, compatibility/release; each states trigger condition, minimum requirement, and observation point/criterion.
**Multi-repo**: designate a single authoritative contract Owner; consumers hold projections only; specify rollout order, compatibility window, evidence ownership, and rollback order; pair cross-domain handoffs via `outbox`/`intake`.

## 6 Code-Layer Sequence

1. Domain-to-module placement (`domain → module → path → verification command`)
2. Contract first (source contract → codegen; never hand-edit generated outputs)
3. Black-box acceptance tests first (`FLOW` → `TST` independent black-box tests; submit `red_before_green` Red Evidence or declare non-automatable; no new internal unit tests)
4. Implementation (edit Owner paths only; keep business rules in domain/service layer; never alter black-box tests to fit code or sneak in internal unit tests)
5. Evidence (all ACCs green, commands & outputs logged to ledger; cross-domain backed by S2 evidence)

## 7 Gates (`G0–G7`)

| Gate | Exit Criteria | Review / Approval |
| --- | --- | --- |
| G0 Intake | Complete REQ, observable goal, track decided; **no open clarification questions** | Lead (A2); business ambiguity to Owner |
| G1 Domain | L1 `accepted` (compressible for small requirements) | Product / Domain Owner |
| G2 Spec | L2 `accepted`: every rule has criteria, every criterion has verification, zero placeholders, cross-domain escalated to S2 | A1 independent Agent + A2 gate; Owner `accepted` |
| G3 Contract | Source contracts updated and generated; mark N/A with rationale if unchanged | Implementer |
| G4 Test-first | TSTs exist; pre-implementation Red Evidence or explicit gap declaration | Implementer |
| G5 Implement | Owner paths only; generated boundaries untouched | Implementer |
| G6 Evidence | Every ACC has reproducible evidence (with level); `unverified` explicit | Lead (+ CI); R2/R3 |
| G7 Deliver | Complete traceability, L3 synced, ledger updated, S1 slice folded into domain `current` and deleted, supersede/archival done | Lead / User |

Halt conditions: unclarified requirement gap/ambiguity, unaccepted L2, scope spillover, mismatched evidence, or newly discovered cross-Owner/shared boundary—halt and return to the owning layer.
See `agent/docs/REVIEW_SYSTEM.md` for the review system (Agent-led: `A0` machine pre-check → `A1` independent Review Agent → `A2` Gate Review Agent; Owner decides business facts and `accepted` only).

## 7.5 Isolation & Closure of Drafts, S1 Slices, and `Current`

- `current` = domain-level `accepted` current facts (`sdd/specs/<domain>/{spec,oracle,test}.md`, `data/<domain>.md`, `flows/<domain>.md`); active slices (`sdd/slices/<S1-id>/`) and S2/incremental drafts record only the delta and never pollute unaccepted `current` specs.
- Drafts must stay `draft` and never masquerade as `accepted`; production code, `current` specs, and project registries remain frozen until `accepted`.
- **S1 slice closure sequence (mandatory at G7)**: after S1 passes G6 → merge stable rules, IO, invariants, ACC, TST, DATA, and FLOW into domain-level `current` artifacts → update `traceability.json` and `delivery/<domain>.md` → **delete the closed `sdd/slices/<S1-id>/` directory (Git holds history)**. Never leave `status: done` slices lingering in `sdd/slices/` as a dual source, and never keep "Phase-1 / transitional" logs.
- **Fixed S2 merge sequence**: S2 `accepted` → fold stable behavior into target `current` specs/flows/tests → update project registry → reconcile and archive draft; exact registry files and paths are defined by the project's `AGENTS.md`.
- Drafts/slices and `current` must never coexist as competing behavioral sources; on conflict, `current` represents live state and unclosed slices/drafts represent pending deltas—never overwrite one with the other blindly.

## 7.6 Derived Facts & Structural Pre-Checks

- Counts, coverage, statuses, and verdicts are derived facts computed from IDs, ledgers, and checkers—never manually duplicated across docs. Presentation layers may display them only if labeled derived and validated.
- Run a structural pre-check before Owner review / `accepted`: ID existence, bidirectional `REQ`/`CAP`/`ACC`/`TST`/`FLOW` links, count consistency, status/verdict consistency, and zero drafts registered as `accepted`/`current`; any failure is a `gap`.
- Structural pre-checks do not replace semantic review, but passing semantic review never overrides a structural contradiction.
- Wire machine validation into the project's own verification entry point; where none exists, recompute and record via project scripts/commands.

## 8 Statuses & Approvals

Lifecycle: `draft→accepted→executing→done`; exception `blocked`; replacement `superseded`. Only the user or project Owner may grant `accepted`—Agents never self-approve; once `accepted`, `rules`/`io`/`acceptance`/`verification` are frozen.
Progression: `SPEC accepted → ORACLE accepted → TEST accepted → executing → done`; **S1 bundled acceptance**: one Owner approval advances all three simultaneously (S2/cross-domain approved separately).
Separate `blocked` from human intervention: waiting on prerequisites, verification, acceptance, or evidence is always `intervention: none`; only authority, environment, release, or user-choice blocks are non-`none`.
RACI: Requester (goal/priority), Product/Domain Owner (domain/terminology/L1), Lead (routing/dispatch/gates), Implementer (in-domain implementation & evidence), Release Owner (release/rollback).

## 9 Agent Protocol

| Stage | Skill | Output |
| --- | --- | --- |
| Requirements / Domain | `ax-prd` | L0 REQ + L1 PRD (optional) |
| Specification | `ax-sdd` | L2 SPEC (`S1`/`S2`) |
| Architecture / Horizontal | `ax-arch` | `DATA`/`CONTRACT`/`FLOW`/`MODULE` (on trigger) |
| Implementation | `ax-dev` | Code + generated artifacts + evidence |
| Testing | `ax-test` | `ORACLE`/`TEST` |
| Review | `ax-review` | Gate verdicts & gaps |

Read levels: `R0` rules/index → `R1` own-domain L1/L2 → `R2` impacted domains' contracts/data/auth/integrations → `R3` full model/dependency graph.
Context budget: keep project index + per-domain summaries resident; read only the current layer + direct upstream; strip template instructions on finalization.
Handoff fields: `stage / status / artifacts / ids / acceptance / evidence (with level) / intervention / gaps`.

## 10 Machine Validation

The validator is an **on-demand tool, not a per-change gate**: after spec/requirement changes finish, a non-author Agent performs one independent verification (semantics + evidence)—that is the mandatory step. Use `validate-sdd` for migrations, bulk cleanup, or spot-checking suspected structural drift.
Usage: `--all <sdd>` for full validation (migrations, bulk cleanup, drift checks); `--self-test` runs 29 self-test cases.
It guards structure and parseable evidence only; criterion semantics and `accepted` remain human/Agent review judgments.

| Check | Coverage |
| --- | --- |
| Index | Unique domain/module IDs, enums, existing paths & contracts, acyclic dependencies, source/projection separation |
| Contracts | Filenames/IDs/statuses, required sections, zero placeholders in `accepted`, non-empty rule–criterion–verification, unique `superseded` |
| Rules ↔ Criteria | Every ACC referenced in domain spec Rules is defined in Acceptance, and every Acceptance ACC is referenced by a Rule; S2-referenced ACCs resolve within `sdd` |
| Current Facts | Specs contain no changelogs, revision histories, or migration-origin narratives (history lives in Git and audit logs) |
| Traceability | Bidirectional `REQ→CAP→ACC→TST`, zero orphans, parseable evidence (`automated`/`manual`; `planned`/`unverified` allowed pre-implementation with warnings) |
| Ledger | Stage/evidence/closure; cannot mark `done` below delivery; `deferred`/`out-of-scope` carry decision references |

Machines guard structure, statuses, traceability, and parseable evidence only; semantic quality, authenticity of `accepted`, and whether evidence actually proves the assertion are reviewed by humans/Agents. Projects wire validation into their own verification entry point; local evidence never substitutes for CI or release evidence.

## 11 Failure & Halt

Code disagrees with L2 → fix L2 or fix code, never declare "code is the truth"; two conflicting copies of the same fact → designate one authoritative source; unreproducible evidence → treat as `unverified`; implementation exceeds L2 → stop and split a requirement or update L2; edits outside Owner paths → reject and escalate to S2; release/rollback/production data → requires authorization.
Halt record: layer halted at, what is missing, who decides, and resume entry gate.

## 12 Pilots, Migration & Anti-Patterns

**Pilots**: paper walkthrough (structural feasibility) → single-domain pilot (real cost) → cross-domain pilot → legacy migration → multi-domain parallelism; log friction at every step and change rules only with evidence.
**Migration**: follow `agent/templates/SDD_MIGRATION.md` strictly (pre-check → index → layout → traceability & evidence → cutover & acceptance); promote long-lived specs to L2 (CAP blocks + ORACLE, batched by domain, tiered by quality); route active changes through L0/L1 then L2 without carrying over change names; freeze historical archives read-only; during migration mark the old system `frozen`, forbid dual-source edits, and enforce gates exclusively on the new system; complete the index schema in one pass with no degraded migration mode.
**Anti-patterns**: using change names or temporary prefixes as requirement names; decision archaeology inside specs; turning acceptance files into release logs; repeating identical fields across layers or registering one artifact in multiple places; turning temporary work packages into permanent docs; per-method tests or asserting against implementation constants; diagrams without rules or prose without criteria; declaring "page/endpoint built" as feature-complete; creating a change before requirements are clear; editing old and new sources in parallel during migration.

## 13 Asset Relationships & Open Items

`ax-sdd` + `SDD_SLICE`/`SDD_BOUNDARY` = L2 protocol & templates; `PRD`/`DESIGN`/`SPEC_DOMAIN`/`DATA_MODEL`/`LOGIC_FLOW`/`FLOW_COVERAGE`/`ORACLE`/`TEST_PLAN`/`DELIVERY` = L1/L3/L4 templates; `OPEN_ISSUES` = issue entry point; `SDD_MIGRATION` = legacy migration; `ax-prd`/`ax-arch`/`ax-dev`/`ax-test`/`ax-review` = stage protocols; `ax-domains` = domain decomposition; reference projects' domain-SDD setups are reference implementations, not secondary spec sources; project `sdd/` is the concrete instantiation whose paths and commands are owned by project `AGENTS.md`.
Open items: commit L3 artifacts to VCS only when triggered (never write untriggered docs); distinguish supporting domains by project role without forcing structural uniformity.

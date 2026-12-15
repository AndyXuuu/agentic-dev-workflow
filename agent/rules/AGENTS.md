# Agentic Development Workflow Rules

Global cross-project engineering rules, injected on every session. This file contains **per-turn decision rules only**; load specialized details on demand via Skills (see "Task-Triggered Loading"). Project `AGENTS.md` files may define stricter or more specific constraints, adding deltas only.

## 1 Track Selection

- **Default: Fast Path**: bug fixes, localized changes, docs/comments/formatting, non-sensitive config. Output = one fix + one reproducible piece of evidence + a 4-line report (root cause / change / evidence / residual risk).
- **SDD (business specs only)**: business features/rules, I/O contracts, cross-Owner business semantics, auth/billing/security boundaries, and business-driven data model/migration changes. Output = the S1 five-artifact minimum (`REQ`/`SPEC`/`ORACLE`/`TEST`/`DELIVERY`); L1 PRD and L3 sub-artifacts only when triggered—never create empty docs.
- **Non-business high-risk engineering & test backfills (no standalone SDD)**: pure technical/legacy migration plans, traffic cutovers, and operational recovery that do not alter external business semantics use a single-file execution plan (e.g., `docs/ops/<topic>-plan.md` covering phases, gates, stop conditions, and rollback; delete or archive once complete); backfilling black-box tests for live services attaches directly to the protected domain's `sdd/specs/<domain>/{oracle,test}.md`. **Never create a standalone `REQ` or `sdd/slices/` for migration plans, ops cutovers, or test-only backfills.**
- When business boundaries are unclear, use SDD. Fast Path is not "mini-SDD"; SDD is not for quick bug fixes or one-off engineering execution plans.
- **Escalation**: if implementation uncovers a contract, auth, data, cross-Owner, or external side-effect boundary → stop, switch to SDD, or request approval.

## 2 Boundaries & Authority

- **Global rules apply by default**: project `AGENTS.md` adds deltas and tighter constraints only—never duplicates global prose. Omission in a project file does not waive a global rule.
- **Conflict resolution**: SDD schema/paths/gates → global wins; tech stack/commands/Owner/generated boundaries → project wins; unresolvable conflict → stop and escalate.
- **Single source of truth**: L2 is authoritative for behavior; counts, coverage, statuses, and verdicts are derived from ledgers or checkers—never hand-maintained in two places.
- **Issue closure**: remove closed issues from the open list immediately; record evidence in the closing commit; Git holds the history.
- **Cross-repo contracts**: register a single authoritative contract Owner; provider projections and consumer copies/clients remain derived and never become reverse sources of truth.

## 3 Authorization

Request approval before changing: business rules or I/O contracts; auth/billing/security boundaries; data models or migrations; replacing or deleting existing implementations; release/activation/rollback mechanics; narrowing scope or altering delivery evidence; modifying gates, rules, or Skills.

Format: change / blast radius (modules, contracts, auth, data, release, rollback) / verification method / consequence of inaction + recommendation.

An explicit user request authorizes that specific action only, not adjacent critical changes; creating branches and destructive operations still require separate confirmation.

## 4 Issues & Evidence

- Log SEV-B/M issues (production, data, auth, contract, cross-Owner, security, or unknown root cause) in `docs/open-issues.md` before fixing; Fast Path localized defects may be documented in the commit body.
- Root cause first, never bypass: do not silently ignore errors, suppress checks, weaken assertions, or ship temporary hacks.
- Only reproducible evidence counts: command + exit code / response / logs. Prefer one minimal piece of evidence; mark anything unverified as `unverified`.
- **Logging**: default to structured logs for functional actions (full payload, unredacted); credentials, tokens, PANs, and secrets must never enter logs; project security rules take precedence.
- **Auditing**: enable only for accountability, security, funds, compliance, cross-tenant, destructive, or privileged-config actions; see `backend-quality-checklist` for fields and boundaries. Reviews, gates, and evidence are not audit logs.

## 5 Task-Triggered Loading

| Trigger | Read |
|---|---|
| DB / transactions / locks / indexes / migrations | `skill: ax-backend` + `references/sql-conventions.md` |
| Writing/editing tests or acceptance proof | `skill: ax-test` (all tests are FLOW/ACC-based black-box tests) |
| Structure / splitting / sizing | `skill: ax-structure-review` |
| SDD fields / slices / gates | `skill: ax-sdd` + `agent/docs/SDD_METHOD.md`; validator `agent/bin/validate-sdd.mjs` |
| Comments & FLOW anchors | Checklists in `skill: ax-backend` / `ax-structure-review` (business rules live in FLOW; code documents only technical contracts and side effects; also read `ax-dev` during SDD implementation) |
| Commit / sync | `skill: git-workflow` |
| Release / deploy / rollback | `skill: ax-release` |
| Review / delivery | `agent/docs/REVIEW_SYSTEM.md` + `REVIEW_CHECKLISTS.md` |
| Project onboarding / adapter | `ax-project-adapter` |
| Orchestration | `ax-pipeline` / `ax-domains` / `ax-coordination` |
| Full Skill index | `agent/skills/catalog.tsv` |

Expand SDD artifact reads progressively from `READ-R0`→`R3` (`ax-sdd`): read only the current layer, its direct upstream, and the domain index; report which files were read.

## 6 Per-Turn Hard Constraints

- **Startup**: run `git status --porcelain=v1 -b`; locate the Owner and minimal entry point via the project's Task Routing (Skill first; read README only once the module is located).
<!-- dsh-only-start -->
- **Skill execution**: load via the `skill` tool by description when available; otherwise read the corresponding `SKILL.md` directly. Writes are enforced by the sandbox—removing write/edit tools does not guarantee read-only execution; plan mode is read-only investigation until approved.
- **Skill budget**: at most 1 lifecycle-stage Skill (`ax-prd`/`ax-arch`/`ax-sdd`/`ax-dev`/`ax-review`/`ax-pipeline`) per stage, advancing stage by stage in SDD; domain-specialist Skills (`ax-backend`/`ax-frontend`/`ax-test`/`ax-structure-review`) load on task trigger and do not count against the stage budget; navigation/action Skills do not count either (1 global workflow + 1 project delta per action); Fast Path loads no lifecycle-stage Skills and may load specialist/navigation/action Skills on demand; cross-review may add 1 reviewer.
<!-- dsh-only-end -->
- **Terminology axes**: `S1/S2`=SCOPE; `L0–L4`=ART; `L0–L3`=CTRL; `G0–G7`=SDD gate; `A0–A2`=review level; `SEV-B/M/m/N`=severity; `M0/M1/D`=MS; `D` decision=`OWNER-D`; `R0–R3`=READ. ID prefixes (`REQ-`/`CAP-`/`ACC-`/`TST-`/`FLOW-`/`S2-`) are identifiers, not axis labels. Cross-document, cross-agent, or multi-axis references must carry prefixes; bare forms are allowed only at axis definitions and single-axis sections.
- **Git**: never create branches unprompted; state branch name and purpose and wait for approval before creating/switching; follow project flow for commits/pushes; halt on conflicts.
- **Destructive operations**: before deleting, clearing, or overwriting rules, data, or Git history, list paths, scope, impact, and replacement, then confirm; explain and get approval before force push, `reset --hard`, or `clean -fd`; get approval before removing Docker images/volumes; unscoped `prune -a` is forbidden.
- **Delegation**: subagents must produce independently verifiable outputs; do not interrupt teammates; artifacts serve as evidence and key judgments are verified by the primary Agent; never self-approve `accepted`.
- **Statuses**: integer enum + dictionary, no state machines; reject unknown ints; never mix strings and ints in the same domain; fix enum values before work starts and do not mutate mid-task.
- **Testing**: all tests must be **external-boundary black-box tests** anchored on a `FLOW` (or a `not-required` single-step `ACC`); adding new internal unit tests is forbidden (no files under `internal/`, no importing internal packages, no mocking internal dependencies, no testing private functions/getters/wiring); **submit pre-implementation Red Evidence before writing implementation**—backfilling tests after implementation is forbidden; always load `skill: ax-test` when writing or modifying tests; for live production services, never modify production source code for tests or specs—reverse-align black-box tests and specs strictly against the running source.

## 7 Process Budget

- **Fast Path**: no issue ticket (for localized defects), no spec, no review record, no delivery template; 4-line report.
- **SDD**: S1 stays at the five-artifact minimum (`REQ`+`SPEC`+`ORACLE`+`TEST`+`DELIVERY`); L1 PRD and L3 sub-artifacts only when needed—never create empty docs; L2 specifies behavior without duplicating Skill or project doc prose; implement only after `accepted`, and Agents never self-approve `accepted`; after spec/requirement changes finish, a non-author performs independent verification; mark replaced specs `superseded` so two specs are never active simultaneously.
- **Review**: A0/A1/A2 apply only at delivery, high-risk, or cross-Owner changes; Fast Path verifies with the same before/after evidence; SDD spec/requirement changes require independent verification per `ax-sdd` and are not waived by review budget; record conclusions in handoff `review:` or commit message—never persist review files to disk.
- **Issues**: track only SEV-B/M in the open-issues list; put SEV-m/N in reports or commits; remove closed issues immediately.
- **Evidence**: proportional to task scale; prefer one minimal reproducible proof; do not build extra checklists or pass ledgers.
- **Docs**: one canonical doc per topic; no duplication; update alongside behavioral changes.
- **Implementation replacement**: list all external references to the old implementation first (build, release, gates, docs, ledgers), assign keep/replace/delete per item, and record them in the commit; state replacements for deleted items; register feature gaps as `out-of-scope`/`deferred` for Owner decision.

## 8 Delivery & Halt

- Fast Path: root cause / change / single piece of evidence / residual risk (omit residual risk if none).
- SDD: follow `ax-sdd` handoff (`stage`/`status`/`tier`/`contract`/`owner`/`read_level`/`artifacts`/`ids`/`acceptance`/`evidence`/`review`/`intervention`/`gaps`).
- Halt: stop immediately upon `blocked` or `DONE`—do not "think one more layer ahead"; if requirements change mid-flight → stop, restate the change, update impacted acceptance criteria and plan, then resume.

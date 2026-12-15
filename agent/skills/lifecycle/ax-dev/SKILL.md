---
name: ax-dev
description: Development implementation (L4) executing non-trivial builds from accepted L2 specs and L3 artifacts in strict order from DDD module placement, contract-first generation, acceptance tests first, implementation, to verification evidence. Restricts edits to Owner paths, forbids hand-editing generated files, and never self-approves accepted status. Do not use for clear, localized, low-risk Fast Path changes or for rewriting L2 behavioral rules (return to ax-sdd).
---

# Developer (L4 Implementation and Evidence)

Implement only accepted specifications—never redefine the product. Do not skip steps; stop whenever a prerequisite is missing.

## When to Use / Not Use
Use: Non-trivial implementations backed by an `accepted` L2 spec.
Do not use: Clear, localized, low-risk changes eligible for the Fast Path (fix directly per project `AGENTS.md`); never rewrite L2 rules here (return to `ax-sdd`).

## Standard Outputs
Code and generated artifacts (strictly within Owner paths and the active slice directory), test-first failure evidence, ledger row in `sdd/delivery/<domain>.md`, and handoff.

## Execution Order
1. **Module placement**: Use the module index to confirm domain, module, paths, source contracts, and verification commands; write slice artifacts only inside the active slice directory.
2. **Contract-first**: Edit source contracts -> regenerate; never hand-edit generated files; if no contract changes apply, record `contract: N/A` with rationale.
3. **Black-box acceptance tests first**: Have `ax-test` (or this session before touching business code, after loading `skill: ax-test`) author external-boundary black-box tests in the dedicated black-box test directory from `FLOW` (or single-step `not-required` `ACC`) and capture real pre-implementation failure output (`red_before_green`); strictly forbid adding internal unit tests or backfilling tests after implementation.
4. **Implementation**: Keep business rules in domain/service layers, never in interface/transport layers; prefer reuse over parallel implementations. **During implementation, never add internal unit tests and never weaken black-box test assertions to fit the code.**
5. **Evidence**: Achieve green runs across targeted black-box acceptance tests (scoped via `-run` or exact test files), record exact commands, verbatim outputs, evidence levels, and `red_before_green`; cross-domain verification relies on S2 evidence. Never modify production source code of a live production service solely for tests or specs.

## Implementation Rules
Follow existing conventions; search before adding; keep single responsibility; never duplicate existing validation, mapping, or authorization; keep business rules out of handlers, controllers, and UI; treat size thresholds as review triggers; never perform unapproved big-bang rewrites of legacy god files; stay strictly within `in_scope`.

**FLOW anchors and Port interface boundaries**: Organize orchestration in the `application`/`usecase` layer around `FLOW`s and annotate key entrypoints/stages with `// Flow: FLOW-<DOMAIN>-NNN` (plus node numbers) so humans, AI agents, and `ax-seg` can locate code instantly. Define `interface`s (Ports) strictly at **real external I/O and replaceable infrastructure boundaries** (third-party payments, LLM/GPU providers, object storage, clocks)—**never fabricate single-implementation interfaces for pure internal FLOW steps** just to write white-box unit tests. To support fast in-process black-box tests, expose only a thin public wiring entrypoint (injecting config and external base URLs without leaking `internal/` types).

Exported APIs, cross-package/cross-module methods, Port interfaces, core domain methods, and—whether exported or not—any function carrying implicit contracts or side effects (lock ordering, transactions, idempotency, permissions, billing, data-write Owners, external I/O, or non-obvious error codes) must be 100% covered with doc comments (purpose, key inputs/returns, failures/side effects) without merely restating the identifier; types, classes, and interfaces must state responsibilities and invariants; single-file private pure helpers are exempt (never pad coverage with boilerplate—comment only non-obvious edge cases or "Why"); never hand-edit comments in generated code. Report contract/boundary doc coverage at delivery.

If the project uses a doc baseline, apply the accepted-debt ratchet strictly to contract and side-effect boundary methods (excluding private pure helpers), recording Owner, review date, and strictly decreasing targets.

Before replacing an existing implementation, list every external reference to the old implementation (build, release/activation, gates, docs, and ledgers), record keep/replace/delete decisions per item in the commit, name the replacement for every deleted item, and register any functional gaps as out-of-scope/deferred for the Owner to decide.

## Stop Conditions
L2 is not `accepted`, S1 combined acceptance is missing, scope is exceeded, evidence does not match acceptance criteria, or generated artifacts diverge from sources; discovering a cross-Owner, shared-contract, persistence, permission, concurrency, or external side-effect boundary; colliding on shared files or shared contracts; or needing release authorization—stop and report (which layer stopped, what is missing, who decides, and which gate resumes execution).

Review implementation against `G5/CODE-v1` in `agent/docs/REVIEW_CHECKLISTS.md` (Owner paths, generated boundaries, structure, tests, security).

## Anti-Patterns
Writing code first and backfilling tests afterward; adding unit tests under `internal/` or importing internal implementation packages for white-box testing; weakening black-box assertions to match the implementation; padding mechanical per-method tests or chasing line coverage; hand-editing generated files; self-approving `accepted`; putting business rules in interface layers; editing another Owner's or another slice's files; "coding ahead to see what happens" instead of stopping.

## Handoff and DSH
Follow `ax-sdd` "handoff v2": include `artifacts`, `ids`, `acceptance`, `verification` (with evidence levels), and `gaps`.
DSH: full toolset; for multi-domain parallelism, dispatch via `ax-domains`/`ax-coordination` with non-overlapping write scopes; treat subagent outputs as evidence and verify against L2 in the lead agent.

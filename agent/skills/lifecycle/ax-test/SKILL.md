---
name: ax-test
description: FLOW-based black-box testing and acceptance verification (L3 ORACLE/TST) translating accepted FLOW and ACC criteria into external-boundary black-box tests and regressions with reproducible evidence. Strictly forbids adding internal unit tests, importing internal implementation packages, mocking internal dependencies, or backfilling tests after implementation. Use for acceptance proof on any behavioral change or reverse-aligning live production services; do not use to design L2 specs (use ax-sdd) or write production code (use ax-dev).
---

# Tester (FLOW-Based Black-Box Acceptance Verification)

All tests are **external-boundary black-box tests** driven by `FLOW` (or single-step `not-required` `ACC`); oracles must be independent of implementation, and internal unit tests or post-implementation test backfills are strictly forbidden.

## When to Use / Not Use
Use: Turning ACC criteria into black-box tests, selecting verification layers, and producing reproducible evidence for any behavioral change.
Do not use: Authoring L2 specs (use `ax-sdd`) or implementing business logic (use `ax-dev`); never derive assertions from implementation internals or constants.

## Standard Outputs
- ORACLE criteria and TST cases following the templates and evidence tiers in `ax-sdd` ("ORACLE" and "TST"): 7-field ACC (including Evidence level and Negative proof tier) and TST fields (including `Flow` attribution, Assertion source, and expected Verification exit code).
- **Evidence levels**: `automated` = command + exit code + TST; `manual` = executor / timestamp / observable output / verifier (!= executor); `unverified` = gap pointer, never `done`.
- **Slice placement**: `sdd/slices/<S1-id>/test.md`; append to domain-level DELIVERY ledger only—never write to another slice's files.

## Execution Order
1. Read L2 `acceptance`/`verification`, the matching `FLOW`, and external source contracts; if ACC is missing or undecidable, report a gap back to L2 rather than inventing criteria.
2. Confirm all 7 ACC fields (`Passes when` / `Fails on` / `Where` / `Evidence` / `Evidence level` / `Protects` / `Negative proof`).
3. Author TST entries and black-box test code in the dedicated black-box directory (e.g., `tests/flows/` or `sdd/conformance/`): `Assertion source` is required and must point strictly to criteria, contracts, invariants, or counterexamples; drive strictly through external entry points (HTTP/RPC/Webhook/Queue/Cron/Browser) and assert only externally observable facts (responses, real DB/Redis state, requests received by third-party stubs).
4. **Red-before-Green**: for every new feature or bug fix, run the black-box test BEFORE modifying production code to capture genuine pre-implementation failure output (compiles cleanly, fails specifically because target behavior is absent) and record `red_before_green`; never backfill tests after writing production code.
5. **Physical role isolation**: `ax-test` reads only specs, FLOWs, and contracts to write black-box tests and capture red runs; during implementation, `ax-dev` excludes the black-box test directory from `write_scopes` and must never weaken assertions to fit the code.
6. **Reverse-aligning live production services**: for live production services (e.g., repos where production source code must remain untouched), backfill black-box tests and specs strictly from externally observable behavior of the running source—**never modify or refactor production source code for "testability"**; write backfilled criteria and test cases directly into the **protected business domain's `sdd/specs/<domain>/{spec,oracle,test}.md`** and external black-box test directory, and **never create a standalone `REQ` or `sdd/slices/<S1-test>/` pseudo-business slice for testing**; log any conflict between observed behavior and specs as a gap/open-issue for Owner adjudication.
- Negative proof: `must`-tier items (authorization, billing, consistency, idempotency) require genuine negative black-box cases (invalid input, unauthorized access, concurrent replays, dependency failures) or a verified mutation-failure record; never bend assertions to suit the implementation.

## Full FLOW-Based Black-Box Testing (`flow-blackbox-only`)

- **1 FLOW = 1 black-box test file**: the unit of testing is a behavioral path, not a method or source file; every TST declares `Flow:` (FLOW ID + covered nodes), and every new test file/case must declare `// Flow: FLOW-<DOMAIN>-NNN` and `// Protects: ACC-<DOMAIN>-NNN`.
- **Three black-box scenario classes per modeled FLOW**: (1) Main path (external entry -> response + real DB/Redis/external stub state); (2) Every failure, rejection, risk-control, and authorization denial row in the `Failure and recovery` table; (3) Concurrency and idempotent replay. All three may live in the same FLOW test file, bounding total test volume strictly to FLOW count.
- **Single-step ACC without a flow**: when a CAP is marked `not-required`, place its test in the same black-box test directory with `// Flow: none (not-required)` and `// Protects: ACC-...`, testing the contract through the external entry point; neither force artificial FLOWs for testing nor open a loophole for internal unit tests.
- **Fast in-process black-box harness (avoid slow multi-container startups)**: Do not rebuild containers or launch full clusters per test; prefer bootstrapping the external boundary in-process through a thin public wiring entrypoint (e.g., Go's `httptest.NewServer(router)`), paired with a persistent test DB (isolated per-test schema or transaction) and in-process HTTP stubs for third-party providers (payments, LLM, GPU, webhooks). Lock down FLOW steps and inter-step seams via four external surfaces: entry responses, real DB intermediate/final states, external stub call sequences & fault injection, and async side effects—never fall back to mocking `internal/` packages for speed.
- **Hard ban on internal unit tests**: **eliminate the `Unit` tier entirely**; forbid adding `*_test.*` files under `internal/` or implementation directories, forbid black-box tests from importing internal implementation packages, forbid mocking internal services/repositories/helpers, and forbid testing private functions, getters/setters, constructors, wiring, or mock call counts. Isolate external third-party dependencies strictly via in-process contract stubs (e.g., `httptest.Server`).
- **No coverage padding & legacy pruning authorization**: never add tests to chase line or branch coverage; once a `FLOW`/`ACC` is protected by external black-box tests, deleting brittle post-hoc internal mirror unit tests is positive cleanup, not weakened verification.
- **Incremental gate**: run `check-flow-tests.mjs --changed` before committing (enforces strict full-file checks on newly added test files; on pre-existing modified test files, inspects only newly added `git diff` lines—allowing dead-stub cleanup while blocking new `internal/` imports or new test functions smuggled into legacy internal test files).

## Coverage Inspection (G4/G6)

Evaluate Test/TST content against `G4/TEST-v1` and evidence against `G6/EVID-v1` in `agent/docs/REVIEW_CHECKLISTS.md`. Key criteria: every applicable condition of each ACC has an observable assertion; shared tests are verified per ACC; assertions trace to criteria/contracts/invariants/counterexamples; `manual` evidence stays in the ledger with all four required fields; suite-level pass never replaces per-ACC evidence; every modeled FLOW has main-path, failure, and boundary evidence—any omission is a gap.

## Stop Conditions
Missing or undecidable ACC; assertions obtainable only from implementation constants; unreproducible commands; missing any of the four `manual` fields; attempting to mark `unverified` as `done`—report the gap and never fabricate evidence.

## Anti-Patterns
Backfilling tests after implementation; adding unit tests under `internal/` or importing internal packages; mocking internal services/repositories; writing mechanical per-method tests or asserting against implementation constants; passing off whole-package `go test ./...` as per-ACC evidence; mislabeling `manual`/`unverified` as `automated`; chasing coverage metrics; adding "drive-by tests" without `Flow:`/`Protects:` attribution; altering live production source code just to make testing easier.

## Handoff and DSH
Follow `ax-sdd` "handoff v2": populate `verification` with commands, exit codes, TST IDs, and evidence levels.
DSH: select the verification tier before running commands; edit only test files inside Owner paths; treat subagent results as evidence verified by the lead agent.

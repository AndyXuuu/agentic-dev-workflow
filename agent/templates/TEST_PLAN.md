# TEST_PLAN — FLOW-based Black-Box Tests (L3)

> All L3 tests are **external-boundary black-box tests** derived from `FLOW` (or single-step `not-required` `ACC`). Assertions come solely from acceptance criteria, contracts, invariants, and counterexamples; adding new internal unit tests or backfilling tests after implementation is prohibited.
> One file per slice: `sdd/slices/<S1-id>/test.md`, using ID `TESTPLAN-<DOMAIN>-<slice>`. `unverified` items may never close as `done`.

## Identity

- ID: `TESTPLAN-<DOMAIN>-<slice>`
- Oracle: `ORACLE-<DOMAIN>-<slice>`
- Status: `draft | accepted | executing | done`
- Owner:

## Admission Rules

- [ ] `Protects` points to an existing ACC that is decidable in ORACLE
- [ ] `Flow` ownership is explicit: `FLOW-<DOMAIN>-NNN` (including covered nodes), or `none` with a `not-required` rationale
- [ ] Placed in a dedicated black-box directory (`tests/flows/` or `sdd/conformance/`); no new tests under `internal/`, no importing internal implementation packages, and no mocking internal dependencies
- [ ] `1 FLOW = 1 black-box test file`; no new `Unit` layer tests, and no padding tests per method or for coverage metrics
- [ ] New features and bug fixes provide pre-implementation failure evidence (`red_before_green`); active production services reverse-align black-box tests against live source without modifying production code
- [ ] Assertion source is attributable: `spec | contract | fixture | bug report`
- [ ] Verification provides an exact reproducible command (with `-run`/specific test file—never masquerading a package-wide pass as per-ACC proof); `manual` entries must record executor/timestamp/output/reviewer
- [ ] Never assert against implementation constants, private method names, or call counts; file/case headers declare `// Flow:` and `// Protects:`

## Evidence Layers

| Layer | When to Use | Proves | Does Not Prove |
| --- | --- | --- | --- |
| BlackBox | All backend/contract/data/async `FLOW`s and single-step `ACC`s (legacy `Integration` maps here) | End-to-end observable behavior from external entrypoint through real DB/Redis/external stubs | Frontend interaction details |
| Browser | User-visible interactions and page states | Real UI reachability and interactive state | Non-UI backend error paths |
| Manual | Real third-party systems, approvals, or production environments that cannot be automated | Human-observed evidence (all four required fields present) | Repeatability |

## Cases

### TST-<DOMAIN>-NNN — <Protected Behavior>

- Protects: `ACC-<DOMAIN>-NNN`
- Flow: `FLOW-<DOMAIN>-NNN` (Node #n; if no flow, write `none` + `not-required` rationale)
- Preconditions:
- Observable checks: (business-observable assertions only; no method names)
- Boundary cases: (invalid input, permissions, concurrency, idempotency, recovery)
- Evidence layer: `BlackBox | Browser | Manual`
- Evidence level: `automated | manual | unverified`
- Assertion source: `spec | contract | fixture | bug report`
- Red before green: (pre-implementation failing command + key failing assertion line; for active production service reverse-alignment, write `reverse-aligned: live service untouched`)
- Verification: (exact reproducible command with `-run`/test file + expected exit code/key output)

## Coverage and Gaps

| ACC ID | TST ID | Status | Gap Notes |
| --- | --- | --- | --- |

## Verification Commands

- Focused / Suites / Unautomatable:

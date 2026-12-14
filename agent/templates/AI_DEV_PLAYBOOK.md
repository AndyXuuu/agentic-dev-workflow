# AI Development Playbook (Project Template)

> Copy this file to `docs/AI_DEV_PLAYBOOK.md` in your project and replace `<>` placeholders with project-specific facts. Global rules live in `~/.dsh/AGENTS.md`;
> this document covers only **how this project uses AI for development**: who owns what, when to stop, and what counts as done.
>
> After copying, add a pointer line in the project's `AGENTS.md` so agents follow it:
> `See docs/AI_DEV_PLAYBOOK.md for the AI development playbook; see <frontend-dir>/AGENTS.md for frontend constraints (admin consoles default to shadcn-admin).`

## 0 Goals and Non-Goals

- Goals: reproducible outcomes across repeated runs of the same requirement; verifiable AI deliverables; humans focus on decisions and acceptance.
- Non-Goals: letting AI decide business rules; chasing full autonomy; manufacturing documents merely to satisfy process shape.

## 1 Roles

| Role | Who | Owns | Does Not Do |
|---|---|---|---|
| User / Business Owner | You | Goals, priorities, business decisions, final acceptance | Does not write implementation details |
| Lead Session | Session in the project workspace | Routing, authoring specs, task dispatch, acceptance rollup, merging | Does not write business code (except shared files with no business semantics) |
| Domain Session / Teammate | Session scoped to a single domain | Implementation and evidence within its domain | Does not touch other domains; does not self-approve acceptance |
| CI / Gates | Scripts | Objective facts | Does not make judgment calls |

## 2 Two Channels (Do Not Mix)

| Channel | When to Use | Deliverable | Who Approves |
|---|---|---|---|
| **Fast Path** | Bug fixes, local implementation tweaks, docs/config changes with **no change to business semantics** | Targeted fix + same reproducible before/after evidence | No prior approval required; execute directly |
| **SDD** | Business features, business rules, I/O contracts, external interfaces | Written spec first (S1 slice / S2 boundary), then implementation | Spec `accepted` status may only be granted by the User or Business Owner |

When in doubt, use SDD.

## 3 Workflow (Seven Steps, Each with an Exit Condition)

| # | Stage | Input | Output | Exit Condition | Owner |
|---|---|---|---|---|---|
| 1 | Intake | One-line request | Goal, impacted domains, risk level | Can state clearly what is changing and why | Human + Lead |
| 2 | Route | The three items above | Channel + tier (Fast Path / S1 / S2) | Channel is unambiguous; escalate on disagreement | Lead |
| 3 | Spec | Routing result | Spec: `goal/terms/rules/io/invariants/scope/acceptance/verification/assumptions` | `accepted` (human-confirmed); return to step 1 if acceptance criteria cannot be written | Lead + Human |
| 4 | Plan | Spec | Changed-file list, `write_scopes`, verification commands, rollback plan | Scope and commands are executable | Lead |
| 5 | Implement | Plan + Spec | Code + evidence (commands and outputs) | Edits stay within `write_scopes`; evidence is complete | Domain Session |
| 6 | Verify | Evidence | Acceptance verdict | Gates pass + evidence matches criteria + diff stays in scope | Lead (+ CI) |
| 7 | Deliver | Acceptance verdict | Merge and recorded follow-ups | Merged onto a clean main branch | Lead |

**Three stop triggers**: spec is not `accepted`, scope is breached, or evidence does not match acceptance criteria. Stop and step back—never "code first and see what happens."

## 4 Artifacts and Locations

| Artifact | Location | Notes |
|---|---|---|
| Spec | `docs/contracts/S1-<slug>.md` / `S2-<slug>.md` | Single source of truth for behavior; PRD/DESIGN/tests are derived projections |
| Tasks | Team task board (or `.dsh/work-queue.json`) | Includes `write_scopes`, acceptance criteria, and blocking dependencies |
| Evidence | Task description | Commands + output summary + changed paths; do not paste large code blocks |
| Design Contract | `<project design contract, e.g. DESIGN.md / sdd/ui/design-system.md>` | Component reuse rules, semantic styling, and ban list (admin consoles default to `shadcn-admin`) |
| Change History | Git commit history (not written into SDD) | One entry per merge; no duplication |

## 5 Gate Matrix

| Stage | Command | On Failure |
|---|---|---|
| Before every commit | `<lint / typecheck>` | Fix until green; skipping is prohibited |
| Domain verification | `<minimal test command for this domain>` | Fix; if blocked, stop and report the gap |
| Design contract / UI gate | `<project frontend lint / typecheck / design check command>` | Resolve all reported issues; do not add exemptions |
| Before merge | `<integration tests / make verify>` | Run full suite once; do not re-run domain suites redundantly |
| Before release | `<release gate>` | Decided by Release Owner |

## 6 Task Card Template (Copy When Dispatching Work)

```yaml
subject: <one-line summary starting with a verb>
description: |
  Goal: <observable outcome>
  Scope: edit only <path>; write_scopes=<dir>
  Acceptance: <command or observable fact with clear pass/fail criteria>
  Verification: <commands to run>
  Boundaries: <files/contracts that must not be modified>
  Deliverable: handoff block + git diff --name-only + command output
write_scopes: [<dir>]
blocked_by: [<prerequisite task id>]
```

Anti-patterns: `polish this page`, `see what else can be improved`, `use your best judgment`—never dispatch a task without decidable acceptance criteria.

## 7 Human Review Checklist (5 Minutes)

1. Does `git diff --name-only` stay strictly within `write_scopes`?
2. Do the evidence commands actually map to the acceptance criteria, and does the output look genuinely executed?
3. Structure: does the implementation reuse the project's component library (e.g., `shadcn-admin`'s `src/components/ui`), match page structure, and handle Loading / Empty / Error states?
4. Visuals: side-by-side comparison with sibling pages, 320px viewport, dark mode, keyboard Tab navigation, empty state, and error recovery.
5. Follow-ups: was any required follow-up silently skipped?

## 8 Metrics (Weekly, Track Trends Not Single Data Points)

| Metric | How to Measure | Target Direction |
|---|---|---|
| First-pass acceptance rate | Accepted tasks / total tasks | Up |
| Rework count | Number of `reopen`ed tasks | Down |
| Gate violations | `<project lint / typecheck / design contract violation count>` | Down to 0 and locked |
| Spec reuse rate | Tasks matching an existing `accepted` spec / total tasks | Up |
| Lead context footprint | Lines injected per turn; average lines per task | Down |

## 9 Exceptions

- **Emergency hotfix**: fix via Fast Path with reproducible before/after evidence; backfill the spec and regression test within 24 hours and note it in the Git commit message.
- **Cross-domain change**: always use S2; write the boundary table first, then execute per domain serially or in parallel.
- **Spec vs. implementation conflict**: the spec wins; if the spec is outdated, supersede it explicitly—never silently conform to code.
- **Environments AI cannot verify**: document the exact gap and who will verify it; never report "passed."

## 10 Command Quick Reference

```bash
# Specs
~/.dsh/bin/new-contract.sh S1 <slug> docs/contracts
~/.dsh/bin/check-domains.sh .
# UI (replace with actual scripts from package.json)
<frontend lint / typecheck / build commands>
# Coordination
~/.dsh/bin/queue.mjs list    # File-backed queue when Teams is unavailable
```

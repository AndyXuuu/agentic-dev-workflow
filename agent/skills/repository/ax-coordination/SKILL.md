---
name: ax-coordination
description: Cross-domain work dispatch and handoff protocol using a persistent queue (integer states 0..4 with dictionary-mapped names) for task assignment and Git commits/merges as implementation and integration signals. The primary session never directly edits another domain; cross-domain work goes through an outbox and enqueue. Use for multi-worktree, multi-domain parallel execution where merge and decision boundaries must be controlled.
---

# Cross-Domain Coordination

A domain coordination model derived from multi-domain engineering workflows, stripped of terminal orchestration (in DSH, domain sessions are sub-sessions and do not require terminal wakeups).

## Two Planes - Do Not Mix

| Plane | Source of Truth | Use For | Do Not Use For |
|---|---|---|---|
| Queue | `<repo>/.dsh/work-queue.json` (Git-ignored) | Cross-domain dispatch, claiming, handoff, and decisions | Sending task text directly to a running session; proving code has passed checks |
| Git | Commits and merges | Implementation signal (domain local commit) and integration signal (primary `--no-ff` merge) | Substituting queue state for whether commits actually exist |

The queue only answers "who owns this and what stage is it in"; whether code was actually written is answered by Git.

## Roles

| Role | Where | Responsibilities |
|---|---|---|
| primary (main session) | Primary worktree (clean `main`) | Create tasks, route work, write cross-domain S2 specs, merge, and summarize; **never edit domain directories** |
| domain session | Dedicated worktree + branch | `next` -> `claim` -> implement -> local commit -> `publish`; edit only its own directory |

In DSH, a domain session is `subagent(cwd=<worktree>, ...)`; once done, it returns a handoff, and the primary session records `merge` and runs `git merge --no-ff <sha>` on a clean `main`.

## Status Constants

```text
TASK_STATUS       = { READY:0, CLAIMED:1, PUBLISHED:2, MERGED:3, CANCELLED:4 }
TASK_STATUS_NAMES = { 0:"ready", 1:"claimed", 2:"published", 3:"merged", 4:"cancelled" }
INTERVENTION_STATUS       = { NOT_NEEDED:0, PENDING:1, RESOLVED:2 }
INTERVENTION_STATUS_NAMES = { 0:"not-needed", 1:"pending", 2:"resolved" }
```

Queue storage, comparisons, and CLI internals all use integers; names are only for display and `--status` input. There is no extensible state graph.
Unknown status values must be rejected and never silently fall back to a default (unknown ints raise an error immediately; legacy string states are mapped explicitly only on read).
`intervention.status=PENDING(1)` blocks `claim` (the task awaits a decision and cannot start); `decide` transitions it to `RESOLVED(2)` and unblocks execution.
External task-board labels (`pending`/`in_progress`/`completed`) are display labels only and are never written into queue status fields.

Commands (script installed at `~/.dsh/bin/queue.mjs`, source in brain at `agent/bin/queue.mjs`):

```bash
queue.mjs init                                   # Initialize queue (writes default policy into the file)
queue.mjs enqueue --workspace domain-x --id ID-1 --title "..." --spec "..."
queue.mjs list [--workspace domain-x] [--status ready|0]
queue.mjs next --workspace domain-x              # Pre-claim check; exits with code 3 if none available
queue.mjs claim --id ID-1 --workspace domain-x
queue.mjs publish --id ID-1 --commit <sha>       # Domain local commit
queue.mjs merge --id ID-1 --commit <merge-sha>   # Primary bookkeeping after merge
queue.mjs decide --id ID-1 --option A --actor user --rationale "..."
queue.mjs check                                  # Structural self-check
```

`spec` must be self-contained: goal, changes, constraints, ownership, and observable acceptance criteria. Other sessions understand the task exclusively through it.

## Startup Check (Every Session Start)

```bash
git status --short --branch
git worktree list
queue.mjs list
```

Record: whether the current branch and working tree are clean, `HEAD` vs. upstream status, which tasks are in each `TASK_STATUS` value, and which have `intervention.status=PENDING(1)`. **Do not edit code, claim tasks, or send messages until this check is complete.**

## Cross-Domain Work

- When encountering changes owned by another domain: **stop on that portion**, write an outbox entry (stating goal, current state, and acceptance criteria in `spec`), and `enqueue` it for the target workspace. The target domain session performs the work; the primary session never substitutes for it.
- Never send task text directly to another running session; the queue is the sole entry point.
- When both sides must edit the same shared file, write an S2 spec first, declare an exclusive window, and execute serially.

## Non-Interruption Protocol (Default)

**Nobody interrupts anybody**: Lead does not call `interrupt_agent`, and teammates do not send messages to Lead. Interruptions drop context and create false impressions that work is finished. All handoffs go through the task board in append order.

| Direction | Action | Forbidden |
|---|---|---|
| Lead -> Teammate | `team_task_create` (with clear acceptance criteria) -> `team_task_update action=reassign owner=<teammate>`; only if the teammate is `inactive`, send a minimal poke ("check the task board") | Sending task body via message; interrupting an active turn |
| Teammate -> Lead | `action=complete` + `action=edit` to write results and evidence into the task description; then check for remaining `pending` tasks under its own name and continue if any exist | Sending completion messages to Lead (silent mode) |
| User -> Anyone | Add work by creating a new task (append), without preempting the active turn | Cutting in line via direct messages |

**Completion semantics**: `complete` must include verification evidence (commands, outputs, file paths). Without evidence, keep the task `in_progress` and note the gaps in the description; if marked complete in error, bounce it back with `action=reopen`. This prevents the board from being polluted by "looks done" tasks.

**Three delivery channels (ordered by disruption level)**:

| Channel | Usage | Wakes Lead? |
|---|---|---|
| Task description | Append structured results and evidence via `edit` on your own task | No |
| **`[msg]` inbox** | When a teammate needs Lead awareness or a decision, call `team_task_create` with `subject="[msg] from <name>: <one-line summary>"`, no owner, status `pending`, and full details in the body | **No** (a ready task does not wake anyone) |
| `send_message` | Only when the user explicitly requests "tell me immediately" | Yes |

`[msg]` acts as Lead's inbox with no extra files or tools—it reuses the shared task board and is naturally persistent, queryable, and non-disruptive.
Lead scans `[msg]` at the start of every turn via `team_task_list(status=pending)`.

Fixed sequence for processing a `[msg]` item (`complete` can only transition from `in_progress`):

```text
team_task_get -> team_task_update(action=claim, expected_revision=N)   # Claim; owner becomes lead
              -> team_task_update(action=complete, expected_revision=N+1)
```

**Known limitation (DSH runtime behavior)**: When a teammate's turn ends, the runtime automatically sends Lead a "Background subagent ... finished + closing message" notification; teammates cannot suppress this at the tool layer. Thus 100% zero-interruption is not currently achievable. What we control is ensuring **teammates do not actively send messages** and keeping the closing message to a single word ("Done"), so the runtime notification itself carries no payload. Real handoff content lives on the task board.

**Why a poke is still needed**: In DSH, "a task becoming ready does not wake anyone", so teammates will not wake up on their own. Lead sends an empty-payload nudge ("check the task board") only when the target is `inactive`; it is read at a step boundary and never preempts an in-flight turn.

Use the template in `references/spawn-prompt.md` for teammate spawn prompts—it locks in silent mode, the task loop, and non-interruption. Lead's operating checklist is in the same file.

## Waiting Discipline (Do Not Hang Lead)

- **Do not wait by default**: finish the turn right after dispatching work so Lead becomes `inactive` and does not block user input.
- When same-turn synchronization is strictly required, cap `wait_agent` at **<=60s** and call `list_agents` before looping to confirm someone is still running; if nobody is running, return immediately.
- When the user wants to interject mid-turn, stop the current turn before sending; otherwise messages queue until the next step boundary.

## Per-Turn Opening Routine (Lead Fixed Actions)

Whenever returning to the session and before responding to anything, spend <=5 calls scanning three views. Write nothing unless processing the inbox.

```text
1. team_task_list(status=pending)        # Inbox + unassigned tasks
2. team_task_list(status=in_progress)    # Active / stalled work
3. team_task_list(status=completed)      # Pending verification (check for lead-verified in description)
```

Handle findings with fixed actions:

| Observation | Immediate Action |
|---|---|
| `pending` item starting with `[msg]` | `get` -> `claim` -> read content -> `complete`; if a reply is needed, append to the original task description before closing or create a reply task |
| New `pending` task with no owner | `reassign` to the target domain; poke with "check the task board" only if the target is `inactive` |
| `in_progress` idle for a long time | Read description for gaps; if genuinely blocked, `edit` to document the blocker and `reopen`—do not chase via messages |
| `completed` without `lead-verified` in description | Verify evidence (commands run, `git diff --name-only` within `write_scopes`) -> `edit` to append `lead-verified: <date> <verdict>`; if it fails, `reopen` with gaps |
| Non-empty `writeScopeWarnings` | Two tasks touch the same area; serialize them or adjust `write_scopes` |

`lead-verified` is the sole acceptance marker: teammates write only "done + evidence", while Lead appends the verdict line. Without it, a task is unverified even if its status is `completed`.

### Verification Is Not Re-Running (Avoid Redundant Work)

Lead verification is **auditing**, not **redoing**. Gates already run inside the task with readable output are not re-run by default.

| Check | Owner | Cadence | Notes |
|---|---|---|---|
| Domain minimal gate (build/test/contract check) | Teammate | Every task | Commands and output written into task description |
| Evidence audit + change scope | Lead | Every task (seconds) | Read commands/output; verify `git diff --name-only` stays within `write_scopes` |
| Cross-domain / integration gate (full-repo verify, post-merge regression) | Lead or CI | Once pre-merge | Teammates cannot run this layer |
| Spot re-run | Lead | Sampled or high-risk | Only when evidence is missing/suspect or changes touch payment/auth/migrations |

Rule of thumb: **running the same command at two layers is waste**—either the teammate runs it and Lead audits, or CI runs it. Lead only has three valid reasons to re-run: missing/untrusted evidence, cross-domain impact, or high-risk boundaries. Everything else just pays twice.

## Decisions and Intervention

Tasks may include `--intervention-type` and `--decision-class`. When `decision_class` belongs to business semantics (`product-behavior` / `payment` / `identity` / `ux` / `policy` / `data`), only `user` or `owner` may run `decide`; `primary` may only decide repository/process issues. The script rejects unauthorized `decide` calls.

Waiting for evidence, verification, or acceptance is not an intervention: use `intervention.type=none`, and do not treat "no reply yet" as a blocker.

## Completion Criteria

- An empty queue does not mean the work is done. Cross-check against the SDD delivery ledger / acceptance checklist and enqueue any actionable omissions.
- A domain session's verification is its own minimal check; the primary session must run cross-domain evidence (integration/contract tests) before merging.
- `PUBLISHED(2)` only means "ready for primary integration", not "already on `main`".

## Running in DSH

- Launch domain sessions via `subagent(cwd=<worktree>)`; use `send_message` to continue and `interrupt_agent` to stop.
- Sub-sessions inherit the primary session's preset and tool surface; assign models by role (see the delegation table in global rules).
- Never infer task state from terminal panes, process liveness, or message receipts—rely strictly on the queue and Git.

## Agent Teams Mode (Experimental Bundle Installed)

With `@deepseek-ai/dsh-experimental-agent-team-profile` installed, coordination shifts from "file queue + sub-sessions" to "team task board + named teammates":

| Capability | Tool | Notes |
|---|---|---|
| Spawn teammate | `spawn_teammate(name, description, prompt, context: fresh\|fork)` | Lead-only; teammates are **persistent**, named, and resumable; defaults to `fresh` (no Lead history copied); `fork` copies history |
| Messaging | `send_message(target, message)` | Send to `lead` or any teammate; delivered at step boundary if running, or wakes a new turn if idle |
| Discovery / wait / interrupt | `list_agents` / `wait_agent` / `interrupt_agent` | Teammates can also message one another |
| Task board | `team_task_create(subject, description, blocked_by[], write_scopes[])` | Shared DAG; `write_scopes` declares expected modified path prefixes (advisory) |
| Board view / update | `team_task_list` / `team_task_get` / `team_task_update` | States: `pending -> in_progress -> completed` (`deleted` removes the item) |

Limits: `maxMembers=8`, `maxTasks=256`.

**Trade-offs** (verified empirically):

- Teams provides **communication and a task board**, not **directory isolation**: `spawn_teammate` has no `cwd` and no per-teammate model/preset; teammates inherit Lead's workspace and tool surface. Enforcing "edit only your own domain directory" relies on `write_scopes` + prompt discipline + diff auditing.
- Installing this bundle **explicitly disables `subagent` / `subagent_fork`** via the bundle patch (four lines of `disabled: true`), so `subagent`-based `cwd` isolation is unavailable on this profile. For hard directory isolation, open sessions in a **profile without Teams** or accept "shared workspace + advisory `write_scopes`".
- The file queue (`queue.mjs`) remains the coordination mechanism when Teams is not installed or across machines; when Teams is installed, use the task board to avoid split-brain state.

Verified locally (2026-10-22): create task -> teammate claims (owner recorded) -> executes -> completes (revision 1->3) -> `send_message` returns one-line summary; teammate then goes `inactive` and wakes on `send_message` when needed.

## What Is Omitted

Traditional multi-terminal setups rely on a terminal orchestrator to manage panes, `wake` idle domains, and poll delivery ledger state. DSH has no long-lived terminal workers, so none of that is needed: domain sessions are created on demand and converge via handoffs. What is preserved are the four core primitives: **integer queue status constants + Git signals + cross-domain outbox + decision boundaries**.

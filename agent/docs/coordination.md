# Cross-Domain Coordination Protocol

Origin: distilled from cross-domain collaboration practices in a real multi-domain project (extracted from collaboration-layer specs, `COORDINATION_RUNBOOK`, `sdd/`, and command/status constants in `scripts/orchestration-queue.mjs`, without inspecting business code). Read on 2026-10-22 at `main@83e50f9`.

## 1 What Cross-Domain Coordination Solves

It is a mature pattern for **single-repo, multi-domain, multi-workspace development with a single coordinator**: Go backend + React admin console, where each domain (`identity`, `commerce`, `drama-catalog`, etc.) owns its own **worktree + branch**, and `primary` handles coordination and integration merges only.

| Mechanism | Role |
|---|---|
| `orchestration/work-queue.local.json` (Git-ignored) | Cross-domain dispatch and handoff: `TASK_STATUS` (`0` ready / `1` claimed / `2` published / `3` merged / `4` cancelled) |
| Git commit / merge | Implementation signal (domain local commit) and integration signal (`primary` `--no-ff` merge) |
| `AGENTS.md` bootstrap obligation | Every new session reads rules, checks Git status, and checks the queue before doing work |
| Cross-domain rule | Never directly edit another domain: write an outbox entry and enqueue work for the target Owner |
| `sdd/` (manifest + index + contracts + delivery ledger) | Evidence chain for specs, routing, and delivery closure |
| `intervention.decision_class` + `resolution_policy` | Only user/Owner decides business semantics; `primary` decides process only |
| `intervention.status` (`INTERVENTION_STATUS`: `0` not-needed / `1` pending / `2` resolved) | `pending` blocks `claim`; `decide` transitions to `resolved` to unblock; unknown statuses error without fallback |
| Orca | Terminal panes, waking idle domains, waiting for settlement (optional) |

What it explicitly forbids matters even more than what it permits: never send task text directly to a running domain; never infer state from terminal titles or acknowledgments; an empty queue does not mean "done"; never expand scope unilaterally across domains.

## 2 Mapping to DSH

| Original Multi-Domain Design | Control-Plane Implementation | Notes |
|---|---|---|
| Domain worktree + branch | Identical: `git worktree add ../<repo>-domain-<x> -b domain/<x>` | Independent directory per domain sharing one repository |
| Domain session (terminal worker) | `subagent(cwd=<worktree>)` | Created on demand; continue via `send_message`, stop via `interrupt_agent` |
| Orca dispatch / wake | Not needed | DSH has no long-lived terminal workers |
| Queue file | `agent/bin/queue.mjs` + `.dsh/work-queue.json` | Retains status constants and policies; drops terminal probing |
| `primary` `--no-ff` | Primary session merges on clean `main`; `queue.mjs merge` records ledger state | Git remains the source of truth for integration |
| Delivery ledger | Project-side `sdd/delivery/` used as-is | Bound to SDD; never moved into `brain` |
| Decision policy | Actor validation in `queue.mjs decide` | Rejects `primary` for business-class decisions |

**Not ported**: the 1,250-line `OrchestrationQueue` (terminal probing, wake loops, delivery probes)—those are Codex/Orca runtime details with no equivalent in DSH. We port the **protocol**, not the runtime implementation.

## 3 Adoption Steps (Project Side)

1. Create worktrees: `git worktree add ../<repo>-domain-<x> -b domain/<x>`, one per domain.
2. Initialize queue: `queue.mjs init`; add `.dsh/` to `.gitignore`.
3. Register domains in `docs/domains.tsv` (using the `ax-domains` format) and validate with `check-domains.sh`.
4. Add three rules to project `AGENTS.md`: bootstrap check (Git/queue), cross-domain changes via outbox + enqueue, and business decisions reserved for Owners.
5. Primary session: `next` to find `READY(0)` → match domain → `subagent(cwd=worktree, prompt=spec)` → receive handoff → verify diff paths → `merge` and record.
6. Domain session: `next` → `claim` → implement per spec → local commit → `publish --commit`.

## 4 Relationship to Existing `ax-*` Skills

- `ax-domains`: where domains live, directory boundaries, and who executes cross-domain work (upstream of this doc).
- `ax-coordination`: queue and handoff status constants (this doc).
- `ax-sdd`: what the task is (the spec); the queue carries only *who does it and what stage it is in*.
- `ax-review`: pre-merge evidence verification.

In one sentence: **specs define *what to do*, the queue defines *who does it and where it stands*, and Git defines *whether it was done*.**

## 4.1 Agent Teams (Installed)

`@deepseek-ai/dsh-experimental-agent-team-profile@0.2.1-rc.2` is installed in the desktop profile (takes effect after restart). It upgrades "queue + subagent" to "task board + named teammates":

- `spawn_teammate` spawns persistent teammates (Lead-only), starting with a fresh context by default;
- `send_message` communicates directly between teammates and the Lead; `wait_agent` waits for completion; `interrupt_agent` interrupts;
- `team_task_create`/`list`/`get`/`update` manage a shared task DAG with advisory `write_scopes` and `blocked_by` dependencies;
- Capacity limits: `maxMembers=8`, `maxTasks=256`.

**It does not support per-teammate `cwd` or model selection**, and this bundle explicitly disables the four `subagent` / `subagent_fork` primitives, so isolating `cwd` via subagents is unavailable under this profile. Practical trade-off: shared workspace + advisory `write_scopes` + diff verification at acceptance; if hard directory isolation is required, use a separate profile without Teams installed.

Verified (2026-10-22): Lead created `task-1` (`write_scopes=agent/skills`) → spawned `domain-probe` → teammate claimed (`owner=domain-probe`) → executed → completed (revision `1→3`) → replied with a one-line result via `send_message`; teammate transitioned to `inactive` and remained re-wakeable. Task board, `write_scopes`, `claim`/`complete`, and peer-to-peer messaging all worked end-to-end.

Rollback: remove `@deepseek-ai/dsh-experimental-agent-team-profile` from `dsh.profile.bundles` and `dependencies` in the profile `package.json`, run `pnpm install`, and restart.

## 5 Risks

- The queue is a local file and does not sync across machines; cross-machine collaboration still relies on Git and specs.
- Subagent writes to worktrees are constrained by the workspace sandbox: worktrees must reside inside the session workspace or an approved path.
- Queue state can go stale: if a task is `PUBLISHED(2)` but the commit was lost, `check` only validates structure and cannot detect missing objects—always run `git cat-file -e <sha>` before merging.

---
name: ax-domains
description: Split a repository by domain and execute with sub-sessions so each domain has one directory and one owner while the primary session handles routing, cross-domain specs, task dispatch, and verification rollups. Use for multi-domain projects, cross-directory features, and parallel work requiring conflict and merge risk control.
---

# Domain Splitting and Sub-Session Orchestration

Partition a repository along business boundaries: **one domain = one directory + one Owner + one spec + one verification command**.
The primary session does not write business code; it handles routing, cross-domain specs, task dispatch, and verification rollups, while domain sub-sessions execute the actual changes.

The goal of partitioning is not parallelism for its own sake, but **non-overlapping writes**: disjoint directories -> two domains can change simultaneously without colliding -> merge conflicts shrink to a small, controlled set of shared files.

## Registry

Place `docs/domains.tsv` at the repository root (five tab-separated columns): `domain`, `owner`, `path`, `verify`, `contract`.
Template: `~/.dsh/bin/../templates/DOMAINS.tsv` (in brain: `agent/templates/DOMAINS.tsv`). Validate with `~/.dsh/bin/check-domains.sh <repo-root>`.

- A directory belongs to at most one domain; no two domains may share or nest each other's `path`.
- `contract` points to the domain's active spec (S1); use `-` if none exists yet, meaning the next business change must author a spec first.
- Shared files (root `package.json`, shared interfaces, root configs, build scripts) **belong to no domain**.

Cross-worktree dispatch, claiming, and merge bookkeeping follow the queue protocol (`skill: ax-coordination`, script `~/.dsh/bin/queue.mjs`): specs define "what to build", the queue defines "who owns it and what stage it is in", and Git defines "whether it was built".

## Primary Session Responsibilities

1. **Routing**: map each request to a single domain. Touching two or more domains, or any shared file -> elevate to S2 and write a boundary spec first.
2. **Specs**: in-domain changes use the domain's S1 spec; cross-domain changes use S2, detailing current behavior on both sides, accepted deltas, compatibility, and rollback.
3. **Dispatch**: `subagent(prompt, cwd=<domain path>)` with one independent deliverable per call; include the spec path, the domain-only edit boundary, and the required handoff format in the prompt.
4. **Rollup**: verify `acceptance` and `verification` item by item; cross-domain acceptance is governed by S2.

What the primary session must not do: never edit domain directories directly, never launch two parallel sub-sessions in the same domain, and never accept work on a sub-session's behalf.

## Who Executes Cross-Domain Work

Cross-domain work has **exactly one executor**; two sessions must never write to the same boundary concurrently. Select the executor by boundary type:

| Cross-Domain Scope | Executor | Rationale |
|---|---|---|
| Shared files, root config, dependency versions, build scripts (no business semantics) | **Primary session** | Mechanical, small surface area; primary has the clearest view of global constraints |
| Interface/contract defined by one domain and consumed by another | **Source contract Owner's domain session** (lead domain) | A contract has one canonical source Owner; it updates its own side and the shared interface, while consumers only update their own directories |
| Public APIs, data models, permissions, migrations, release boundaries | **Human** (Agent produces S2 spec and evidence only) | Blast radius and irreversibility exceed single-session authority |

Regardless of executor, three invariants hold:

1. An `accepted` S2 spec (boundary table, compatibility/rollback, acceptance criteria) must exist before touching code.
2. Only one executor writes to a shared boundary at any time; when both sides need changes, execute **serially**, never in parallel.
3. Acceptance requires cross-domain evidence (integration/contract tests, real call chains)—never stitch together per-domain unit tests to claim "everything passed".

The primary session spawns the lead domain session with `subagent(cwd=<lead domain>)` and must state explicitly in the prompt: "This session is the sole executor for this cross-domain change; you may edit shared file X; do not edit `<other domain>` directories."

## Sub-Session Responsibilities

- Write only inside the domain directory at `cwd`; if shared files or another domain must change, **stop and report** rather than expanding scope.
- Read the domain's S1 spec before implementing; if missing, report the gap instead of guessing.
- Close with the `ax-sdd` handoff block (`status/tier/contract/owner/read_level/closure/business/accepted/verification/intervention/gaps`), where `verification` cites actual commands executed and their results.
- Include the modified file list (`git diff --name-only`) in the handoff so the primary session can audit boundaries.

## Context Budget (The Real Token-Saving Lever)

DSH **cannot** hard-isolate reads: the sandbox constrains writes only, and `read`/`grep` with absolute paths can still inspect sibling directories. Token efficiency therefore rests on three verifiable mechanisms rather than asking an agent "please do not read":

1. **Directory-scoped rule loading**. DSH loads `AGENTS.md` along the ancestor chain from `repo-root -> cwd`. Placing domain rules in `<domain>/AGENTS.md` ensures only sessions rooted in that domain load them; sibling domain rules **never** enter context (template: `agent/templates/DOMAIN_AGENTS.md`; record deltas only, never copy global rules).
2. **Context discipline** (encoded in domain `AGENTS.md` and dispatch prompts): domain sessions read only their own directory and spec; request cross-domain details from the primary session; scope `grep`/`glob` by path and bound `read` with `offset`/`limit` instead of dumping entire files.
3. **Compact handoffs**: domain sessions return only the handoff block + `git diff --name-only`—no pasted code or full logs.

Two common pitfalls:

- **Nested `.agents/skills/` are not discovered**: DSH scans skill roots only at the repository root (`<repo>/.dsh/skills`, `<repo>/.agents/skills`) plus user-level roots, not inside domain subdirectories. Keep domain-specific guides as plain Markdown referenced by `<domain>/AGENTS.md` and read on demand—outside the global catalog and out of per-turn context.
- **`subagent_fork` duplicates the entire conversation prefix**: dispatch to domains with `subagent` + a self-contained spec, never `fork`.

The single highest-leverage optimization is **avoiding one-shot subagents for domains**: every spawn repays the full persona + global rules + tool schema tax. Making domains **persistent sessions** (each keeping its own context and communicating strictly through the queue) while the primary session retains only handoffs is what truly scales context. In DSH, peer communication across persistent sessions requires Agent Teams (experimental, peer messaging); with plain subagents, communication is strictly hub-and-spoke (primary <-> its sub-sessions), not peer-to-peer.

## Out-of-Bounds Audit

Sandboxing is scoped to the **session workspace**; setting `cwd` to a domain directory does not shrink write permissions. "Edit only your own directory" is therefore a process constraint enforced at verification via path auditing:

```bash
git diff --name-only <base>   # Every path must fall under the domain's path
```

Any path outside the domain triggers a bounce back to the sub-session or escalation to S2 handled by the primary session. Any shared file (root `package.json`, public interfaces) appearing in the diff is automatically treated as cross-domain.

## Conflict Control

| Scenario | Approach |
|---|---|
| Two domains editing only their own directories | Safe in parallel (`workflow` `parallel`/`pipeline`, or separate `subagent` calls) |
| Both sides need to edit the same shared file | Serialize: primary writes S2, declares an exclusive window, then domains apply changes one by one |
| Two changes within the same domain | Execute sequentially in the same sub-session; never launch two |
| Large or experimental refactors | Isolate with git worktrees (`dsh-experimental-tool-worktree` or `git worktree add`); merge after verification |
| Merge conflict | Stop, bring conflicting files and both intents back to the primary session, and resolve against S2 boundaries; never force-overwrite |

## Concurrency

- Default concurrency matches the domain count, capped by `maxActiveSubagents` (default 8).
- Every sub-session pays a cold-read context cost, so larger domains amortize better; small tasks do not warrant sub-sessions—execute directly in the primary session (Fast Path).
- Sub-sessions cannot spawn nested sub-sessions by default (`maxDepth=1`); adjust configuration before designing two-level fan-out.

## Running in DSH

```text
1. Read docs/domains.tsv and project AGENTS.md
2. Domain match -> read its S1 spec -> subagent(cwd=<path>, prompt=<spec + constraints + handoff requirements>)
3. Receive handoff -> audit acceptance/verification -> summarize if passing, or return to the same sub-session with gaps
4. Cross-domain -> write S2 first -> dispatch serially or in parallel per domain
```

- Assign model tiers by role: `worker` for implementation, `explorer` for read-only discovery, `reviewer` for verification (see the delegation table in global rules).
- Sub-sessions inherit the primary session's preset and tool surface; do not assume automatic read-only vs. write differentiation—switch to `/permission ax-readonly` when hard read-only enforcement is needed.
- Approval prompts from sub-sessions bubble up to the same UI; spawning too many at once floods approvals, so batch by domain.

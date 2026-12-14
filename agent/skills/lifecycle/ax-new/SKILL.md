---
name: ax-new
description: Universal session migration and handoff for any DSH workspace (brain, project, or docs repo). When the user inputs `ax-new` (alone, by @path, or mentioned), immediately summarize the current session into a copy-ready handoff without asking for further confirmation. Also use when approaching turn/context limits, completing a milestone, or preparing to open a fresh DSH session manually. Outputs goal, workspace facts, verified completions, in-progress work, open issues/tasks, required reading, and next steps. Never auto-creates sessions (unsupported by DSH) and never hard-stops mid-task.
---

# ax-new — Session Handoff

## Default Invocation

When the user enters `ax-new` (standalone, `@agent/skills/lifecycle/ax-new/`, or mentioned), execute this skill immediately:

```text
Summarize the current session and output a handoff
```

Do not ask the user to confirm with extra phrases like "summarize current session" or "prepare for a new session."

Compress the current session into a **copy-ready, verifiable, secret-free** bootstrap pack for the user to start a fresh DSH session manually.

## When to Use

- The session reaches soft or hard thresholds:
  - Soft: 40–60 turns, or ~35% context pressure;
  - Hard: 80–100 turns, or ~50% context pressure;
  - These thresholds mean "stop opening new problems," not "abort the active task mid-flight."
- A stage or batch completes and you are preparing to rotate the coordinator session.
- The user asks to "summarize this session," "hand off," "prepare a new session," or "rotate sessions."
- Too many active subagents (>5) require draining and wrapping up before handoff.

## When Not to Use

- Do not hard-stop mid-problem without reaching a handoff-safe state.
- Do not attempt to spawn a new session automatically: DSH requires the user to open one manually.
- Do not replace workspace issue/task lists, SDD specs, or Git; a handoff is a navigation pointer, not a new source of truth.
- Works in any DSH workspace; if Git, SDD, or an issue tracker is absent, substitute current tasks, plans, and file state.
- Do not copy raw chat transcripts, failed experiments, or sprawling subagent histories.

## Pre-Handoff Safety Boundary

Verify that current work is in a handoff-safe state first:

- Active writes, transactions, or batch operations have completed or rolled back to a consistent state;
- No unfinished tests, migrations, or releases are dangling;
- No active subagents are still mutating files;
- No uncommitted changes lack a clear Owner;
- The current problem is at a runnable, verifiable checkpoint.

If any condition fails:

1. Open no new problems;
2. Narrow the active task to the smallest deliverable slice;
3. Finish that slice, or explicitly mark it `IN_PROGRESS` with a concrete next step;
4. Never leave behind "half-written code + unknown test results."

## Read-Only Inspection

Read using actual workspace paths:

```text
git status --porcelain=v1 -b   # branch / upstream / working-tree status
Injected rules (global + project AGENTS; already injected at runtime, do not re-read)
Workspace issue/task entry point (if present; otherwise current tasks/plans)
Active SDD accepted specs / delivery ledger (if present)
Current tasks / goals / plan
Active subagents and their write scopes
```

Do not re-read `AGENTS.md` just to "double-check rules"; re-read only if rule files changed, injection is missing, or `Updated instructions` appeared.
New sessions follow the project `AGENTS.md` Context Budget: load the task skill first (at most 1 lifecycle stage skill), then read a module README only after locating the target module.

Do not read the full old session transcript by default; use current workspace facts only. If the user explicitly asks to recover missing context, run targeted keyword searches against the old session log and read only matching excerpts—never import full transcripts.

Never include in a handoff:

- Secrets, tokens, cookies, passwords, or private keys;
- Full sensitive payloads;
- Unverified "done" claims;
- Rejected past proposals;
- Long chat excerpts.

## Targeted Recovery from Old Sessions

Do not read old sessions by default. Ask the user or perform targeted lookup only when:

- The handoff is missing critical state;
- The user says "the old session also had X";
- A specific past decision or failure evidence must be traced;
- Current issue lists and Git history cannot explain the workspace state.

Procedure:

1. Locate the old session ID or log path;
2. Search strictly by ID, keyword, or file path;
3. Read only matching hits and minimal surrounding context;
4. Tag recovered items as "recovered from prior session" with source pointers;
5. Never import whole conversations, full subagent logs, or stale assumptions into the new session.

## Output Format

Output exactly one fenced Markdown block ready to copy. Fixed template:

```markdown
# NEW SESSION HANDOFF — <workspace> — <YYYY-MM-DD HH:mm>

## 1. Bootstrap

- cwd: <absolute path>
- preset: <preset>
- branch: <branch, if present>
- HEAD: <short sha, if present>
- worktree: <clean|dirty|worktree path, if present>
- old session: <id or not referenced>
- old session record: <path or N/A>
- Injected rules: global + project `AGENTS.md` (injected at runtime; do not re-read)
- New session policy: fresh, no fork; do not read old session by default; targeted lookup only if user requests gap recovery
- Loaded skills: <1 stage skill or none; list action skills separately>

## 2. Current Goal

- Stage / Release: <...>
- Objective this round: <...>
- Out of scope: <...>

## 3. Current Workspace Facts

- Branch: <..., if present; otherwise N/A>
- Uncommitted files: <count; list grouped by Owner; without Git, list modified files>
- Unmerged branches / worktrees: <..., if present>
- Last verification: <command / exit code / result>

## 4. Completed / Verified

| Item | Result | Evidence |
|---|---|---|
| <issue/REQ> | done | <command + exit code / file / log> |

Items without evidence must be marked `UNVERIFIED`, never `done`.

## 5. In Progress / Partial

| Item | Current State | Remaining | First Next Action |
|---|---|---|---|
| <...> | IN_PROGRESS | <...> | <...> |

## 6. Open Issues / Tasks

- `<ID>` `SEV-*` — <one-line summary>
- List open items only; closed issues have already been removed from the list with evidence in their closing commits (`git log -S "<ID>"`)—do not reference closed IDs.
- Order per the workspace issue/task list (or current task/plan if no tracker exists), never by old-session order.

## 7. Required Reading

- Already injected: global + project `AGENTS.md` (do not re-read unless modified)
- <project task skill or module README — pick 1 per Context Budget>
- <workspace issue/task entry point, if present>
- <accepted spec / contract, if present>
- <files relevant to active task>

## 8. Subagent Status

- Cumulative: <n>
- Currently active: <n>
- Active IDs / write scopes: <...>
- Disposition: <waiting to wrap up / drained / no new spawns>

## 9. Next 3 Actions

1. <action + acceptance check>
2. <action + acceptance check>
3. <action + acceptance check>

## 10. Prohibitions / Constraints

- Do not read the old session by default; targeted lookup only on explicit user request, never full load
- Rules are already injected—do not re-read or restate; load at most 1 stage skill (plus 1 action skill for commit/release)
- Do not create review record files (put verdicts in handoff `review:` or commits); do not cite closed issues
- Do not fork
- Do not cross Owner boundaries or hand-edit generated files
- Do not implement behavioral changes before `accepted`
- <project hard constraints>

## 11. New Session Starter Prompt

You are the new coordinator session for <workspace>. Global and project `AGENTS.md` are already injected by the runtime—do not re-read or repeat them.
Start with `git status --porcelain=v1 -b`, then load 1 task skill per project Context Budget (read a module README only after locating the module).
Do not read the old session by default; if the user explicitly asks to recover missed details, search the old session by keyword.
Begin with "Next 3 Actions"; spawn a fresh subagent per issue keeping at most 3–5 active (if applicable).
After each batch, verify, merge, and update the issue list together; record review verdicts in handoff `review:` and keep only open issues in the issue list.
```

## Execution Steps

1. Inspect project rules, issue list, active specs, and Git status.
2. Confirm current work is at a safe boundary; if not, wrap up a minimal slice or mark `IN_PROGRESS`.
3. Count active subagents without enumerating full history; list only active ones and their write scopes.
4. Separate "Completed" from "In Progress"; every completed item requires verifiable evidence.
5. Emit the handoff block; do not write it to a project file unless the user explicitly asks to save it to disk.
6. Once the user pastes it into a fresh session, stop accepting new work in the old session and start fresh.

## Self-Check

Verify before outputting:

- [ ] Zero secrets or full sensitive payloads
- [ ] Every `done` item has evidence; unverified items are marked `UNVERIFIED`
- [ ] In-progress work is not reported as done
- [ ] Uncommitted edits have clear Owners
- [ ] Next steps contain 3 executable actions
- [ ] Explicitly states "do not read old session by default; targeted lookup for gap recovery; no fork"
- [ ] Notes rules are already injected (no re-read) and skill loading respects the budget
- [ ] Open issues exclude closed items; review verdicts have a defined home (handoff/commit)
- [ ] Handoff is not represented as `accepted` or a specification source

## Anti-Patterns

- Hard-stopping on turn limits and leaving half-written code behind;
- Listing dozens of historical subagent sessions;
- Substituting chat summaries for issue lists or specs;
- Writing "should be fine" or "mostly done" in the handoff;
- Pasting secrets or raw request/webhook payloads;
- Telling the new session to re-read injected `AGENTS.md` or preemptively load multiple stage skills "just in case";
- Leaving closed issues in open lists or persisting standalone review-log files;
- Claiming a new session was automatically created or migrated.

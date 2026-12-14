---
name: git-workflow
description: Safely execute local Git commits and remote synchronization. Use when asked to git commit, save progress locally, git sync, fetch, pull, push, merge, rebase, publish the current branch, or check local/remote sync status; covers diff scope verification, secret scanning, verification evidence, commit messages, divergence handling, non-destructive integration, conflict stop-gates, and push-scope review.
---

# Git Workflow

## Core Boundaries

1. Read applicable `AGENTS.md` files and repository Git documentation first; project rules govern allowed branches, merge direction, commit format, and verification commands.
   If the task includes releasing, deploying, activating, rolling back, or verifying whether an environment runs a new build, finish the commit/sync steps here and then hand off to `skill: ax-release`—never execute releases casually inside this Skill.
2. Treat existing working-tree changes as user assets. Never overwrite, discard, hide, or sweep unrelated modifications into the current task's commit.
3. Treat commit and sync as separate authorizations: requesting a local commit does not authorize a push; requesting a sync does not authorize auto-committing a dirty working tree.
4. Never create branches, rewrite shared history, force-push, or delete branches/working-tree content without explicit approval.
5. Report only checks and verifications actually executed—never put planned or assumed results into commit messages.

## Preflight Checks

Run before committing or syncing:

```bash
git status --porcelain=v1 -b
git branch --show-current
git rev-parse --show-toplevel
git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}'
```

If no upstream is configured, record that fact. Set an upstream only when the branch-to-remote mapping is unambiguous; otherwise ask the user first.

Check for an in-progress merge, rebase, cherry-pick, or revert state. Unless the user is explicitly continuing that operation, do not create a normal commit or start a new sync flow.

## Local Commit

### 1. Confirm Commit Scope

Inspect the actual diff:

```bash
git diff --stat
git diff
git diff --cached --stat
git diff --cached
git status --short
```

- Determine commit scope from the actual diff, not just the user's short title.
- Separate current-task changes, pre-existing user changes, and generated files.
- If distinct changes can be safely separated, commit only the target scope; if they cannot be safely disentangled, stop and explain.
- Never run `git add .` or `git add -A` unless you have confirmed every single change belongs in the same commit.

### 2. Verification and Secret Scan

- Run the minimal valid verification for the changed scope.
- Inspect configs, env files, URLs, tokens, passwords, private keys, certificates, database connection strings, and personal absolute paths.
- For suspected sensitive values, report only file location and secret type—never echo the raw value.
- If real credentials or ambiguous high-risk content are found, stop immediately without staging or committing.

### 3. Stage and Review

Stage with explicit paths:

```bash
git add -- <path>...
git diff --cached --check
git diff --cached --stat
git diff --cached
```

Confirm the staging area contains only intended changes with no accidental deletions, build artifacts, or sensitive data.

### 4. Write the Commit Message

Match the repository's existing language and conventions first. When no repository convention is specified, write a clear, specific subject line and add a body for non-trivial changes:

```text
Background:
Explain why the change is needed.

Changes:
- Summarize key behavior, boundary, or cleanup updates

Impact & Verification:
- State actual impact
- List verifications actually executed
```

Even small changes should include a brief body stating intent and effect. Never claim unexecuted tests, compatibility, or release outcomes.

Commit non-interactively:

```bash
git commit -m "<subject>" -m "<body>"
```

After committing, report the commit SHA, subject, included scope, and actual verification results.

## Remote Sync

### 1. Preserve Working State

Inspect the working tree, index, and untracked files before syncing. If dirty changes could be affected by integration, stop and ask the user whether to commit first, stash tracked files only, or cancel the sync. Never run `stash -u` automatically.

### 2. Fetch and Assess Divergence

```bash
git fetch --prune
git status -sb
git rev-list --left-right --count HEAD...'@{upstream}'
git log --oneline --left-right --graph HEAD...'@{upstream}'
```

Handle by state:

| Local / Remote State | Default Action |
| --- | --- |
| Identical | Create no commit and no empty merge; report already in sync |
| Local behind only | `git merge --ff-only '@{upstream}'` |
| Local ahead only | Review commits and diff to publish, then `git push` |
| Diverged | Follow project policy; if unspecified and user asked for general sync, use `merge` |

On divergence, display commits from both sides first. Rebase only when the user explicitly requests linear history or project rules mandate it; never unilaterally rebase, cherry-pick, or reset to fabricate alignment.

### 3. Review Publish Scope

Run before pushing:

```bash
git log --oneline '@{upstream}'..HEAD
git diff --stat '@{upstream}'...HEAD
```

Confirm the current branch, upstream, and commits to publish match user intent, then push the current branch. A rejected push means the remote moved—re-fetch and return to divergence assessment rather than immediately force-pushing.

## Conflicts and Destructive Operations

On any conflict, stop immediately and list conflicted files with `git status --porcelain=v1`. Preserve the conflict state: never auto-pick ours/theirs, delete files, or guess a resolution.

Never run the following automatically to complete a normal commit or sync:

- `git reset --hard`
- `git clean`
- `git checkout -- <path>` or `git restore <path>`
- `git stash -u`
- `git push --force`

Consider force-push only when the user explicitly asks to rewrite history on a specific branch. Before executing, confirm the exact remote and branch, fetch the remote's current SHA, explain collaboration impact, and prefer `--force-with-lease` pinned to the expected SHA.

## Completion Report

Report:

- Current branch and `HEAD` SHA
- Created commit(s) and scope, or the sync strategy applied
- Local vs. remote ahead/behind counts
- Verifications actually executed
- Whether a push occurred and whether any conflicts arose
- Remaining risks and collaboration follow-ups for the user

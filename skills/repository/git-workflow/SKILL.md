---
name: git-workflow
description: Safely commit local Git changes and synchronize remotes with scope, validation, and conflict controls.
---

# Git Workflow

Use this Skill for commit, sync, fetch, pull, push, merge, rebase, history, or branch-boundary requests.

## Inspect

Read `AGENTS.md` and project Git guidance. Confirm repository root, branch, upstream, operation state, worktree
scope, and applicable validation. Treat existing changes as user assets.

## Commit

- Include only requested paths and preserve unrelated work.
- Run the smallest valid checks and inspect for secrets, credentials, private keys, personal paths, and generated artifacts.
- Stage explicit paths, inspect the staged diff, and use a clear message that states intent and actual validation.
- A commit request authorizes a local commit only. Push requires explicit authorization.

```bash
git status --porcelain=v1 -b
git branch --show-current
git rev-parse --show-toplevel
git add -- <path>...
git diff --cached --check
git commit -m "<subject>" -m "<body>"
```

## Sync

Keep a clean or explicitly scoped worktree. Fetch and inspect divergence:

```bash
git fetch --prune
git status -sb
git rev-list --left-right --count HEAD...'@{upstream}'
```

- Equal: report synchronized.
- Behind only: use `git merge --ff-only '@{upstream}'`.
- Ahead only: review the publish range, then push when authorized.
- Diverged: follow project policy; use merge by default for generic sync and rebase only when explicitly required.

## Safety

- Obtain explicit approval before creating branches or rewriting shared history.
- Never use force-push, hard reset, clean, destructive restore, or untracked-file stash as a convenience.
- Stop on merge, rebase, cherry-pick, revert, or push conflicts. Preserve the state and report exact files.
- Report branch, HEAD, commit range, ahead/behind, checks, push status, conflicts, and residual risk.

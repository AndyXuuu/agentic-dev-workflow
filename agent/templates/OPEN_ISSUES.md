# Open Issues

> Purpose: single intake ledger for `SEV-B` and `SEV-M` issues (production, data, permissions, contracts, cross-owner, security, or unknown risk).
> Localized defects handled via Fast Path do not require an issue entry; carry them in the commit message and verification evidence.
> **Remove on close**: once fixed and verified, delete the entry from this file and write the closure evidence (ID, root cause, verification command and result, closure timestamp) into the closing commit message body.
> History lives in Git (`git log -S "<ID>"`). Do not maintain `open-issues.closed.md`.
> Prioritization: this list is the sole source of work priority, ordered by `SEV-B > SEV-M > SEV-m`, with ties broken by blockers/dependencies. `Priority` on a REQ is baseline metadata only and does not drive execution order.

## Template

```markdown
### ISSUE-<DOMAIN>-NNN — <One-line issue summary>

- Domain / Owner:
- Severity: SEV-B | SEV-M | SEV-m (`SEV-B`: stop work immediately; `SEV-M`: must close before delivery; `SEV-m`: record for follow-up)
- Symptoms & Evidence: (reproducible commands, file:line, response snippets, log lines)
- Impact Scope: (modules, contracts, data, permissions, release, rollback)
- Root Cause: (fill only after reproducing or confirming in code; do not start fixing until confirmed)
- Fix Scope & Closure Criteria: (target files; scope baseline; per-unit rubric/criteria; evidence [command + test name + exit code]; non-regression constraints; gates. Directional notes alone do not count)
- Status: open | fixing (remove on close; record closure evidence in the closing commit)
```

## Closing Issues

When closing an issue, delete its entry from this file and record `ISSUE-ID`, root cause, verification command with exit code, and closure timestamp in the closing commit body.
Trace history with `git log -S "<ID>"`; do not create a separate closed-issues file.

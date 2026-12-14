---
name: ax-release
description: Execute releases, deployments, activations, and rollbacks with verifiable release evidence. Use when asked to release, deploy, switch environments, activate a new version, roll back a release, or verify whether an environment is running a new build; covers authoritative process discovery, trigger detection, evidence standards, activation and rollback gates, and release reports. Not for local commits or remote sync (use git-workflow) or routine feature work.
---

# Release and Activation

## Boundaries

- This Skill begins once code is already committed. Commits and pushes belong to `git-workflow`; both are subject to pre-action mandatory reading.
- **Single source of truth for release process: project documentation**. Project `AGENTS.md`, release/ops runbooks, and CI configs are authoritative; this Skill provides the method to extract and execute them without inventing a process for the project.

## Step 1: Extract the Project's Release Channel

Before taking action, extract the following five facts from the project and record them in your plan (if anything is missing, ask—never guess):

| What to Extract | Where to Look |
| --- | --- |
| What triggers the pipeline/release | `workflow.rules` in CI config, trigger scripts, trigger commands in docs |
| Stages and what each stage outputs | CI stage/job definitions, header comments in release scripts |
| Who switches traffic/activates, and whether privileged steps exist | Deploy script usage, activation section of ops runbooks |
| Post-activation acceptance signals | Log lines, probe commands, version directories, or asset hashes in ops docs |
| Rollback procedure | Rollback script or rollback section of ops docs |

`agent/bin/release-preflight.sh <project-root>` scans and lists these locations read-only; use its output to cross-check project docs, not as a substitute for reading them.

## Authorization Gate (Hard Constraint)

Even with direct host access (root/keys available), **activation and rollback always require explicit user authorization**: activation alters a live service and falls under `AGENTS.md`'s critical-change rules. The sequence is: commit -> push -> trigger -> **request approval (change / blast radius / verification / rollback)** -> activate -> verify. Without explicit approval, stop at "staged" and do not cut traffic over.

## Step 2: Execution Sequence

1. Commit (per `git-workflow`) -> 2. Push -> 3. Trigger pipeline via the project-defined mechanism -> 4. Poll job states until terminal -> 5. Activate (if assigned to the Owner, stop here and hand the exact command to the user) -> 6. Confirm via acceptance signals -> 7. Run the project's existing environment-level verification (API scripts / browser checks).

- If any step fails: capture the raw evidence for that step (job trace, exit code, log lines) before deciding what to fix; never continue downstream steps after a failure.
- If the project specifies automatic activation, wait and poll; if activation requires the Owner, output the command and stop—never report "staged" as "live".

## Evidence Standards (Hard Constraint)

- **Unique discriminating signals**: determine which version an environment is running using version directories, asset hashes, build artifact IDs, or startup version log lines. Page titles, banners, or welcome copy may be identical across versions and **cannot** serve as proof.
- Back every claim with verbatim evidence and a timestamp: `curl` response snippet, `status`/`sha` from `GET /pipelines/:id`, or the exact log line.
- If evidence cannot be obtained, write `unverified`; never pad with "should already be live" or "usually takes a few minutes".
- Release reports always contain four sections: **Version & Commit**, **Pipeline Job Results**, **Activation & Acceptance Signals**, and **Unverified Items & Rollback Procedure**.

## Extra Checks When Replacing an Existing Implementation

- Verify feature coverage against the delivery checklist (delivery ledger / PRD / test checklist) before releasing; a list of pages does not count.
- Account for every release-side asset of the legacy implementation (static-serving scripts, process definitions, origin-replay gates, scripts referenced by release docs) by preserving or replacing it, then `grep` the entire repository to ensure zero broken references; document the replacement for every removed item in the commit body.
- Evidence paths (ledgers) must follow the new implementation; mechanically rewriting paths to game a gate is forbidden, and any feature gaps must be classified as `out-of-scope` / `deferred` by the Owner.

## When to Stop and Ask

- Project documentation is missing, contradictory, or disagrees with actual CI behavior.
- Activation requires privileged credentials you do not hold and the project documents no fallback path.
- The delivery checklist shows the new implementation covers fewer features than the legacy one without explicit Owner sign-off on scope reduction.

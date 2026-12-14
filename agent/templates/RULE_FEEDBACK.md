# Rule Feedback (RULE_FEEDBACK)

> Fill out this form when a project encounters a problematic rule; save it to `docs/rule-feedback/<date>-<slug>.md`
> and post a `[msg]` item on the task board for the Lead. The brain control plane triages it per `CONTROL_SYSTEM.md` §6.1.

## Metadata

- ID: `RF-<yyyyQn>-<seq>` (e.g., `RF-2026Q4-003`)
- Date:
- Source Project:
- Reporter: (Human / Lead / domain session)
- Signal Type: gate red / repeated explanation / recurring rework / per-project override / rule conflict / better practice

## Symptoms and Evidence

- What was being done:
- What the rule states: (verbatim quote + file path)
- What actually happened: (observed symptom)
- Evidence: commands and outputs, relevant diffs, or file paths (**required**; submissions without evidence are not accepted by brain)

## Expected Behavior

- Proposed rule wording or mechanism to add:
- One-sentence summary of the proposed rule:

## Ownership Check (Answer First)

- Does this apply only to this project? Yes / No
  - Yes -> add it to the project's `AGENTS.md`, **do not escalate to brain**, and close this feedback inside the project.
- Why does it hold across all projects? (**required**; if this cannot be justified, treat it as project-specific)

## Impact Scope

- Affected skills / rules / templates / scripts:
- Will this turn gates red in existing projects?
- Rollback plan:

## Verification Plan

- `doctor` + `validate-skills`:
- Re-run in at least one project (project name + command + result):
- If no re-run evidence exists yet: mark `experimental` and confirm on the next real usage

## Triage Outcome (Filled by Brain Control Plane)

- Triage Decision: project-local / brain-rule / brain-skill / brain-mechanism / won't-fix
- Landing Commit:
- Change Summary (recorded in commit message):
- Recurrence Check: on the next similar signal, verify whether this fix held

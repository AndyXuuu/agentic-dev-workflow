---
name: ax-project-bootstrap
description: Establish a verified, independent project baseline from a registered compatible scaffold.
---

# Project Bootstrap

Use a registered official scaffold as the complete starting point. This Skill creates the baseline; generated
project rules and lifecycle Skills own product work.

## Contract

- Confirm the target path, repository rules, project type, application boundary, required stack, deployment shape,
  license, and scaffold prerequisites before writing.
- Start with a new target path; treat an existing empty directory as generator-protected.
- Read only the registered scaffold catalog and the selected scaffold's documentation and `AGENTS.md`.
- Use the official generator and preserve source, locks, rules, design contracts, adapters, Owner maps, examples,
  and verification entrypoints.
- Run generator validation in a temporary location and expose the target only after validation succeeds.
- Generate into a new path and select only a registered framework.

## Handoff

After generation, read the copied rules and adapter, preserve the verified baseline evidence, and use
`ax-project-adapter`, `ax-prd`, `ax-arch`, or `ax-pipeline` for subsequent work. Report scaffold choice,
compatibility evidence, target, generator result, and adaptation scope.

## Running in DSH

- Registry: [scaffolds/catalog.tsv](../../../scaffolds/catalog.tsv); structural validation: `~/.dsh/bin/validate-scaffolds.sh`.
- **Admin frontend baseline**: the legacy in-house `admin-dashboard` scaffold (`create-admin-dashboard.sh`, daisyUI, `check:ui`/`report:ui`) was removed on 2026-10-29, and `catalog.tsv` currently has 0 entries. New admin-console frontends standardize on **`shadcn-admin`** as the framework baseline, pulled and maintained directly by each project; do not search for or invoke the removed in-house scaffold.
- Whenever a new scaffold is registered in `catalog.tsv`: run `sh ~/.dsh/bin/validate-scaffolds.sh` first to verify that registry entries, source directories, generators, and documentation are complete; for end-to-end validation, run `sh ~/.dsh/bin/validate-scaffolds.sh --smoke` (requires the target runtime and network access).
- Generators are specified by the `generator` column in `catalog.tsv` (located at `~/.dsh/bin/<generator>`): the target path must not exist (even an existing empty directory is rejected by the generator); the generator installs dependencies and runs verification in a temporary directory, exposing the target path only after all checks pass.
- When running an npm-based generator inside DSH's `workspace-write` sandbox, npm cannot write to `~/.npm` and fails with `EPERM ... _cacache/tmp` (npm's error message misleadingly suggests a root-owned cache, whereas the actual cause is usually sandbox interception). Point the cache into the workspace: `npm_config_cache="$PWD/.cache/npm" sh agent/bin/<generator> <target>`, or request elevated permissions for that step.
- Post-generation handoff: run `ax-project-adapter` first to calibrate project Owners and entrypoints, then enter `ax-pipeline`.
- Stack choices, commands, and business facts from a project or scaffold belong to that project—**never** copy them back into global rules or global Skills.

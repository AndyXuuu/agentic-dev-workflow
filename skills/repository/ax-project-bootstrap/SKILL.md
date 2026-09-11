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

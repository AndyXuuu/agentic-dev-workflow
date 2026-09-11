---
name: ax-project-adapter
description: Build or update a thin project adapter from verified technology, architecture, Owners, canonical documents, and validation entrypoints.
---

# Project Adapter

Create navigation and project differences only. Project rules own the stack, commands, contracts, business rules,
and release gates. Keep global workflows in their canonical Skills.

## Discover

- Read the target `AGENTS.md`, worktree, repository shape, stack, architecture, Owners, generated areas, protected
  paths, canonical documents, acceptance entrypoints, and validation commands.
- Use `rg --files` and actual imports/callers to verify boundaries. Record facts, conflicts, and evidence.
- Resolve every material assumption before writing the adapter, or remove dependent navigation.

## Scope

Create an adapter only when repeated navigation needs project-specific Owner maps, generated boundaries, contracts,
commands, or design sources. Keep it thin and link canonical documents instead of copying them.

SDD for DDD is opt-in per repository. Synchronize `ax-sdd` routing only when the project's own `AGENTS.md` explicitly
adopts SDD for DDD and its manifest and Domain Index are authoritative. Preserve another specification Owner otherwise.

## Generate or update

- Use the registered adapter templates and replace verified placeholders.
- Preserve existing project files and user changes; make additive, local edits.
- Record project-specific Owners, source contracts, generated projections, protected paths, commands, and validation
  environments. Delete inapplicable template sections.
- For multi-repository systems, keep one source Owner for cross-repository contracts and derived consumer projections.
- Add an adapter when repeated project navigation remains after the project `AGENTS.md` baseline.

## Verify

- Check links, Owners, commands, generated boundaries, and the standalone minimum loop.
- Distinguish focused, integration, CI/release, and external runtime checks and their containment.
- Confirm secrets, personal paths, placeholders, duplicate rules, and unsupported framework assumptions are absent.
- Report files, verified facts, unresolved conflicts, validation, and rollback scope.

---
name: ax-project-adapter
description: Inspect a target repository's real tech stack, architecture, Owners, authoritative docs, generated directories, and verification commands to classify it as frontend, backend, fullstack/monorepo, or multi-repo and create or update a lean, standalone project-specific Agent Skill adapter layer. Use for onboarding new projects, migrating project Skills, eliminating rule duplication between global and project layers, or syncing adapters after architecture changes; not for implementing business features.
---

# Project Adapter Builder

Generate a thin adapter layer that holds only "project navigation and project deltas". Never copy global engineering rules, domain workflows, or generic quality checklists into a project Skill.

## Structural Boundaries

- Global `AGENTS.md`: personal cross-project engineering, security, change-control, and delivery rules.
- Generic engineering Skills: reusable workflows for frontend, backend, testing, architecture, etc.
- Project `AGENTS.md`: tech stack, project commands, hard constraints, authoritative sources, and the minimum standalone operating gate when personal global rules are absent.
- **SDD schema, paths, artifact types, and gates are global standards**: adapters must never rewrite or fork them. Project `AGENTS.md` may only specify Owners, tech stack, commands, and generated/read-only boundaries—never a second SDD profile. Existing divergent SDD layouts are treated as migration sources with documented gaps, never permanent exceptions.
- Project adapter Skill: high-frequency entrypoints, Owner maps, read-only/generated boundaries, and project-specific verification navigation.

Project repositories must work standalone. When global rules exist, apply their fuller gates; when absent, project `AGENTS.md` must at minimum cover pre-edit requirement scoping, Owner/reuse inspection, behavioral verification, and delivery reporting. Keep only the minimum closed loop—never copy the full global standard or discipline checklists.

When conflicts occur, follow the active runtime's instruction precedence and report doc-vs-code conflicts. Never invent a parallel precedence hierarchy inside an adapter Skill.

## 1. Discover Project Facts

If the target repository has an applicable `AGENTS.md`, read it completely first; if missing, record it as a governance gap. Next, read [references/discovery-checklist.md](references/discovery-checklist.md) and use `rg --files`, `rg`, manifests, CI configs, and actual import/call graphs to confirm:

- Repository topology, languages, frameworks, package managers, and deployment shape
- API, business, persistence, UI, state, and side-effect boundaries
- Owners for design system, assets, i18n, permissions, analytics, and error handling
- Generated directories, vendor directories, sensitive areas, and no-manual-edit zones
- Test, lint, typecheck, build, preview, and contract-sync commands
- Authoritative docs, reference implementations, and existing project Skills
- Whether frontend and backend share a repo, where canonical contracts live, and how consumers sync

Record verified current facts only. If docs conflict with source code, list the conflict first and do not generate rules depending on the disputed claim; when a canonical owner, test suite, CI, or deployment doc is absent, record it as a gap rather than fabricating one from templates.

### Protecting Existing `AGENTS.md`

- Treat every existing root or subdirectory `AGENTS.md` as a project asset: allow minimal in-place incremental edits only, never full-file replacement from templates or generated output.
- Before editing, inspect the working tree and current file to identify existing sections, language, formatting, rules, links, and uncommitted user changes; preserve all of them.
- Compare the standalone minimum fallback item by item against existing rules and add only missing capabilities. Do not duplicate equivalent rules; if a conflict exists, report it and do not overwrite that item.
- Merge new items into the closest semantically matching existing section; add a short new section only when no suitable place exists, without reordering or rewriting unrelated content.
- Audit the diff afterward to confirm no large deletions, unrelated rewrites, rule downgrades, or lost project constraints.

## 2. Classify and Decide Whether an Adapter Is Needed

Read [references/domain-routing.md](references/domain-routing.md) and classify the repo as `frontend`, `backend`, `fullstack/monorepo`, or `multi-repo`. Classification determines which domain Owners to map without altering global engineering gates.

Create a project Skill only when the following must be navigated repeatedly:

- Multiple non-obvious Owners or generated boundaries
- Tasks that require reading specific design, API, routing, or domain docs by dimension
- Generic Skills that need mapping to project-specific directories, components, commands, or delivery flows

If the project `AGENTS.md` is already short and complete, recommend skipping an adapter Skill. Never manufacture a second copy of rules just to fill out a template.

## 3. Generate the Thin Adapter Layer

Use these assets as structural starting points:

- [assets/project-adapter/AGENTS.standalone.md.template](assets/project-adapter/AGENTS.standalone.md.template) (merge missing rules when the project lacks a standalone minimum gate)
- [assets/project-adapter/SKILL.md.template](assets/project-adapter/SKILL.md.template)
- [assets/project-adapter/references/project-map.md.template](assets/project-adapter/references/project-map.md.template)
- [assets/project-adapter/references/frontend-map.md.template](assets/project-adapter/references/frontend-map.md.template) (when frontend is present)
- [assets/project-adapter/references/backend-map.md.template](assets/project-adapter/references/backend-map.md.template) (when backend is present)
- [assets/project-adapter/references/contract-map.md.template](assets/project-adapter/references/contract-map.md.template) (when cross-end or cross-repo contracts exist)

Default output path is `.agents/skills/<adapter-name>/` inside the target repository; DSH and other agent runtimes discover this directory automatically with no install step. When generating:

1. Name the Skill using lowercase letters, digits, and hyphens only.
2. State both capabilities and trigger scenarios in the frontmatter `description`.
3. Replace every placeholder with verified project facts and delete inapplicable sections.
4. Keep `SKILL.md` limited to reading order, task routing, project-specific hard constraints, and verification entrypoints.
5. Place shared Owners, commands, and read-only boundaries in `references/project-map.md`; merge only the applicable domain templates and delete inapplicable parts.
6. Link to project canonical documents rather than copying their text.
7. If an adapter Skill already exists, streamline or update it in place—never create a duplicate Skill for the same topic.
8. For multi-repo setups, default to generating a thin adapter inside each repo pointing to the same canonical contract Owner; add a platform-level adapter only when a stable project root directory and recurring cross-repo orchestration exist.
9. Verify that the project still achieves the minimum closed loop without personal global directories or `ax-*` Skills; if anything is missing, incrementally merge only the missing items from `AGENTS.standalone.md.template` into project `AGENTS.md`. Never overwrite the file with the whole template, never duplicate equivalent rules, and never put fallback rules inside the adapter Skill.
10. Project `AGENTS.md` Context Budgets must categorize loading into three tiers—**Mandatory** (ordered at session start), **Conditional** (loaded only when matched), and **Prohibited** (history/archive/blind-read/bulk Skills)—aligned with global session-start loading and using the global phase/navigation/action Skill budget categories. The adapter Skill holds reading order and routing only, never rule prose. Three-tier alignment is an A1 human/reviewer check (`validate-skills` checks structure only, not cross-repo counts).

## 4. Determine Target and Sync Scope

Never persist absolute project paths, onboarded project lists, or sync state in this repository. Determine targets dynamically per task:

1. When the current working directory is inside a specific Git repository, default to handling only that repository.
2. When the user provides explicit repository paths or a project list, process only those targets.
3. When asked to inspect, audit, or sync multiple adapters without an unambiguous scope, ask for the repository path list or a clearly bounded parent directory; never scan the entire home directory or guess paths on other machines.
4. Given a parent directory, discover only Git roots and repo-owned `.agents/skills/`, excluding `.venv`, `node_modules`, vendor directories, caches, and third-party dependencies.
5. When top-level rule changes require syncing, filter the confirmed target set by domain and compare `AGENTS.md`, adapter Skills, Owner maps, and verification entrypoints one by one; report only actual verified results without persisting global state.

## 5. Check for Duplication and Conflicts

Compare global rules, generic Skills, project `AGENTS.md`, and generated outputs item by item:

- Remove duplicated generic requirement gates, design gates, testing principles, and delivery formats.
- Remove duplicated framework fundamentals, generic accessibility checklists, and project-agnostic coding advice.
- Retain project-unique Owners, commands, generation rules, design entrypoints, deployment constraints, and doc-sync requirements.
- Maintain exactly one canonical owner per fact; the adapter layer only links and routes.
- Never assume any global Skill is installed in the target project; project `AGENTS.md` must stand on its own as the minimum rule set, and the adapter Skill references it.

## 6. Verification

- If the project has both `sdd/` and source code, optionally register `ax-seg index --repo . --changed` and add `.seg/` to `.gitignore`; when an agent needs engineering chains (Requirement -> Criteria -> Test -> Module -> File), route to `skill: ax-seg` rather than grepping.
- Run the Skill structural validator when available.
- Use `rg` to confirm zero `TODO` markers, unresolved placeholders, example project names, or broken paths.
- Confirm every link, Owner, and command exists or states its precondition explicitly.
- Compare before and after streamlining to verify no project hard constraint was lost.
- When editing an existing `AGENTS.md`, check the diff to confirm only intended increments with no full-file replacement, unrelated deletions, formatting rewrites, or lost user edits.
- Verify that all four minimum entrypoints (requirements, Owners, tests, delivery) work without reading personal global directories or invoking `ax-*` Skills.
- Execute reviews against phase checklists in global `REVIEW_CHECKLISTS.md`; projects add domain-specific checks only and do not duplicate generic criteria.
- If `sdd/` exists, encode "run independent verification after completing spec/requirement changes" into the project workflow; run `validate-sdd --all sdd` on demand for migrations, audits, or structural drift checks rather than inside every routine `verify`.
- Run a read-only forward dry run on a real project task to confirm the agent loads the right Owners and does not apply the wrong tech stack.
- Ensure the delivery report lists the user-confirmed target scope and the actual verification result for each target, without implying unchecked projects are in sync.

On delivery, report structural findings, created/modified files, verification results, unresolved conflicts, and rollback notes.

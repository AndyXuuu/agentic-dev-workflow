# Project Adapter Discovery

## Repository and runtime

- Record repository shape, language, framework, runtime, package manager, workspace, and deployment boundary.
- Identify frontend, backend, fullstack/monorepo, or multi-repo shape from verified dependencies.
- Locate local business acceptance, integration, build, preview, deployment, and CI/release commands with Owners and triggers.
- Record Docker policy and external runtime prerequisites.

## Canonical sources

| Topic | Locate |
| --- | --- |
| Engineering rules | Root and nested `AGENTS.md`, contribution guides |
| Product behavior | PRD, route/page docs, business Test Flow |
| Architecture | Architecture docs, module maps, dependency rules |
| API contract | OpenAPI, GraphQL, protobuf, generated clients |
| UI standard | Design pages, Storybook, tokens, themes, component libraries |
| Delivery | CI, deployment, release, rollback docs |

Confirm one canonical Owner for each topic. Separate source contracts, generated projections, consumer copies,
and generated code. Use imports, callers, and configuration as evidence rather than directory names.

## Boundaries and protected paths

Locate routing, pages, controllers, handlers, business services, persistence, state, design, assets, i18n,
permissions, acceptance, generated files, vendor/build/cache output, secrets, production configuration, shared
components, public contracts, and verified exceptions.

## Adapter quality

- Keep each rule project-specific or required for navigation.
- Keep `SKILL.md` short and load detailed maps on demand.
- Preserve existing `AGENTS.md` sections and user changes; merge only verified gaps.
- Remove placeholders and inapplicable sections.
- Record missing Owners, acceptance, CI, or deployment data as gaps; never invent replacements.
- Keep all required links inside the target repository and update the adapter when architecture or commands change.

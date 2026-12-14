# Project Adapter Discovery Checklist

## Repository and Runtime Topology

- Whether the repository is a monolith, split frontend/backend, monorepo, mobile app, or multi-service collection.
- Classify the adapter mode as `frontend`, `backend`, `fullstack/monorepo`, or `multi-repo`.
- Whether contracts or runtime depend on a parent directory, sibling repositories, submodules, or external services.
- Languages, frameworks, runtimes, package managers, and workspace boundaries.
- Real commands, Owners, and trigger conditions for local focused tests, suite/integration tests, build, preview, deployment, and CI/release gates.
- Whether the application allows Docker builds or requires native commands only.

## Authoritative Sources

| Topic | What to Locate |
| --- | --- |
| Engineering rules | Root and subdirectory `AGENTS.md`, contributing guides |
| Product behavior | PRDs, page/route docs, acceptance tests |
| Architecture | Architecture docs, module specs, dependency constraints |
| API contracts | OpenAPI, GraphQL schemas, protobufs, generated clients |
| UI standards | Design pages, Storybook, tokens, themes, component libraries |
| Delivery | CI configs, deploy scripts, release and rollback docs |

When multiple sources exist for the same topic, confirm the canonical owner; never write conflicting claims into a new adapter layer.

For cross-end contracts, label the source definition, generated projections, consumer copies, and generated code separately—never mislabel a consumer copy as the source of truth.

## Owners and Boundaries

- Routes, pages, controllers, or handlers
- Business / domain / service logic
- Persistence / repository / migrations
- API clients, adapters, and middleware
- UI primitives, feature components, and layouts
- Server / global / local / URL state
- Validation, permissions, billing, analytics, and error handling
- Assets, fonts, i18n, logging, and configuration
- Tests, fixtures, mocks, and test setup

Base findings on actual imports, call sites, and configs—never guess from conventional folder names.

## Protected Areas

- Auto-generated files and their corresponding generator commands
- Vendor, build output, cache, and externally synced directories
- Secrets, certificates, production configs, and personal data
- Blast radius of shared components, public contracts, and cross-project resources
- Verified exceptions that bypass a unified Owner and their current custodians

## Adapter Quality Bar

- Every rule is a project-specific fact or essential navigation pointer.
- Zero copied global gates, generic testing theory, or framework tutorials.
- Existing `AGENTS.md` files receive gap-only incremental merges; preserve original sections, language, formatting, project rules, and uncommitted edits—never replace whole files from templates.
- Project `AGENTS.md` still provides the minimum closed loop (requirement scope, Owner/reuse check, behavioral verification, delivery report) without personal global rules or `ax-*` Skills.
- `SKILL.md` stays concise, with detailed maps loaded on demand.
- Remove all unfilled placeholders and inapplicable sections.
- Record missing canonical owners, tests, CI, or deployment docs as gaps instead of inventing substitute rules.
- Keep synchronized whenever project architecture, commands, or canonical owners change.
- Isolation checks do not read personal global engineering directories; every required link inside a project adapter Skill resolves within the repository.

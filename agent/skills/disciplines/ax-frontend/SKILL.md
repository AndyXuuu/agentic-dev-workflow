---
name: ax-frontend
description: Project-agnostic frontend implementation and review workflow for non-trivial web pages, components, interactions, responsive layouts, design systems, tokens, design-system governance and adoption audits, frontend state, or UI bug fixes, as well as adapting Figma, screenshots, TypeUI, DESIGN.md, and brand references into a project's design language. Covers frontend responsibility boundaries, complete UI states, accessibility, and verification. Do not use for clear, localized, low-risk changes eligible for the AGENTS.md Fast Path.
---

# Frontend Engineering

Treat this skill as "how to execute frontend engineering," and treat the target project's rules, design system, and source code as "what to build." Never let a generic workflow override the project's authoritative sources.

## 0. Determine the Execution Path First

Before reading project adoption docs or quality checklists, read the applicable `AGENTS.md`, and inspect the working tree, target files, nearby existing Owners, and minimal verification entry points.

If the change fully qualifies for the Fast Path, stop loading the rest of this skill, `references/project-adoption.md`, and quality checklists: complete the localized edit and minimal verification directly within the existing Owner. If the scope is unclear, or if the change touches cross-component Owners, shared state, APIs, permissions, security, analytics semantics, user flows, dependencies, generated artifacts, or deployment, continue with the standard workflow.

## Boundaries with Other Engineering Skills

- For non-trivial changes, `ax-pipeline` orchestrates end-to-end stages, `ax-prd`/`ax-arch` own requirements and architecture, and `ax-frontend` governs frontend-specific decisions and quality.
- When requirements and design are already clear, pair this skill with `ax-dev`; this skill supplements UI states, design-system compliance, responsiveness, and accessibility requirements.
- Do not use this skill for pure backend, infrastructure, or non-UI documentation tasks.

## 1. Onboard to the Target Project

If the target repository has an applicable `AGENTS.md`, read it in full first; if absent, log it as a governance gap. Then read contributing guides, architecture docs, relevant directory READMEs, and [references/project-adoption.md](references/project-adoption.md) to locate:

- Page and route owners
- Feature/business component and atomic component owners
- Design system, token, theme, asset, and typography/font owners
- Server state, global state, local state, and browser side-effect owners
- API client, adapter, validation, authorization, and business-rule owners
- i18n, analytics, error handling, testing, and page documentation owners
- Project test, lint, type-check, build, and preview commands

If documentation and source code conflict, flag the conflict and confirm the authoritative source first. Do not implement behavior depending on an unresolved conflict.

## 2. Capture Requirements in the Spec

When a change does not qualify for the Fast Path, capture requirements inside the `ax-sdd` spec under `goal` / `terms` / `rules` / `io` / `in_scope` / `out_of_scope` / `acceptance` / `assumptions`, and add frontend-specific details: user flows and complete UI states (empty, loading, error, edge cases), affected pages and components, and design-system and accessibility constraints. Do not create a separate requirements document.

If any ambiguity could alter behavior, data models, APIs, permissions, billing, security, analytics semantics, or user flows, clarify before proceeding.

## 3. Pass the Design Gate

When a change does not qualify for the Fast Path, use `rg`, `rg --files`, and project-native commands to search and report:

- Existing owners and analogous implementations
- Reusable components, hooks, stores, contexts, services, helpers, tokens, and test utilities
- Boundaries between UI, state, business rules, APIs, persistence, and side effects
- Nearby regression risks, test locations, and verification commands

Never duplicate existing formatters, validators, mappers, API wrappers, permission checks, pricing rules, or business state logic inside pages or components. When no reusable implementation exists, justify why a new owner is needed.

### 3.6 Comments and FLOW Anchors (Business in FLOW, Code Documents Only Technical Hazards)

- **Business rules live solely in `SPEC + FLOW`—never duplicate in component comments**: Do not restate page flows or business rules in component comments (zero dual-source drift); place a single-line `// Flow: FLOW-<DOMAIN>-NNN` anchor on key orchestration entrypoints/containers when helpful.
- **Implicit technical contracts and side effects (mandatory, exported or not)**: Whenever a non-obvious technical constraint cannot be read from props/types alone, document it in one concrete sentence beside the component, hook, or function—race-condition cancellation and duplicate-submission guards, cross-page state side effects, permission/billing/data-write preconditions, browser/security hazards, and invariants of shared foundational components reused across multiple FLOWs.
- **Self-explanatory code gets no comments**: Pure presentational components, simple formatters, field mappers, and private pure helpers take no comments; forbid name-restating or FLOW-duplicating boilerplate; never hand-edit comments on generated code or third-party components.
- **Review criteria**: Retire overall `documented X/Y` percentage checks and `doc baseline` ledgers; review checks only whether high-risk technical side effects, race conditions, or security boundaries are missing (`SEV-M`).

## 4. Design the Minimal Frontend Change

- Keep routes/pages focused on orchestration, feature components on UI composition, and atomic components pure and reusable.
- Keep business rules and data transformations in existing domain/service/lib/hook owners; pass narrow props or concrete view models to views.
- Isolate third-party SDKs; UI must not depend directly on vendor response shapes, transport types, or global singletons.
- Choose a single owner for every piece of state: never duplicate remote state, cross-page UI state, local state, and URL state.
- For write operations, define duplicate-submission protection, concurrency, cancellation, partial failure, retry, idempotency, and recovery behavior.
- Implement only the agreed minimal solution; compatibility layers, migration shims, and new dependencies require explicit user approval.

### Frontend Size Guidance

- Inherits global "Code Size and AI Maintainability" principles; line counts trigger a review and are not violations by themselves.
- Size trigger thresholds (300 lines for components/hooks/stores/feature modules; 500 lines for page compositions, single-file components, and HTML templates) and splitting rules live in `ax-structure-review` under "Size Trigger Thresholds" and "Splitting Rules"; exceeding a threshold triggers a review, not an automatic split. Project rules may tighten thresholds by framework.
- When exceeding a threshold, inspect whether UI orchestration, business state, data transformation, APIs, permissions, and browser side effects are mixed, and how many owners a localized edit must trace; split only along independent responsibility, state, reuse, or test boundaries.
- Classify generated pages, third-party code, SVGs/schemas/static data, and primarily declarative templates before judging size. For legacy god files, enforce a monotonically decreasing baseline and extract boundary by boundary—never perform an untested big-bang rewrite.

## 5. Govern and Apply the Project Design System

Read [references/frontend-quality-checklist.md](references/frontend-quality-checklist.md) whenever executing UI changes. Core rules:

- Treat token source files, component implementations, authoritative catalogs/docs, and production consumption as one unified design contract; authoritative claims never substitute for consistency evidence.
- Prefer existing project components, semantic tokens, themes, fonts, and asset pipelines.
- Do not scatter one-off visual literals across components; strictly obey any project ban on raw/arbitrary values.
- New tokens or component variants must carry cross-scenario semantics and stay synchronized with the design system's authoritative showcase or docs.
- Never treat legacy violations as precedent for new code; fix only the directly touched scope and report nearby legacy debt.
- Cover remote-data UI states as applicable: Loading/Skeleton, Data, Error, and Empty; cover interaction states: default, hover, focus-visible, active, disabled, loading, and error.
- Evaluate non-semantic interaction gates against the final rendered DOM; never flag a React component as non-compliant merely because it accepts an `onClick` prop. Handle component call sites, native elements, and statically unresolvable polymorphic components separately per the checklist definitions.
- Start from the narrowest supported viewport and verify content expansion, touch targets, keyboard navigation, focus management, contrast, Reduced Motion, and overlay behavior.

When the task touches design systems, tokens, shared UI components, or global styles—or when a user reports that "design standards and rendered pages do not match"—read [references/design-system-governance.md](references/design-system-governance.md) to verify the design contract itself before auditing production page adoption. Use its read-only audit mode for review/diagnostic tasks, avoiding commands that write reports, caches, or build artifacts. Report issues separately across design contract, production adoption, and automated gates; never substitute one category's findings for another.

If the input is Figma, screenshots, TypeUI, DESIGN.md, or an external brand guideline, read [references/design-reference-adapter.md](references/design-reference-adapter.md) first. External industry guidelines calibrate platform-applicable principles only; they never override the project design system, business flows, asset licensing, or hard accessibility constraints.

## 6. Verify Behavior

Execute bug fixes in order: reproduce (or explain why automated reproduction is impossible), add a regression test that fails before the fix, implement the minimal fix, and confirm the regression test passes.

Features must cover at minimum:

- Happy path
- Invalid input
- Edge cases
- Permission / state boundaries (when relevant)
- Nearby regression risks

Locally, run minimal tests proving the changed behavior and nearby risks, plus scoped lint/static analysis or type checks, and verify the target page across relevant viewports, themes, keyboard navigation, data states, and browser console output. Escalate to module- or project-level tests when changes cross component owners, shared contracts, or high-risk logic; if full test suites, coverage, E2E, audits, and production builds are owned by CI/release gates, run them at that gate rather than repeating them mechanically on every local edit. For the Fast Path, run only the minimal check directly tied to the localized change.

Report only genuinely executed results. When blocked by the environment, preserve failure evidence and list unverified scope; never report unexecuted checks as passed.

## 7. Delivery

Close with the `ax-sdd` handoff block and include frontend-specific details:

- Design and reuse decisions, plus modified files
- Tests actually executed and manual checks performed (viewports, themes, keyboard, data states, console)
- Unverified items in `gaps`, with rollback instructions placed after the handoff block

## Relationship to Contracts

The Fast Path referenced in this skill is an **independent track** (localized defects and fixes, no spec written) outside SDD. Once a change affects business rules, input/output contracts, or external behavior, it cannot use the Fast Path: write and get acceptance on the business spec via `ax-sdd` first, then use this skill to supply domain decisions (Owner, state, contracts, data, concurrency, security, and verification evidence) without inventing a separate tiering system or requirements document.

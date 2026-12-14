# Design System Governance and Adoption Audit

Applies to building and auditing design systems, tokens, themes, shared UI components, and global styles, as well as diagnosing discrepancies between design standards and rendered production pages. The goal is traceable, enforceable engineering hygiene rather than prescribing a single showcase page or tool as the default answer.

## Contents

- [0. Pin the Audit Snapshot](#0-pin-the-audit-snapshot)
- [1. Confirm Applicability and Maturity](#1-confirm-applicability-and-maturity)
- [2. Establish the Design Contract](#2-establish-the-design-contract)
- [3. Govern the Design System Itself](#3-govern-the-design-system-itself)
- [4. Audit Production Adoption](#4-audit-production-adoption)
- [5. Build Automated Checks](#5-build-automated-checks)
- [6. Audit Output](#6-audit-output)

## 0. Pin the Audit Snapshot

Reviews and diagnostics are read-only by default:

1. Record the repository path, current branch, `HEAD`, working-tree status, and audit timestamp at the start; distinguish the committed baseline from a snapshot with uncommitted edits.
2. Inspect scripts before running them. Any test, lint, build, or preview command that writes reports, caches, snapshots, coverage, generated source, or build outputs is NOT read-only; without write authorization, inspect only its configuration and existing artifacts.
3. Prefer `rg`, `rg --files`, source inspection, read-only Git commands, and project-native commands that do not write to disk. Never modify configs, refresh baselines, or clean the working tree just to finish an audit.
4. Existing reports prove the current snapshot only when they carry freshness evidence (generation time, input scope, rule version, or source revision); otherwise treat them as historical evidence only.
5. Re-record `HEAD` and working-tree status at the end. If the repository changed during the audit, flag affected evidence and re-verify; if re-verification is impossible, scope conclusions strictly to the original snapshot.

## 1. Confirm Applicability and Maturity

Confirm target platforms, product conventions, design-system coverage, and real consumers before choosing governance intensity. Industry guidelines calibrate principles and behavior rather than becoming the project's visual Owner; prioritize legal and accessibility requirements, target-platform conventions, and confirmed project business/design contracts. Never copy brand colors, fixed dimensions, widget chrome, or platform-specific interactions from Material, Ant Design, Apple HIG, etc.

Select the minimal sufficient governance for the current reality:

| Archetype | Minimal Governance | Add On Demand |
| --- | --- | --- |
| Single app or small local component set | Single token/style Owner, genuine component reuse, behavioral and accessibility checks on critical flows | Lightweight component showcase, targeted contract tests |
| Stable shared component library | Public entry points and Owner inventory, live component examples, relevant state contracts, consumer regressions | Visual regression, changelogs, deprecation notices |
| Cross-team, multi-package, or independently published system | Versioning and compatibility policy, migration guides, deprecation windows, consumer impact tracking | Automated release gates, cross-repo contract verification |

Never introduce Storybook, three-tier tokens, exhaustive screenshot matrices, independent package publishing, or heavy versioning just to "look like a design system." Adopt them only when consumer scale, contract stability, or regression risk justifies the cost—and simplify when scope shrinks.

Confirm the current adoption mode and accountability boundary:

- **Direct reuse**: consume existing tokens, components, and behavioral contracts without overriding internal rules at call sites.
- **Extend the existing system**: add reusable capabilities through formal tokens, variants, slots, or composition APIs, and verify existing consumers.
- **Replace a subsystem**: declare the replaced Owner, migration scope, compatibility window, and rollback path to avoid indefinite coexistence of old and new rules.
- **Fully custom**: use only when platform, brand, or product needs cannot be met by the existing system; after customizing, re-verify all actually exposed states, contrast, focus, keyboard handling, target sizes, and responsive behavior—never inherit "already compliant" assumptions from an underlying component library.

## 2. Establish the Design Contract

Locate and record four Owner layers first:

| Contract Layer | Contents | Standard of Correctness |
| --- | --- | --- |
| Foundation | Colors, typography, spacing, radii, shadows, elevation/z-index, motion, breakpoints, assets | Single source of truth, clear semantics, complete theme coverage, resolvable references |
| Component | Atomic components, shared business components, variants, interaction and accessibility contracts | Real component implementation owns styling and behavior; callers do not duplicate internal rules |
| Catalog | Design page, Storybook, docs, or design library | Renders real components directly and documents supported contracts; no parallel mock implementations |
| Consumer | Pages, feature components, and product flows | Consumes approved tokens, components, variants, and asset entry points |

Confirm the canonical source, change Owner, synchronization mechanism, and verification command for each layer. Keep exactly one definition source for every fact; other layers stay aligned via references, imports, generation, or tests.

## 3. Govern the Design System Itself

### Tokens

- Follow `primitive -> semantic -> component` layering; projects may collapse layers, but every public token must express a stable semantic purpose.
- Check for undefined references, circular references, duplicate meanings, homonymous tokens with conflicting semantics, unused tokens, and missing values across supported themes.
- Classify every suspected undefined reference by origin first: project source, framework/library default, runtime injection, generated file, environment config, or inline declaration fallback. Report a confirmed missing token only when it must exist on the target execution path, has no resolvable source, and has no valid fallback; mark all others as pending runtime verification.
- Trace alias chains and theme overrides to their resolved values; when static analysis cannot prove computed values, verify via project tests or browser computed styles rather than equating "not found via grep" with "missing."
- Keep page- or feature-specific values inside their explicit feature Owner; promote to global tokens only when semantics span multiple scenarios.
- Catalogs should display actual token names, computed values, intended usage, and constraints—ideally generated from token sources or enforced by consistency tests.

### Components

- Shared components centrally own DOM semantics, baseline styling, variants, sizes, states, focus, keyboard navigation, and ARIA contracts.
- When a catalog exists, import real components directly and cover only the variants, sizes, interaction states, and content boundaries actually exposed by the component contract and relevant to risk; never fabricate exhaustive state matrices for unsupported states.
- Data components cover Loading/Skeleton, Data, Empty, and Error according to actual contract and risk; overlay components cover open, close, scroll locking, focus trapping, and focus restoration.
- Cover all project-supported themes, the narrowest supported viewport, key breakpoints, Reduced Motion, and high-contrast modes.
- Catalogs do not need to mechanically list internal helpers or single-purpose shells. Stable shared contracts should have traceable live examples, contract tests, or explicit exemptions; single-app local components need verification proportionate to their risk.
- Do not infer public components from file counts in a directory. For stable shared libraries, build the inventory from public exports, stable import entry points, project docs, and real consumers, then record each Owner and minimal verification entry point. Exemptions may cover internal helpers, single-scenario implementations, generated/declarative files, or other documented reasons.

### Platform Conventions, Layout, and Feedback

- Prefer established navigation, selection, editing, confirmation, and back conventions of the target platform and product; novel interactions require evidence of discoverability, accessibility, and user value.
- Express relationships through alignment, proximity, hierarchy, and whitespace; keep controls near the content they affect, make primary tasks immediately visible, and reveal low-frequency secondary tools on demand. Never copy fixed grids or spacing scales verbatim from external guidelines.
- Match feedback intensity to risk, wait time, and recovery cost: bind field errors inline, avoid redundant toasts when results are already visible on screen, show progress with cancellation for long-running cancelable operations, and reserve dialogs for high-impact, actionable, genuinely blocking feedback.
- After customizing themes, component styles, or interactions, re-verify actual exposed contrast, focus, target sizes, state distinguishability, and behavior; base-library compliance does not automatically carry over to customizations.

### Global Styles

- The global layer owns only resets, base elements, theme wiring, and genuinely cross-scenario component rules.
- Audit large stylesheets by selectors, token dependencies, and consumers; when multiple business domains, override chains, or frequent `!important` declarations appear, establish clear ownership and cascade contracts.
- Never treat file splitting or line count as a completion criterion; evaluate structure by single Ownership, dependency direction, locality of change, and verifiability.

## 4. Audit Production Adoption

Inspect all shared Foundation, Component, and Catalog Owners first, then select production consumers. For small projects, audit all major pages; for large projects without an explicit full-audit request, select at least three distinct scenarios satisfying: (1) the highest business/security risk flow, (2) a high-interaction or overlay-heavy scenario, and (3) a scenario with remote data states and significant responsive shifts. Cover at least one consumer per affected major domain, and list anything uncovered under unverified scope.

Build a traceability matrix:

| Page / Scenario | Shared Components Used | Semantic Tokens / Assets Used | Local Implementations & Rationale | State / Theme / Viewport Evidence |
| --- | --- | --- | --- | --- |

Verify item by item:

1. Trace from page -> feature component -> shared component and token Owner.
2. Confirm identical visual or interaction semantics reuse the same component/variant without duplicating internal rules at call sites.
3. Confirm tokens are consumed for their declared semantic purpose; "uses a named token" alone does not prove semantic correctness.
4. Native elements and local styles are permitted when they preserve semantic HTML and document why a shared abstraction does not fit.
5. Check page states, themes, responsiveness, content expansion, keyboard navigation, and focus—never equate a static default render with full adoption.
6. Log design-contract gaps and adoption gaps separately; production pages must not be forced to work around missing design-system capabilities by duplicating rules.
7. Record sampling rationale, covered domains, and stopping criteria; whenever cross-domain duplication or a shared-contract defect appears, expand to all direct consumers until the blast radius is clear.

## 5. Build Automated Checks

Choose the minimal sufficient combination for the project's tooling:

- Token integrity: detect undefined/circular references, missing theme values, duplicate definitions, and public token inventory drift.
- Catalog consistency: for stable shared contracts, reconcile public components against catalog/exemption lists and verify showcases render real Owners.
- Component contract tests: verify variants, states, DOM semantics, keyboard navigation, focus, and ARIA.
- Static adoption checks: flag banned raw/arbitrary values, bypassed asset entry points, parallel reimplementations of governed components, and misused restricted tokens.
- Visual regression: build screenshot baselines for relevant shared component states and representative pages only when visual contracts are stable and regression risk justifies maintenance cost; control fonts, test data, animations, clock, and viewports to minimize noise.
- Browser verification: inspect computed styles, interactions, console output, and the accessibility tree across supported themes and key viewports.

Apply versioning, migration, and deprecation gates only to cross-team, multi-package, independently published, or compatibility-committed shared systems; single-app internal refactors should not be forced to mimic public library releases.

Generic linters/scanners must never silently exclude design-system Owners. When generated files, catalog fixtures, or primitive token definitions must be excluded, configure a dedicated check for that scope and document both the rationale and the replacement verification entry point in config.

## 6. Audit Output

Lead with the conclusion, then report separately:

1. Design contract: whether tokens, components, and catalog are complete and consistent.
2. Production adoption: whether representative pages reuse components/tokens semantically and justify local implementations.
3. Automation: which conclusions are continuously protected by tests, static checks, visual regressions, or browser verification.
4. Audit snapshot: branch, `HEAD`, working-tree state, whether changes occurred during the audit, and freshness of any pre-existing reports.
5. Sampling scope: selection rationale, covered domains, stopping criteria, and uncovered consumers.
6. Unverified scope: missing environments, data states, themes, viewports, or manual visual checks.
7. Minimal remediation: fix authoritative Owners and verification pipelines before touching consumers; never copy rules to maintain superficial consistency.

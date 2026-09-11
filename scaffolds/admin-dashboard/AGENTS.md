# Admin Dashboard Scaffold Agent Guide

This directory is a standalone admin-dashboard scaffold. Read this file and `README.md` before editing.

These rules provide a minimal project loop when global rules or `ax-*` Skills are unavailable. Project stack,
paths, commands, and boundaries are authoritative here; apply stricter external workflow rules when present.

## Working loop

Before editing:

1. Inspect the worktree, preserve existing user changes, and continue on the current branch.
2. State the goal, observable result, and explicit exclusions in one sentence.
3. Locate the current Owner, similar implementation, reusable components, and narrowest verification entrypoint.
4. Use Fast Path for explicit local changes with stable public contracts and security boundaries. For other work,
   record acceptance criteria, impact, risks, and the implementation approach before coding.

Maintain one concept registry for behavior-relevant actors, entities, resources, commands, events, states, and
external concepts. Give each concept a stable ID, canonical name, definition, identity/lifecycle/Owner boundary,
key relationships, aliases, and evidence status. Reuse an existing concept or record a distinct boundary before
introducing a new name.

Treat assumptions as temporary hypotheses. Verify any assumption that affects behavior, scope, contracts,
permissions, data, tests, security, or delivery; convert it into an explicit requirement or constraint; or remove
all dependent plans, tests, documents, and code. Keep harmless unknowns as explicit evidence gaps or questions.

Preserve the established security baseline. Bind each additional control to a confirmed asset, threat or failure,
attacker capability, trust boundary, and observable guarantee. Describe UI hints, actor labels, metadata digests,
and source identifiers only for the guarantees they actually provide. Treat new principals, approval states,
signatures, key lifecycles, migrations, and cross-Owner enforcement as material design changes.

Confirm requirements and design before coding changes to routes or user flows, dependencies, shared contracts,
real APIs or data models, authentication or authorization, security or privacy, analytics, cross-repository contracts,
or deployment behavior.

## Project boundaries

- `src/app/routes.tsx` is the sole registry for paths, navigation labels, search descriptions, icons, access requirements,
  and render entrypoints. `src/app/router.tsx` owns History API, deep-link normalization, and Link behavior. `src/pages`
  only compose features.
- `src/auth/SessionProvider.tsx` owns application Session state. `accessPolicy.ts` owns route and local-operation access
  decisions. Route guards, sidebars, and command search consume the same route metadata; provider authorization remains authoritative.
- `src/auth/session.gateway.ts` is the Session endpoint adapter. `contracts/admin-api.openapi.json` is the language-neutral
  source contract for the browser and same-origin BFF; handwritten frontend types and backend models are projections.
- The application shell lives in `src/layouts`; shared primitives live in `src/components/ui`.
- Dashboard presentation lives in `src/features/dashboard`; its data file is the only Mock-data Owner.
- Resource lists and settings live in `src/features/resources` and `src/features/settings`; pages delegate query, pagination,
  save state, or repository calls.
- `src/api/httpClient.ts` is the browser transport boundary. Feature services use the `HttpClient` interface; production code
  calls `fetch` only inside that boundary.
- `DESIGN.md` owns the design contract. Foundation tokens live in `src/styles/tokens.css`; theme wiring and cross-scenario styles
  live in `src/styles/index.css`; component styles live under `src/styles/components`.
- `src/components/design-system/publicComponentCatalog.ts` is the public component registry and renders its real components directly.
- `src/lib/overlayScrollLock.ts` owns page scroll locking for all overlays. Dialogs, drawers, and mobile navigation use this Owner.
- `src/components/ui/DataTable.tsx` renders every data table. It owns table semantics and controlled sort/selection controls; features
  own data order, cross-page selection, and batch rules.
- Resource lists compose `ListToolbar`, `DataTable`, `TablePagination`, and `Skeleton`. The resource feature owns filter → sort → page
  derivation, query reset, export, and server integration.
- Portal `DropdownMenu` renders anchored action menus. Controlled `Tabs` renders related views in one task context. Pages reuse these
  interaction Owners.
- Production consumers import buttons, fields, selection controls, text areas, checkboxes, radios, switches, and tabs from
  `src/components/ui/index.ts`. Only their Owners render the corresponding native elements. Shared UI owns DOM, density, state, and
  accessibility; features own validation, permissions, and submission.
- Destructive actions compose `DangerZone.tsx` and `DestructiveActionDialog.tsx`. Shared UI owns impact, confirmation, waiting, error,
  and focus contracts; features/services own permissions, preconditions, audit, and execution.
- Charts render through `src/components/charts`. `ApexChart.tsx`, `apex.options.ts`, and `apexcharts.modules.d.ts` isolate the vendor;
  public components and pages stay vendor-independent and use adapter-owned options. Chart spacing is owned by the adapter and
  `--app-chart-surface`.
- The scaffold provides Session/access-control structure and the confirmed BFF contract. It excludes real identity services, databases,
  password policy, OAuth/OIDC, role models, and business authorization. Integration adds a feature service/adapter, maps responses to a
  stable view model, injects transport through `HttpClient`, and replaces the Mock repository.

Pages compose; scenario components present domain data; shared UI remains pure. Search for an existing Owner before adding formatters,
validators, permission checks, request wrappers, or state machines.

## Design and interaction contract

- `src/styles/tokens.css` owns project tokens. Components consume daisyUI semantic classes and project tokens instead of scattered brand
  colors or one-off values.
- Typography, spacing, control sizes, icon sizes, and focus feedback consume the `--app-*` token contracts.
- Meaningful text uses validated roles such as `app-text-secondary`, `app-text-muted`, and `app-text-accent`; semantic states use `StatusBadge`.
- External design references inform hierarchy, density, responsive behavior, and interaction intent. Accessibility and business boundaries
  remain project-owned, and references contribute inspiration rather than copied logos, assets, copy, or source code.
- Data views cover relevant Loading, Data, Empty, Error, and recovery states. Interactions cover keyboard, focus, disabled, waiting, and error feedback.
- Verify from an equivalent 320 CSS px width. Keep the page free of overall horizontal scrolling; wide tables and charts scroll inside named,
  focusable containers.
- Use semantic HTML and native interaction elements with accessible names, logical focus order, visible `focus-visible`, and
  `prefers-reduced-motion` support.
- Define duplicate-submit, concurrency, timeout, partial-failure, retry, idempotency, and recovery behavior for real write operations.

## Implementation rules

- Implement the smallest correct solution and reuse composition before adding abstractions or dependencies.
- Give each browser state one Owner; keep URL, local, theme, and remote state distinct.
- Keep Access and Refresh Tokens out of Web Storage. Same-origin BFF Session Cookies use `Secure; HttpOnly; SameSite=Lax; Path=/`.
  Validate trusted Origin and the Session-bound CSRF header for state-changing requests.
- Adapt third-party SDKs and service responses into view models before they reach UI components.
- Write operations use caller-defined retry, idempotency, cancellation, timeout, error classes, and recovery semantics.
- Keep secrets, tokens, personal paths, personal data, and sensitive URLs out of source, commits, and logs.
- Preserve error causes and present actionable recovery information.

## Validation

- Focused behavior test: `npm test -- <test-file>`
- Full behavior tests: `npm test`
- Static and design contracts: `npm run lint`
- Structure contract: `npm run check:architecture`
- API source contract: `npm run check:contracts`
- Type check and production build: `npm run build`
- Full local gate: `npm run verify`
- Real-browser contract: `npm run test:browser` (install first with `npm run test:browser:install`; use for responsive,
  theme, overlay, or complete UI delivery, not every `verify` run)
- Manual checks: light/dark themes, 320px narrow layout, keyboard navigation, table scrolling, browser console, and real overlay geometry,
  backdrop, stacking, and scroll behavior when overlays are touched.

Run the narrowest check that proves the change. Expand to full behavior tests and build after shared-contract or cross-Owner changes.
Report CI and release gates as passed only when matching evidence exists.

Tests protect requirements, public contracts, regression risks, and observable behavior. Derive inputs and expectations from accepted
criteria, authoritative contracts, domain rules, and boundary conditions rather than implementation details or unresolved assumptions.
Methods, helpers, components, render branches, and call order are implementation details; they do not create separate test purposes.

## Delivery

Report requirement coverage, reused Owners/components/tokens, changed files, actually run checks, unverified scope, remaining risks,
and recovery steps when relevant. Update `README.md` for behavior changes and `DESIGN.md` for public component or token changes.
Keep one canonical explanation per topic.

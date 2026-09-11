---
name: admin-dashboard-adapter
description: Navigate the Admin Dashboard Scaffold Owners, route and access registries, Session/BFF contract, HTTP boundary, feature layers, design system, chart adapter, and validation commands.
---

# Admin Dashboard Scaffold Adapter

This Skill supplies project navigation and differences only. Apply global engineering rules when available;
otherwise use the repository `AGENTS.md` loop.

## Required reading

1. Read the repository `AGENTS.md`.
2. Read the relevant Owner in [references/project-map.md](references/project-map.md).
3. Read `DESIGN.md` for UI, token, theme, shared-component, or catalog work; read `README.md` for behavior or generation changes.
4. Inspect target source, similar implementations, and nearby tests. Confirm boundaries from imports and callers.

## Task routing

- Routes, deep links, or page composition: start with `src/app/routes.tsx`, `src/app/router.tsx`, `src/app/App.tsx`, and `src/app/App.test.tsx`.
- Session, authentication, or authorization: start with `contracts/admin-api.openapi.json`, `contracts/README.md`, and `src/auth`.
  Session Provider, guards, sidebars, and command search consume `accessPolicy.ts` and the source contract.
- API integration: start with `src/api/httpClient.ts` and the relevant `src/features/<domain>`. Transport owns timeout, cancellation,
  parsing, and error classes; feature services own endpoints, mapping, retries, and recovery.
- Design system or shared UI: start with `DESIGN.md`, `src/styles/tokens.css`, `src/components/ui`, `src/components/design-system`,
  and `scripts/check-design-system.mjs`.
- Charts: start with `src/components/charts`; pages and public components stay independent of vendor types and entrypoints.
- Lists and Mock data: start with `src/features/resources`; the route page composes the feature, which derives filter → sort → page state
  and reuses the shared list components.
- Local settings and theme: start with `src/features/settings` and `src/hooks/useTheme.ts`; destructive actions reuse shared Owners.

## Hard boundaries

- `DESIGN.md` owns the design contract. Public token, component, and variant changes update the real catalog and design checks.
- Shared controls, tables, list tools, pagination, loading placeholders, anchored menus, tabs, and status badges come from
  `src/components/ui/index.ts` and existing Owners. Pages reuse these interaction and accessibility contracts.
- `ApexChart.tsx` and `apex.options.ts` isolate the chart vendor; `src/api/httpClient.ts` isolates browser transport;
  `session.gateway.ts` adapts confirmed authentication endpoints. Real identity, database, role, and business authorization remain outside the scaffold.
- `contracts/admin-api.openapi.json` is the sole BFF source contract. Frontend types, generated clients, and backend models are projections.
  Browsers keep Access and Refresh Tokens outside browser storage, and provider authorization remains authoritative.
- Treat `node_modules`, `dist`, and generator temporary directories as generated outputs, not manual edit targets.

## Verification

Select the narrowest project check from the project map. Run `npm run verify` for changes spanning shared components, tokens, catalog,
routes, or multiple Owners. Run `npm run test:browser` for responsive, theme, overlay, or complete UI contracts; use a real browser for
geometry and chart details because JSDOM does not prove layout.

Update the existing canonical document for behavior, contract, architecture, or public-component changes. Keep one canonical explanation per topic.

# Frontend Project Adoption

Verify the project before implementation. Do not assume framework, paths, tools, or host boundaries.

## Canonical sources

Locate rules, product behavior, architecture, design system, API contracts, and documentation indexes. Confirm one
canonical Owner for each topic, current truth versus plan, source contracts versus generated clients, and design
system source, consumer, synchronization, and validation.

## Owner discovery

Use files, imports, and callers to locate routes, pages, feature and shared components, tokens, themes, assets,
state, API clients, forms, permissions, billing, analytics, errors, sanitization, navigation, storage, messaging,
supported browsers/hosts, performance budgets, and business acceptance.

## Stack adaptation

Frameworks affect implementation, not requirements or acceptance. Follow existing layer, token, state, client,
SSR/CSR, browser, polyfill, fallback, and performance boundaries. Avoid double state and provider types in UI.

## Verification

Identify focused checks, cross-Owner gates, CI/release gates, browser compatibility, security, performance, preview,
and manual checks with Owners and triggers. Prefer project commands; record side effects, containment, conflicts,
and missing evidence. Confirm the target Owner, reusable capabilities, correct layer, protected paths, and business
acceptance before editing.

# Design System Governance

Use this guide for design-system, token, theme, shared-component, global-style, or adoption audits.

## Audit snapshot

Record repository, branch, HEAD, worktree, time, rule version, and report freshness. Read scripts before running
them; avoid commands that write reports, caches, snapshots, generated code, or build output during read-only audits.
Recheck the snapshot when the repository changes.

## Governance level

Choose the smallest level supported by real consumers:

- Single app: one token/style Owner, reuse, key-flow and accessibility checks.
- Stable shared library: public exports, Owner list, examples, state contracts, and consumer regression.
- Cross-team or independently released library: versions, compatibility, migration, deprecation, and impact tracking.

Do not add Storybook, token layers, screenshot matrices, package releases, or version workflows without consumer or
regression evidence.

## Design contract

Track one Owner for Foundation (tokens), Components, Catalog (examples), and Consumers (pages/scenarios). Keep one
source for each rule. Validate token references, themes, semantic use, component behavior, DOM semantics, keyboard,
focus, ARIA, responsive and reduced-motion behavior. Verify real components in Catalog and representative consumers;
do not treat named-token usage as proof of correct semantics.

## Production adoption

Trace representative pages to scenarios, shared components, tokens, assets, states, themes, and viewports. Cover the
highest-risk flow, one interactive/overlay flow, and one remote-data/responsive flow. Record sample rationale,
coverage, stop conditions, exceptions, and unverified consumers.

## Automation and delivery

Choose only relevant token, catalog, component-contract, static-adoption, visual-regression, and browser checks.
Version/migration gates apply to shared, cross-team, independently released, or compatibility-bound systems. Report
contract gaps separately from consumer adoption gaps, and report actual evidence, snapshot, scope, and residual risk.

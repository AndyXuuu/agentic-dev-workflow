# External Design Reference Adapter

Applies to Figma files, screenshots, TypeUI, designmd.ai, designmd.co, awesome-design-md, Google DESIGN.md, and other external brand guidelines.

## Separation of Responsibilities

- Project rule files define engineering constraints and delivery requirements.
- The project design system defines actual tokens, components, assets, and visual behavior.
- This skill defines how the agent discovers, adapts, implements, and verifies design references.
- External industry guidelines calibrate usability, behavior, and quality principles—they do not automatically become the project's visual Owner.

## Decision Precedence

Resolve conflicts in the following order, explicitly recording any constraints that cannot be satisfied simultaneously:

1. Applicable laws, accessibility baselines (e.g., WCAG), and hard target-platform constraints.
2. Confirmed project business flows, user-risk constraints, design system, and brand contract.
3. External industry references (Material Design, Ant Design, Apple HIG, Fluent, etc.).

Absorb only principles, semantics, and behavioral contracts applicable to the target platform. Never copy fixed spacing, type sizes, border radii, colors, shadows, brand aesthetics, or platform-specific widgets verbatim from an external system; and never invent generic abstractions with no real consumers just to accommodate multiple systems.

## Adaptation Steps

1. Confirm the reference source, version, target pages, components permitted to change, and business flows that must remain intact.
2. Extract visual intent: atmosphere, hierarchy, density, typographic relationships, color roles, spacing rhythm, shape, elevation, component behavior, responsiveness, motion, and Do/Don't rules.
3. Inventory existing project tokens, components, variants, assets, and interaction contracts.
4. Build a mapping table: external intent -> project semantic tokens/components; never construct a mechanical hex-to-hardcoded-value mapping.
5. Flag gaps and conflicts: missing tokens, incomplete component states, font/asset licensing, accessibility issues, business-flow conflicts, and blast radius on shared components.
6. Propose minimal extensions only for confirmed gaps; new tokens must be reusable, and new variants must have a clear component owner.
7. After implementation, verify visual intent, project consistency, business behavior, and accessibility together; re-verify actual rendered results after customizing any theme or component rather than inheriting compliance assumptions from the source system.

## Mandatory Stop / Refusal Conditions

- The user asks to "apply directly" without providing readable reference files, nodes, screenshots, or URLs.
- Licensing for external brand colors, fonts, logos, photography, or trademarks is unclear.
- The reference would override project permissions, billing, data, navigation, or state contracts.
- Modifying shared components would impact unauthorized pages or flows.
- The project design system conflicts with the external reference and the authoritative source has not been confirmed.
- Pixel-perfect reproduction is requested from text-only references without visual verification capability.

## DESIGN.md Usage Principles

- When structured tokens exist, read exact values and reference chains alongside the prose explaining usage and rationale.
- When reading legacy files, explicitly mark unverified fields and missing states rather than assuming current spec compliance.
- If the project already has a canonical `DESIGN.md`, update it in place; never create a second conflicting file.
- If an official linter or exporter exists, validate before consuming; unknown sections may be preserved but cannot bypass project constraints.
- Production code must use the project design system's real token and component names, not external document branding.

## Delivery Notes

Report:

- Which design intents were preserved
- Which existing tokens and components they mapped to
- Which external brand elements were discarded or replaced
- Which reusable tokens/variants were added and their owners
- Which visual differences still require screenshot, Figma, or human confirmation

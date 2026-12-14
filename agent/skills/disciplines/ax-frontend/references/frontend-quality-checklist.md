# Frontend Quality Checklist

## Visuals and Design System

- Read project visual standards and relevant component/token owners.
- For audit/review tasks, recorded branch, `HEAD`, working-tree status, timestamp, and report freshness; re-verified or snapshot-scoped conclusions if the repo changed during review.
- Token definitions, component implementations, authoritative catalog/docs, and production consumption are consistent; design-system governance tasks gathered evidence per `design-system-governance.md`.
- Suspected missing tokens are classified across project definitions, framework defaults, runtime injections, generated/env sources, and fallbacks—static unknowns are not misreported as confirmed missing.
- Reused semantic tokens, component variants, fonts, icons, and asset pipelines.
- No scattered project-banned raw colors, magic numbers, arbitrary values, or external asset URLs.
- New tokens/variants carry cross-scenario semantics and update the authoritative catalog or docs.
- Shared components cover the variants, interaction states, data states, themes, and responsive behavior relevant to their actual contract and risk—without fabricating exhaustive matrices for unsupported states.
- For stable shared libraries, the public component list derives from exports, stable entry points, docs, and consumer evidence, backed by maturity-appropriate live examples, contract tests, or explicit exemptions; single-app local components are not forced into public-library governance.
- Production adoption of shared components, tokens, and assets is verified via representative page tracing or automated project gates; permitted local implementations have explicit rationale.
- Representative page sampling covers major domains and risk profiles, documenting selection rationale, stopping criteria, and unverified consumers.
- Any design-system directory excluded from generic checks is covered by an equivalent or stricter dedicated check, with traceable exclusion scope and replacement evidence.
- All project-supported themes (Light, Dark, High Contrast, etc.) render accurately.
- After customizing themes, component styles, or interactions, re-verified actual exposed states, contrast, focus, target sizes, and behavior rather than assuming inherited compliance from base libraries.

## Components and Responsibilities

- Pages handle routing and orchestration; feature components handle scenarios; atomic components stay pure style and interaction primitives.
- View props are narrow and explicit, leaking no transport-layer or third-party SDK types.
- Business rules, authorization, pricing, formatting, validation, and state machines stay in existing owners.
- Identical behavior is reused or extracted; intentional divergence has an explicit rationale.
- Files, components, and functions keep a single responsibility; exceedances of project size triggers are reported and reviewed for clean splitting.

## State and Interaction

- Remote-data UI covers Loading/Skeleton, Data, Error, and Empty as applicable.
- Controls cover relevant default, hover, focus-visible, active, disabled, loading, and error states.
- Mutations guard against duplicate submissions and define success, failure, cancellation, timeout, partial success, and recovery behavior.
- Errors are never swallowed; users receive actionable feedback, and logs preserve root causes without leaking sensitive data.
- Feedback intensity matches risk, wait time, and recovery cost: bind field errors inline, avoid redundant toasts when results are clearly visible on screen, and show status plus cancellation for long cancelable tasks.
- Dialogs are reserved for important, actionable, genuinely blocking feedback—never for routine status updates, success confirmations, or inline field errors.

## Responsiveness and Content

- Progressively enhanced from the narrowest supported viewport rather than hardcoded to a single fixed width.
- Primary tasks complete without two-dimensional scrolling at 320 CSS px equivalent width (or 400% zoom), excluding WCAG-permitted two-dimensional exceptions.
- Text scaling to 200% causes no loss, overlap, or loss of operability of content and controls.
- Verified with long titles, translation expansion, empty strings, large numbers, multi-line errors, and dynamic lists.
- Images and videos handle aspect ratios, cropping, loading, fallbacks, and error states cleanly.
- Overlays, dialogs, sheets, and menus handle scrolling, viewport bounds, back/dismiss actions, and focus restoration accurately.
- Navigation remains consistent across deep links, refreshes, back/forward history, and required URL state.

## Accessibility

- Target at least WCAG 2.2 AA unless the project mandates a stricter baseline.
- Use semantic HTML; never replace buttons, links, or inputs with clickable generic containers. Evaluate non-semantic interactions per the unified definition below.
- Forms provide labels, helper text, programmatic error associations, and appropriate `autocomplete` attributes.
- All interactive elements are keyboard-reachable, operable, and escapable, with focus order matching visual order.
- `focus-visible` indicators are clear; color is never the sole status signal; text and control contrast meet thresholds.
- Web pointer targets meet the WCAG 2.2 AA 24×24 CSS px minimum (or an applicable spacing, inline-text, or equivalent-control exception); follow stricter project or platform rules where specified.
- For touch-first contexts, primary targets should be ~44×44 CSS px with adequate spacing; treat this as platform/context guidance rather than a universal pass/fail threshold for all web controls.
- Images carry accurate `alt` text; decorative elements are hidden from assistive technologies.
- Animations respect `prefers-reduced-motion` and never rely on motion as the sole carrier of meaning.
- Prefer component-library focus and ARIA contracts for Dialog, Menu, and Popover widgets.

### Non-Semantic Interaction Gate Definition

- Evaluate the DOM, accessibility tree, and keyboard behavior actually delivered to the user—not the JSX component name at the call site and not the mere presence of an `onClick` prop.
- Native non-interactive elements (`div`, `span`, etc.) directly handling click, keyboard activation, or navigation are non-semantic interaction violations; replace them with native `button`, `a`, `input`, or other semantic elements.
- An uppercase React component accepting `onClick` only indicates an interaction contract and is not an automatic violation. If the component Owner reliably renders a proper native interactive element with accessible name, keyboard support, focus, and disabled semantics, call sites are compliant and must not be counted as violations per call site.
- Components using `as`, `asChild`, conditional root elements, or other patterns whose final DOM cannot be proven statically at the call site must be classified as "semantics pending verification" and traced to the component Owner, type constraints, or render tests; never count them as confirmed violations or passed until evidence exists.
- Event handlers used solely for event propagation control, pointer-area assistance, or other non-command semantics must not be flagged as interactive controls solely because `onClick` is present; still verify that an independent, accessible primary control and equivalent keyboard path exist.
- Automated gates should report "confirmed non-semantic interactions" and "semantics pending verification" separately with Owner/file evidence. Static AST rules may directly flag lowercase native JSX tags; cross-component judgments must draw from component implementations, governed semantic component inventories, type constraints, or render tests.
- Gate regression tests must cover at minimum: compliant native `button`, violating `div onClick`, compliant React component wrapping native `button`, pending-verification polymorphic component, and non-command propagation handlers not falsely flagged as user commands.

## Data, Security, and Platform Boundaries

- UI fetches data through existing clients, queries, and adapters—never hand-rolling unvalidated requests.
- Inputs, authorization, and identity are enforced at trusted system boundaries; hiding UI controls is never authorization.
- Browser APIs, timestamps, randomness, and storage do not cause hydration mismatches.
- External calls apply project-defined timeouts; retries are bounded, backed off, and respect write idempotency.
- Never hardcode or log secrets, tokens, PII, payment data, or sensitive URL parameters.
- Analytics events reuse existing schemas without renaming or double-counting.

## Engineering and Delivery

- Zero unused imports, variables, styles, debug logs, commented-out code, or temporary files.
- User-facing copy goes through the existing i18n owner; code comments explain why.
- Tests assert user behavior and contracts rather than mirroring implementation details.
- Bug regression tests fail before the fix and pass after.
- Chose the minimal sufficient mix of contract tests, static checks, visual regressions, and browser verification for project maturity and risk—without treating Storybook, full-state screenshots, or visual regression as universal gates.
- Distinguished local focused behavioral checks, risk-triggered integration checks, and CI/release gates; every layer has real results or an explicit Owner/deferral rationale, never implying unexecuted items passed.
- Manually inspected target pages across relevant viewports, themes, keyboard navigation, data states, and browser console output.
- Updated existing authoritative docs and reported risks, unverified items, and rollback procedures.

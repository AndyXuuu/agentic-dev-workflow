# Frontend Quality Checklist

## Design and components

- Use canonical tokens, components, assets, themes, and their Owners.
- Keep shared components responsible for DOM semantics, variants, states, focus, keyboard, and ARIA contracts.
- Keep views thin and inputs/outputs narrow; keep business rules in domain/service Owners.
- Verify Loading, Data, Empty, Error, overlay, theme, viewport, content-growth, and reduced-motion states when relevant.
- Split only at real responsibility, state, reuse, or acceptance boundaries; file size is a review signal.

## State and interaction

- Give remote, shared, local, URL, and host-derived state one Owner.
- Define duplicate submission, cancel, timeout, partial success, retry, idempotency, and recovery for mutations.
- Preserve error causes without leaking sensitive data and provide actionable user feedback.
- Use semantic HTML, labels, error associations, keyboard operation, visible focus, adequate contrast, target size,
  and alternative text. Respect `prefers-reduced-motion`.

## Responsive and platform behavior

- Start at the narrowest supported viewport and verify reflow, text zoom, long content, translations, large values,
  media, overlays, navigation, deep links, refresh, and host/iframe boundaries.
- Validate browser APIs, hydration, storage, messaging, sanitization, cleanup, polyfills, fallbacks, and performance
  budgets only when the change touches them.

## Verification and delivery

- Use DOM, accessibility tree, keyboard, URL, computed layout, and business-state evidence rather than callback or
  tool-command presence.
- Run the narrowest relevant static, browser, visual, or business check; broaden for shared contracts and project gates.
- Distinguish confirmed violations, pending verification, historical findings, and unverified consumers.
- Report actual evidence, environment limits, canonical-document updates, and rollback or recovery.

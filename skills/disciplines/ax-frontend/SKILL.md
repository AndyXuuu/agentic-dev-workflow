---
name: ax-frontend
description: Apply reusable frontend practices for UI behavior, state, design systems, accessibility, responsive layout, and browser verification.
---

# Frontend Engineering

Use project rules, design contracts, and source code as authority. Apply only the checks relevant to the changed
boundary.

## Route

Read `AGENTS.md`, the target Owner, nearby callers, and the narrowest acceptance entrypoint. Use Fast Path for
local low-risk changes. In an SDD-for-DDD project, consume the selected `ax-sdd` contract as the source for user
behavior and acceptance; create additional acceptance documentation only when that contract or the project gate requires it.

## Boundaries

- Keep page and scene orchestration at the presentation boundary; keep business rules and data conversion in the
  established domain/service/lib Owner.
- Isolate third-party SDKs and provider payloads behind adapters.
- Give remote, shared UI, local, URL, and host-derived state one clear Owner; avoid duplicate state.
- Define duplicate submission, cancellation, concurrent updates, partial failure, retry, idempotency, and recovery
  when relevant.
- Reuse project components, semantic tokens, themes, fonts, and assets. Add shared tokens only for shared meaning.
- Verify rendered DOM, accessibility tree, keyboard behavior, supported viewports, and overlay containment when the
  change touches those boundaries.

## Verification

Run the narrowest business, static, type, or browser check that proves the result. Broaden for shared components,
public contracts, permissions, cross-Owner behavior, or project gates. Report evidence and unverified states.
Base durable UI tests on observable user outcomes, accessibility contracts, public component behavior, and confirmed
regressions. Internal render helpers, hooks, branches, and call order do not create separate test purposes.

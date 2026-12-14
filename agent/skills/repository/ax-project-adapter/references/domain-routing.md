# Project Domain Classification

## Frontend

Pages, components, design system, browser state, or frontend build entrypoints are present, and the backend is outside the same delivery boundary. Generate navigation for frontend Owners, design system, state, assets, routing, API client, and frontend verification.

## Backend

APIs/RPCs, domain/services, databases, queues, caches, workers, or backend deployment entrypoints are present, and UI is outside the same delivery boundary. Generate navigation for source contracts, business logic, data, async workloads, external integrations, observability, and backend verification.

## Fullstack / Monorepo

Frontend and backend live in the same repository and share a delivery boundary. A single adapter may include both frontend and backend maps, but Owners must be labeled separately with a unidirectional contract chain; never mix UI and backend rules in the same table row.

## Multi-repo

Frontend/backend or consumer/provider live in separate repositories. Generate a thin adapter inside each repository referencing a single canonical contract Owner:

```text
source contract -> provider projection -> consumer copy/client
```

Never duplicate contract definitions across repositories. Create a platform-level adapter Skill only when a stable project root directory, a unified doc Owner, and recurring cross-repo tasks exist.

## Classification Rules

- Decide using Git roots, build/deploy boundaries, contract generation chains, and actual dependencies—not parent directory names.
- If a repository still contains legacy code from the other tier that is committed and deployed independently, classify it as `multi-repo`.
- If uncertain classification would change adapter placement or contract ownership, ask for confirmation first.

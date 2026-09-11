# Project Shape Routing

Classify the target repository from Git root, build/deployment boundaries, contract generation, and actual dependencies.

## Shapes

- **frontend:** pages, components, design system, browser state, or frontend build entrypoint without a shared backend delivery boundary.
- **backend:** API/RPC, domain/service, database, queue, cache, worker, or backend deployment entrypoint without a shared UI delivery boundary.
- **fullstack/monorepo:** frontend and backend share a repository and delivery boundary; keep separate Owners and a one-way contract chain.
- **multi-repo:** frontend/backend or provider/consumer live in separate repositories; each repository owns a thin adapter and references one source contract Owner.

## Rules

- Do not classify from parent-directory names.
- Treat independently committed or deployed legacy code as multi-repo when its boundary is independent.
- Ask for confirmation when classification would change adapter location or contract ownership.
- Do not copy contract definitions across repositories. Add a platform adapter only for a stable shared root,
  shared documentation Owner, and recurring cross-repository work.

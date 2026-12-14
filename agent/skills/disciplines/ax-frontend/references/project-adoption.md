# Target Project Adoption

Complete this inventory when onboarding to a new project; never assume framework, directory layout, or toolchain.

## 1. Authoritative Sources

Locate and record according to the project's actual setup:

| Topic | Where to Look | What to Confirm |
| --- | --- | --- |
| Agent / dev rules | `AGENTS.md`, contributing guides, workspace instructions | Language, gates, prohibitions, delivery format |
| Product behavior | PRDs, route/page docs, acceptance tests | Whether current behavior and planned behavior are clearly separated |
| Architecture | Architecture/design docs, directory READMEs | Module boundaries and dependency direction |
| UI visual standards | Storybook, design pages, design tokens, Figma/library | Owners, sync mechanisms, and verification entry points for tokens, components, catalog, and production consumption |
| API contracts | OpenAPI / GraphQL / schemas / generated clients | Generated directories, sync commands, and validation commands |
| Doc index | Docs index | Canonical document per topic |

If multiple documents cover the same topic, identify the authoritative source and report any conflicts; never create a third document to work around a conflict.

For visual standards, "authoritative" designates change ownership—it does not prove the content is already accurate. During onboarding, verify whether token definitions, component implementations, catalog/docs, and production pages trace cleanly to one another, and whether design-system directories are protected by automated quality gates. Read `design-system-governance.md` when auditing a design system or production adoption.

## 2. Code Owners

Use `rg --files` and targeted `rg` searches to locate owners for:

- routes / pages / screens
- feature or domain components
- atomic UI / component library
- tokens / themes / global styles
- asset registry / icon system / font loading
- server state / query clients
- global state / context / store
- forms, validation, permissions, billing, analytics, and error handling
- browser-safe utilities and side-effect hooks
- i18n messages and routing
- adjacent tests, fixtures, and test setup

Never guess owners from conventional directory names; rely on actual imports and call graphs in the target repository.

## 3. Stack Adaptation

- React, Next.js, Vue, Svelte, etc. change implementation mechanics only—not requirements, design, or testing gates.
- Whether using Tailwind, CSS Modules, CSS-in-JS, or plain CSS, prefer existing project tokens and composition patterns.
- Whether using TanStack Query, SWR, Redux, Zustand, Pinia, or Context, identify the existing state owner first to prevent double-writes.
- REST, GraphQL, RPC, and SDKs all enter the UI strictly through existing client/adapter boundaries.
- For SSR/SSG/CSR projects, verify hydration safety, server-only vs. client-only boundaries, and browser API usage respectively.

## 4. Verification Commands

Confirm from package scripts, workspace configs, CI, and project docs:

- Boundaries between strictly read-only checks and commands that write reports, caches, snapshots, generated source, or build artifacts
- Local minimal unit/component/regression tests and scoped lint/type checks
- Trigger conditions for cross-Owner, module, package/workspace, or repo-wide integration tests
- CI/release-owned coverage, audits, E2E suites, full lint, builds, packaging, deployment, and environment verification
- Local previews, manual checks, and commands that launch servers or write artifacts

Prefer project-defined commands over improvised substitutes. Record each layer's Owner, trigger conditions, and whether local repetition is required; never bundle every available command into a mandatory checklist run on every edit. For audit/diagnostic tasks, inspect script side effects first and never run disk-writing commands without write authorization. Report immediately if commands conflict or CI diverges from documentation.

## 5. Onboarding Summary

Before editing, you should be able to concisely answer:

1. Which module owns the target page and business behavior?
2. Which components, rules, tokens, state owners, and APIs can be reused?
3. Which layer should host the new logic, and why?
4. Which files and flows must explicitly remain untouched?
5. Which tests and manual checks prove the requirement is met?
6. What evidence proves the design system itself is intact and properly adopted by the target page?

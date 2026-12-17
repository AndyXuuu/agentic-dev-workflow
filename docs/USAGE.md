# Usage Guide

> Practical step-by-step guide to installing `agentic-dev-workflow`, sharing **one canonical set of rules across multiple projects without drift**, and running everyday workflows.

---

## 1. Install Once (Single Local Clone + Symlinks)

**Core rule**: Clone this repository **once** on your machine and link your AI coding agents to it. Never copy-paste global rules or Skills into every business repository—copying guarantees drift within weeks.

```bash
# 1. Clone once to a stable location (example: ~/agentic-dev-workflow)
git clone https://github.com/AndyXuuu/agentic-dev-workflow.git ~/agentic-dev-workflow

# 2. Verify the kit itself is healthy
cd ~/agentic-dev-workflow
sh agent/bin/validate-skills.sh
node agent/bin/check-flow-tests.mjs --self-test
```

### Wire Into Your Coding Agent

Point your coding agent's global rules and skills directories to the single local clone using symlinks:

- **Antigravity**:
  ```bash
  mkdir -p ~/.gemini/config/rules ~/.gemini/config/skills
  ln -sfn ~/agentic-dev-workflow/agent/rules/AGENTS.md ~/.gemini/config/rules/AGENTS.md
  for dir in ~/agentic-dev-workflow/agent/skills/*/*; do
    [ -f "$dir/SKILL.md" ] && ln -sfn "$dir" ~/.gemini/config/skills/"$(basename "$dir")"
  done
  ```
- **Codex CLI**:
  ```bash
  mkdir -p ~/.codex/skills
  ln -sfn ~/agentic-dev-workflow/agent/rules/AGENTS.md ~/.codex/AGENTS.md
  for dir in ~/agentic-dev-workflow/agent/skills/*/*; do
    [ -f "$dir/SKILL.md" ] && ln -sfn "$dir" ~/.codex/skills/"$(basename "$dir")"
  done
  ```
- **Claude Code**:
  ```bash
  mkdir -p ~/.claude/skills
  ln -sfn ~/agentic-dev-workflow/agent/rules/AGENTS.md ~/.claude/CLAUDE.md
  for dir in ~/agentic-dev-workflow/agent/skills/*/*; do
    [ -f "$dir/SKILL.md" ] && ln -sfn "$dir" ~/.claude/skills/"$(basename "$dir")"
  done
  ```
- **Cursor / Other Agents**:
  - Point global User Rules to `~/agentic-dev-workflow/agent/rules/AGENTS.md` (or reference it via `@`-include / symlink) and expose the skills directory using your editor's skill discovery path.

> **Why symlinks?** When you improve a rule, checklist, or Skill inside `~/agentic-dev-workflow` (or run `git pull`), **every project on your machine inherits the upgrade instantly**—zero per-repo copying.

---

## 2. How to Share One Rule Set Across Multiple Projects (Without Drift)

Managing 3, 5, or 10 repositories with AI coding agents usually fails in one of two ways:
1. Duplicating a giant `AGENTS.md` into every repo → rules diverge immediately.
2. Putting product-specific paths, stacks, and business rules into global rules → global rules bloat and pollute unrelated repos.

`agentic-dev-workflow` solves this with a **Two-Layer Control-Plane Architecture**:

```text
                ┌─────────────────────────────────────────────┐
                │  Global Control Plane (1 single clone)      │
                │  ~/agentic-dev-workflow                     │
                │  • Global AGENTS.md (dual-track, gates)     │
                │  • 17 Reusable Skills (SDD, test, review)   │
                │  • Validators (validate-sdd, check-flow)    │
                └──────────┬───────────────────────┬──────────┘
                           │ read-only via symlink │ read-only via symlink
              ┌────────────▼────────────┐ ┌────────▼────────────────┐
              │  Project A (Go Backend) │ │  Project B (Full-Stack) │
              │  • Thin AGENTS.md       │ │  • Thin AGENTS.md       │
              │    (delta-only!)        │ │    (delta-only!)        │
              │  • Local stack/commands │ │  • Local stack/commands │
              │  • Owners & generated   │ │  • Owners & generated   │
              │    read-only boundaries │ │    read-only boundaries │
              │  • Own sdd/ artifacts   │ │  • Own sdd/ artifacts   │
              └─────────────────────────┘ └─────────────────────────┘
```

### The 4 Laws of Multi-Project Rule Sharing

1. **Global Rules Apply Everywhere by Default**
   - Every project automatically inherits `agent/rules/AGENTS.md` (Fast Path vs. SDD, authorization format, black-box FLOW testing, Red Evidence first, Git safety, destructive-operation gates).
   - Omitting a global rule in a project's `AGENTS.md` **never waives it**.
2. **Project `AGENTS.md` Adds Deltas Only (Zero Duplication)**
   - A project's root `AGENTS.md` stays short and strictly contains **project-specific facts**:
     - Tech stack & runtime layout
     - Module Owners & Task Routing table
     - Exact build / test / migration / lint commands
     - Generated or protected read-only paths (e.g., `sqlcgen/`, `*.pb.go`, `openapi` projections)
     - Stricter local security, branching, or release constraints
   - **Never copy global rule paragraphs into project `AGENTS.md` files.**
3. **Clear Conflict Resolution**
   - SDD artifact schema, ID conventions, and G0–G7 gates → **Global rules win**.
   - Tech stack, commands, module Owners, and generated boundaries → **Project `AGENTS.md` wins**.
   - Unresolvable conflict → **Stop and escalate to the human owner**.
4. **Strict Workspace Boundary**
   - **Project sessions never edit global rules/Skills**; they only consume them.
   - **Control-plane sessions never edit project source code**; they inspect conformance, upgrade rules/Skills, and audit across repos.

### Step-by-Step: Onboard Any Project in 5 Minutes

Open your AI coding agent inside an existing or new repository and invoke `ax-project-adapter`:

```text
Load skill ax-project-adapter. Inspect this repository's real tech stack, directory owners,
generated files, and verification commands, then generate a thin delta-only AGENTS.md
(and an optional project adapter Skill if needed) without duplicating global rules.
```

What you get:
- A concise, truthful project `AGENTS.md` pointing to real local commands and Owners;
- Zero duplication of global SDD, Git, or testing prose;
- Clean separation so future global rule upgrades apply immediately without merge conflicts in your project repo.

### Step-by-Step: Track & Audit All Your Projects From One Registry

To check structural health across multiple repositories without scanning random folders on disk:

1. Create your local registry file by copying [`agent/templates/PROJECT_REGISTRY.example.yaml`](../agent/templates/PROJECT_REGISTRY.example.yaml):
   ```yaml
   version: 1
   projects:
     - id: billing-api
       path: /path/to/billing-api
       owner: backend-team
     - id: web-app
       path: /path/to/web-app
       owner: web-team
   ```
   *(Store only `id`, `path` [Git root], and `owner`. Never hand-maintain status or conformance fields in the registry.)*

2. Run the cross-project conformance checker:
   ```bash
   node ~/agentic-dev-workflow/agent/bin/check-projects.mjs /path/to/project-registry.yaml
   ```
   It verifies each repository's Git root, checks for `AGENTS.md`, reports working-tree/branch state, and derives each project's SDD schema conformance (`standard`, `legacy`, or `unknown`) automatically.

---

## 3. Four Everyday Workflows (Copy-Paste Prompts)

### Scenario 1: Localized Bug Fix (`Fast Path`)
Use when the change is localized, low-risk, and touches no public contract, auth, billing, security boundary, or database schema.

```text
Fix the off-by-one pagination bug in internal/order/list.go.
Follow Fast Path: find root cause, make the smallest fix, provide one reproducible
verification command with output, and return the 4-line report.
```
*Result*: Zero extra spec docs, zero ceremony, fast verified fix.

### Scenario 2: New Feature, Contract, Auth, or Schema Change (`SDD v2`)
Use when changing observable business behavior, APIs, permissions, billing, or DB schema.

1. **Frame requirements (only if the request is ambiguous)**:
   ```text
   Load skill ax-prd. Clarify goals, scope, domain boundaries, and capability list for <feature>.
   ```
2. **Draft & accept the L2 behavior spec**:
   ```bash
   sh ~/agentic-dev-workflow/agent/bin/new-contract.sh S1 <feature-slug> ./sdd/contracts
   ```
   ```text
   Load skill ax-sdd. Draft the S1 spec, acceptance criteria (ACC), and FLOW definitions for <feature>.
   Stop for my approval before marking status: accepted.
   ```
3. **Write external-boundary black-box tests first & capture Red Evidence**:
   ```text
   The spec is now accepted. Load skill ax-test. Implement external-boundary black-box tests
   mapped to our FLOW/ACC IDs and run them to capture failing Red Evidence before writing production code.
   ```
4. **Implement & verify**:
   ```text
   Load skill ax-dev (and ax-backend / ax-frontend as needed). Implement the change,
   verify all black-box tests turn green, and run validate-sdd.mjs and check-flow-tests.mjs.
   ```
5. **Independent review & safe Git commit**:
   ```text
   Load skill ax-review to run an A1 delivery review against G0–G7, then load git-workflow
   for a clean local commit (do not push until confirmed).
   ```

### Scenario 3: Multi-Domain Parallel Work (`ax-domains` + `queue.mjs`)
When a single repository has multiple independent domains (e.g., `identity`, `billing`, `catalog`) worked on by separate sessions/worktrees:

```bash
# Initialize a persistent local work queue (keep .dsh/work-queue.json gitignored)
export AX_QUEUE=/path/to/repo/.dsh/work-queue.json
node ~/agentic-dev-workflow/agent/bin/queue.mjs init

# Enqueue a domain-scoped task
node ~/agentic-dev-workflow/agent/bin/queue.mjs enqueue \
  --id T-001 --domain billing --title "Add webhook idempotency" --scope "billing/"

# Inspect pending work & verify domain boundaries
node ~/agentic-dev-workflow/agent/bin/queue.mjs list
sh ~/agentic-dev-workflow/agent/bin/check-domains.sh /path/to/repo/DOMAINS.tsv
```

### Scenario 4: Impact Analysis Before Touching a Large Codebase (`ax-seg`)
Build a Software Engineering Graph linking `REQ → ACC → TEST → Code files & symbols`:

```bash
cd ~/agentic-dev-workflow/agent/tools/seg && npm install && cd -
~/agentic-dev-workflow/agent/bin/ax-seg build /path/to/your-repo
```
Then invoke `skill: ax-seg` to query blast radius before modifying specs or code.

---

## 4. CLI Quick Reference

| Command | Purpose |
|---|---|
| `sh agent/bin/validate-skills.sh` | Validate `skills/catalog.tsv` and every `SKILL.md` frontmatter |
| `node agent/bin/validate-sdd.mjs --all <sdd-dir>` | Validate SDD v2 artifacts, traceability, and G0–G7 gates |
| `node agent/bin/validate-sdd.mjs --contract <file>` | Validate a single S1/S2 contract file |
| `node agent/bin/check-flow-tests.mjs --self-test` | Verify black-box FLOW test checker (10 built-in test cases) |
| `node agent/bin/check-flow-tests.mjs --changed --repo <dir>` | Check modified tests in a repo for forbidden internal unit tests or missing FLOW anchors |
| `node agent/bin/guard-sdd-edits.mjs --self-test` | Verify pre-commit guard blocking unapproved edits to accepted SDD specs/oracles (6 built-in test cases) |
| `cp ~/agentic-dev-workflow/agent/templates/PRE_COMMIT_HOOK.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit` | Install zero-latency Git pre-commit gate for `guard-sdd-edits.mjs` and `check-flow-tests.mjs` |
| `sh agent/bin/new-contract.sh <S1\|S2> <slug> [dir]` | Scaffold a new S1 Slice or S2 Boundary contract |
| `node agent/bin/check-projects.mjs <registry.yaml>` | Audit multiple registered repositories for `AGENTS.md` and SDD conformance |
| `node agent/bin/queue.mjs <init\|enqueue\|list\|claim\|check>` | Manage persistent cross-domain handoff queue |
| `sh agent/bin/check-domains.sh <domains.tsv>` | Validate domain ownership boundaries |
| `sh agent/bin/release-preflight.sh <repo-dir>` | Run pre-release safety checks |
| `agent/bin/ax-seg --help` | Software Engineering Graph CLI (requires `npm install` in `agent/tools/seg`) |
| `node agent/tools/sdd-graph/serve.mjs --help` | Launch interactive HTML viewer for SDD flows and code modules |

---

## 5. FAQ

- **Can I start using this gradually without rewriting all docs in my existing project?**
  Yes. Start by linking `agent/rules/AGENTS.md` globally and running `ax-project-adapter` on one repo. Existing small fixes immediately benefit from Fast Path, and you only create `sdd/` contracts on new non-trivial behavior changes.
- **Why does `check-flow-tests.mjs` block tests under `internal/`?**
  Internal package unit tests couple tightly to private implementation details and make refactoring brittle. `ax-test` requires external-boundary black-box tests anchored on `FLOW` / `ACC` criteria so tests prove real user/contract behavior.
- **How do I update global rules across 5 projects safely?**
  Update your single `~/agentic-dev-workflow` clone, run `sh agent/bin/validate-skills.sh` and `node agent/bin/check-flow-tests.mjs --self-test`, and every symlinked project receives the update immediately. If a project needs a tighter constraint, add it as a delta in that project's `AGENTS.md` rather than forking global rules.
- **Why did `ax-seg` report missing dependencies?**
  All core validators in `agent/bin/` are zero-dependency Node.js/POSIX scripts. Only `agent/tools/seg/` uses `web-tree-sitter` for AST indexing—run `cd agent/tools/seg && npm install` once to enable it.

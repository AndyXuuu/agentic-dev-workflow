# Agentic Development Workflow (v2)

> **User Guide (Installation, Multi-Project Rule Sharing & Everyday Prompts)**: [`docs/USAGE.md`](docs/USAGE.md)

> This README is a non-normative overview. [`agent/rules/AGENTS.md`](agent/rules/AGENTS.md) owns global engineering gates; an explicitly invoked Skill owns its task-specific workflow. Examples here never override either source.

**A framework-agnostic Spec-Driven Development (SDD) control plane, modular Skill library, machine-checked quality gates, and engineering toolset for AI coding agents.**

Modern AI coding agents (Claude Code, Codex, Antigravity, Cursor) generate code rapidly—and just as rapidly drift from specs, break contracts, bypass security boundaries, or write self-passing internal unit tests. **`agentic-dev-workflow`** turns AI coding agents into accountable participants in a governed software delivery system, distilled from shipping production Go/Python backends, multi-service platforms, and full-stack applications.

---

## Core Design Principles

- **Governed (Dual-Track)** — Route small, localized, low-risk fixes through **Fast Path** (1 fix + 1 reproducible check + 4-line report); enforce **SDD v2** for business rules, public contracts, auth/billing/security boundaries, cross-owner work, and schema migrations.
- **Evidence-Led** — Every claim, review, and test requires reproducible command output or logs. No silent suppression, no weakened assertions, and no self-approval (`accepted` is always granted by a human/owner).
- **Black-Box FLOW Testing & Red Evidence First** — Tests derive from accepted `FLOW` / `ACC` criteria at external system boundaries (no `internal/` mocking or coverage padding), with failing pre-implementation evidence before writing production code.
- **Single Canonical Source** — Behavior lives in `L2 SPEC`; counts, coverage, and verdicts are derived by validators (`validate-sdd.mjs`, `check-flow-tests.mjs`), never duplicated by hand.
- **Progressive Context Disclosure** — Strict Skill budgets and layered reads (`READ-R0` → `R3`) prevent agents from drowning in stale docs or burning context windows.
- **Project-Independent** — Global rules and Skills carry reusable engineering discipline; each target repository keeps full authority over its own stack, owners, commands, and generated boundaries via a thin project adapter.

---

## Workflow Architecture

```text
User Request
   │
   ├── Localized, low-risk fix ──▶ Fast Path (1 fix + 1 reproducible check + 4-line report)
   │
   └── Behavior / Contract / Auth / Billing / Data / Cross-Owner
          │
          ▼
     SDD v2 Pipeline
       L0 REQ → L1 PRD (optional) → L2 SPEC (S1 Slice / S2 Boundary)
       → L3 DATA / CONTRACT / FLOW / ORACLE → L4 Implementation & Evidence
          │
          ├── Machine-Checked Gates (G0–G7): validate-sdd.mjs, check-flow-tests.mjs
          ├── Multi-Domain Handoff: queue.mjs, check-domains.sh
          └── Independent Review (A0–A2) & Traceability Graph: ax-seg, sdd-graph
```

---

## Repository Layout

All assets are organized under `agent/` so the kit stays tool-agnostic and self-contained:

```text
docs/
└── USAGE.md                      # Step-by-step installation, multi-project rule sharing & CLI guide
agent/
├── rules/
│   └── AGENTS.md                 # Global engineering constitution & per-turn hard constraints
├── docs/                         # 5 canonical control-plane & methodology documents
│   ├── CONTROL_SYSTEM.md         # Four-layer control plane model, levers & invariants
│   ├── SDD_METHOD.md             # SDD v2 lifecycle, L0–L4 artifacts & G0–G7 gates
│   ├── REVIEW_SYSTEM.md          # A0–A2 review tiers & severity taxonomy (SEV-B/M/m/N)
│   ├── REVIEW_CHECKLISTS.md      # Concrete backend, frontend, security & release checklists
│   └── coordination.md           # Cross-domain persistent queue & handoff protocol
├── skills/                       # 17 modular Skills (YAML frontmatter + references)
│   ├── catalog.tsv               # Canonical skill registry (verified by validate-skills.sh)
│   ├── lifecycle/                # ax-prd, ax-arch, ax-test, ax-dev, ax-review, ax-pipeline, ax-new
│   ├── disciplines/              # ax-backend, ax-frontend, ax-structure-review
│   └── repository/               # ax-sdd, git-workflow, ax-domains, ax-coordination, ax-release, ax-project-adapter, ax-seg
├── templates/                    # 21 L0–L4 SDD, review, domain & playbook templates
│   ├── README.md                 # Template index & usage matrix
│   ├── REQ.md, PRD.md, SDD_SLICE.md, SDD_BOUNDARY.md, SPEC_DOMAIN.md, SDD_MIGRATION.md
│   ├── DESIGN.md, DATA_MODEL.md, LOGIC_FLOW.md, ORACLE.md, TEST_PLAN.md, FLOW_COVERAGE.md, DELIVERY.md
│   └── AI_DEV_PLAYBOOK.md, DOMAIN_AGENTS.md, DOMAINS.tsv, OPEN_ISSUES.md, PRE_COMMIT_HOOK.sh, REVIEW_RECORD.md, RULE_FEEDBACK.md, PROJECT_REGISTRY.example.yaml
├── bin/                          # 10 zero-dependency CLI validators & helpers
│   ├── validate-skills.sh        # Validates skills/catalog.tsv & SKILL.md YAML frontmatter
│   ├── validate-sdd.mjs          # SDD v2 artifact, traceability & G0–G7 gate validator
│   ├── check-flow-tests.mjs      # Enforces FLOW/ACC black-box test rules (includes --self-test)
│   ├── guard-sdd-edits.mjs       # Blocks unapproved edits to accepted SDD specs/oracles at pre-commit
│   ├── new-contract.sh           # Scaffolds an S1 Slice or S2 Boundary contract from templates
│   ├── queue.mjs                 # Persistent cross-domain work queue (int statuses 0..4)
│   ├── check-domains.sh          # Verifies multi-domain ownership boundaries
│   ├── check-projects.mjs        # Checks registered repos against SDD structural conformance
│   ├── release-preflight.sh      # Pre-release verification helper
│   └── ax-seg                    # Wrapper for Software Engineering Graph (SEG)
└── tools/                        # 2 standalone engineering tools
    ├── seg/                      # Software Engineering Graph (traces REQ → ACC → TEST → Code symbols)
    └── sdd-graph/                # Interactive HTML viewer for SDD flows & code modules
```

---

## Quick Start & Self-Verification

### 1. Run Built-In Control-Plane Checks
```bash
# Verify skill registry and YAML frontmatter (17 skills)
sh agent/bin/validate-skills.sh

# Run built-in black-box FLOW test verifier self-test (10/10 cases)
node agent/bin/check-flow-tests.mjs --self-test

# Run built-in SDD accepted-spec guard self-test (6/6 cases)
node agent/bin/guard-sdd-edits.mjs --self-test
```

### 2. Scaffold & Validate an SDD Contract
```bash
# Create an S1 Slice or S2 Boundary contract from templates
sh agent/bin/new-contract.sh S1 user-login ./sdd/contracts

# Validate contract structure or a full SDD directory
node agent/bin/validate-sdd.mjs --contract ./sdd/contracts/S1-user-login.md
node agent/bin/validate-sdd.mjs --all /path/to/your-repo/sdd
```

### 3. Use the Engineering Tools
```bash
# Software Engineering Graph (requires one-time npm install for tree-sitter)
cd agent/tools/seg && npm install && cd -
agent/bin/ax-seg build /path/to/your-repo

# Interactive SDD & code-module graph visualizer
node agent/tools/sdd-graph/serve.mjs --help
```

### 4. Adopt Across Multiple Projects (Single Rule Source)
1. Clone this repository **once** (e.g., `~/agentic-dev-workflow`) and symlink [`agent/rules/AGENTS.md`](agent/rules/AGENTS.md) + `agent/skills/` into your coding agent (Claude Code, Codex, Antigravity, or Cursor).
2. In each target repository, invoke `ax-project-adapter` ([`agent/skills/repository/ax-project-adapter/SKILL.md`](agent/skills/repository/ax-project-adapter/SKILL.md)) to generate a thin, delta-only project `AGENTS.md` (stack, owners, generated boundaries, and verification commands—never duplicating global rules).
3. Track all managed repositories in a local registry copied from `agent/templates/PROJECT_REGISTRY.example.yaml` and audit conformance in one command with `node agent/bin/check-projects.mjs <registry.yaml>`.

See the complete step-by-step walkthrough and copy-paste prompts in [`docs/USAGE.md`](docs/USAGE.md).

---

## What Changed in v2 (Migration from v1)

If you used an earlier v1 checkout of this repository, note the following intentional changes:

- **Host-Agnostic Layout (`agent/`)**: Replaced Codex-specific `profiles/`, `agents/openai.yaml` metadata, and `~/.codex/` install scripts (`bin/install.sh`, `apply-global-agent.sh`, `uninstall.sh`) with a clean, portable `agent/` layout usable across Claude Code, Codex, Antigravity, and Cursor.
- **Full English Primary Language**: Translated all rules, methodology docs, 21 templates, and 17 modular Skills into English for universal adoption.
- **Upgraded to SDD v2 + Machine Validators**: Added `validate-sdd.mjs`, `check-flow-tests.mjs`, `ax-test` (black-box FLOW testing), `ax-domains`, `ax-coordination`, `ax-release`, `ax-new`, `ax-seg`, and `sdd-graph`.
- **Retired Legacy/Org-Specific Pieces**: Removed the deprecated `scaffolds/admin-dashboard` (`ax-project-bootstrap`), org-specific external tracker integrations, and `agent-workflow-measurement`.

---

## Related

- **[vibe-to-prod-checklist](https://github.com/AndyXuuu/vibe-to-prod-checklist)** — 12-Point Security & Production Readiness Checklist for AI-Built Apps (Lovable, Bolt.new, Claude, Cursor, Replit).

---

## Author & License

Maintained by **Andy Xu** — 15+ year full-stack & backend architect (Go, Python, PostgreSQL, AI systems).

Licensed under the **Apache License, Version 2.0**. See [`LICENSE`](LICENSE) for full terms. Third-party dependencies retain their own licenses.

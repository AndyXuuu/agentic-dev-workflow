# agentic-dev-workflow

> **Spec-Driven Development (SDD) Control Plane, Modular Agent Skills, Quality Gates & Engineering Tools for AI Coding Agents.**

Modern AI coding agents (Claude Code, Codex, Antigravity, Cursor) are extraordinary at generating code quickly — and notoriously prone to drifting specs, breaking contracts, leaking security boundaries, or writing self-passing unit tests in real production repositories.

**`agentic-dev-workflow` (v2)** is a framework-agnostic engineering control plane distilled from shipping production Go/Python distributed backends, multi-service platforms, and full-stack applications with AI coding agents.

---

## Architecture & Core Philosophy

```text
User Request
   │
   ├── Small / localized / low-risk fix ──▶ Fast Path (1 fix + 1 reproducible check + 4-line report)
   │
   └── Behavior / Contract / Auth / Billing / Data / Cross-Owner
          │
          ▼
     SDD v2 Pipeline (L0 REQ → L1 PRD → L2 SPEC → L3 DATA/CONTRACT/FLOW/ORACLE → L4 Code & Evidence)
          │
          ├── G0–G7 Machine-Checked Gates (validate-sdd.mjs, check-flow-tests.mjs)
          ├── Black-Box FLOW Tests + Red Evidence First (no internal mocking / coverage padding)
          └── Independent Review (A0–A2) + Software Engineering Graph (ax-seg)
```

1. **Fast Path vs. SDD Dual-Track**:
   - **Fast Path** eliminates bureaucracy for localized bugfixes and low-risk edits.
   - **SDD** enforces single-source behavior specs (`L2 SPEC`) for business rules, public contracts, permissions, billing, security boundaries, and schema migrations.
2. **No Self-Approval**:
   - AI agents author drafts and verifiable evidence; humans/owners grant `accepted`.
3. **Black-Box FLOW Testing & Red Evidence First**:
   - Every test maps to an accepted `FLOW` or `ACC` criterion at external system boundaries — with failing pre-implementation evidence before writing production code.
4. **Progressive Context Disclosure**:
   - Strict skill budgets and layered reading (`READ-R0` → `R3`) keep agents fast, focused, and free of context bloat.

---

## Repository Layout

```text
agent/
├── rules/
│   └── AGENTS.md              # Global engineering constitution & dual-track gates
├── docs/
│   ├── CONTROL_SYSTEM.md      # Four-layer control plane model & invariants
│   ├── SDD_METHOD.md          # SDD v2 lifecycle, L0–L4 artifacts & G0–G7 gates
│   ├── REVIEW_SYSTEM.md       # A0–A2 review tiers & severity taxonomy (SEV-B/M/m/N)
│   ├── REVIEW_CHECKLISTS.md   # Concrete engineering, security & release checklists
│   └── coordination.md        # Multi-domain persistent queue & handoff protocol
├── skills/                    # 18 modular Skills (YAML frontmatter + references)
│   ├── catalog.tsv            # Canonical skill index
│   ├── lifecycle/             # ax-prd, ax-sdd, ax-arch, ax-test, ax-dev, ax-review, ax-pipeline, ax-new
│   ├── disciplines/           # ax-backend, ax-frontend, ax-structure-review
│   └── repository/            # git-workflow, ax-domains, ax-coordination, ax-release, ax-project-adapter, ax-project-bootstrap, ax-seg
├── templates/                 # 21 L0–L4 SDD, review, domain & playbook templates
├── bin/                       # Zero-dependency CLI validators & helpers
│   ├── validate-sdd.mjs       # SDD v2 artifact, traceability & G0–G7 gate validator
│   ├── validate-skills.sh     # Skill catalog & YAML frontmatter structural validator
│   ├── check-flow-tests.mjs   # FLOW-based black-box test verifier
│   ├── check-domains.sh       # Multi-domain boundary checker
│   ├── check-projects.mjs     # Registered project structural conformance checker
│   ├── new-contract.sh        # Scaffold a new S1/S2 contract slice
│   ├── queue.mjs              # Persistent cross-domain task handoff queue
│   ├── release-preflight.sh   # Pre-release safety check
│   ├── ax-seg                 # Software Engineering Graph (SEG) CLI wrapper
│   └── ax-radar               # Daily developer & SaaS intelligence radar CLI wrapper
└── tools/
    ├── seg/                   # Software Engineering Graph (REQ → ACC → TEST → Code symbols)
    ├── sdd-graph/             # Interactive HTML visualizer for SDD flows & code modules
    └── daily-radar/           # Zero-dependency Node.js CLI fetching 30 public tech/SaaS/demand feeds
```

---

## Quick Start

### 1. Validate the Skill Catalog
```bash
sh agent/bin/validate-skills.sh
```

### 2. Validate SDD Artifacts in a Target Repository
```bash
node agent/bin/validate-sdd.mjs --all /path/to/your-repo/sdd
```

### 3. Build a Software Engineering Graph (`ax-seg`)
```bash
cd agent/tools/seg && npm install
agent/bin/ax-seg build /path/to/your-repo
```

### 4. Run the Zero-Dependency Daily Dev & Demand Radar (`ax-radar`)
```bash
# Fetch & deduplicate 30 public feeds (HN, GitHub, TrustMRR, Product Hunt, App Store, Reddit, Freelancer)
agent/bin/ax-radar --fetch-only
```

### 5. Adopt in Your Own Repository
1. Install or copy `agent/rules/AGENTS.md` as your global agent instruction baseline.
2. Load the relevant modular skills from `agent/skills/` (such as `ax-sdd`, `ax-backend`, `ax-test`, `git-workflow`).
3. Use `agent/skills/repository/ax-project-adapter/SKILL.md` to generate a minimal, stack-specific project `AGENTS.md` capturing only local differences (stack, owners, generated boundaries, and verification commands).

---

## Related

- **[vibe-to-prod-checklist](https://github.com/AndyXuuu/vibe-to-prod-checklist)** — 12-Point Security & Production Readiness Checklist for AI-Built Apps (Lovable, Bolt.new, Claude, Cursor, Replit).

---

## Author

Built by **Andy Xu** — 15+ year full-stack & backend architect (Go, Python, PostgreSQL, AI systems).

## License

[MIT](LICENSE)

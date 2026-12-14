# ax-seg — Software Engineering Graph (POC v0.1)

Materializes **SDD specs + source code** into a local SQLite graph so an agent can retrieve the full engineering chain (`REQ → ACC → TST → Module → File → Symbol → Evidence`) in a single query instead of grepping and reading files one by one. **The graph is a derived index, not the source of truth**; always verify conclusions against source files and commands.

## Quick Start

```bash
# 1. Index (run inside the project session; writes to <repo>/.seg/, which must be gitignored)
node <brain>/agent/tools/seg/seg.mjs index --repo <project> [--sdd <project>/sdd]

# Or via the registered CLI
ax-seg index --repo <project>

# 2. Query
ax-seg explain REQ-ADMIN-001          # Direct 1-hop upstream/downstream of a node
ax-seg trace REQ-ADMIN-001            # Requirement/criterion chain (neighborhood with evidence, modules & files)
ax-seg impact commerce-data --depth 3 # Blast radius (ignores heuristic edges by default)
ax-seg impact 'SYM:apps/api/internal/apiresponse/response.go#Write'
ax-seg next [domain]                  # Remaining gaps to delivery (ACCs missing TST/evidence, open UNITs)
ax-seg ready <ACC-ID>                 # Delivery readiness check for one criterion (TST/evidence/level)
ax-seg orphans                        # CAPs without ACC, ACCs without TST/evidence, unmapped files, etc.
ax-seg search analytics
ax-seg stats
ax-seg stale                          # Compare against git HEAD to flag stale indexes
```

Default database path is `<repo>/.seg/seg.sqlite`; override with `--db`.

## Coverage (POC)

| Layer | Source | Status |
|---|---|---|
| Requirements / Capabilities | `REQ-*` / `CAP-*` in specs | Nodes + heuristically derived edges |
| Domains / Modules | `sdd/index/{domains,modules}.json`, `domains/*/domain.json` | Complete (including `depends_on`, `modules`) |
| Criteria / Tests | `ORACLE-*` / `ACC-*` / `TST-*` / `TEST-*` headings plus `Protects` / `Evidence` | Complete (supports both legacy layout and v0.5 slices) |
| Evidence | `Evidence:` lines and backticked commands | Nodes + `evidenced_by` |
| Delivery / Contracts / Manifests | `delivery/*.json` (units/evidence), `delivery/*.md`, `contracts/*.md`, `manifest.json` | 244 UNITs / 566 evidence records / 1,402 path-evidence edges |
| Code | Go / TS / TSX / JS (tree-sitter WASM) | Symbols, packages, imports, calls, components, routes |

## Data Model

```
nodes: id, kind, layer, name, path, line, owner, status, attrs(JSON)
edges: src, kind, dst, confidence(exact|resolved|heuristic), evidence
meta:  head_sha, built_at, repo, sdd, version
FTS5:  nodes_fts(name, path)
```

- Semantic-layer edges: `contains / depends_on / derives / verifies / covered_by / evidenced_by / protects / references / implemented_by`
- Code-layer edges: `calls / imports / renders / routes_to / tests / contains`

## Accuracy & Known Limitations (POC)

- **Go method calls** support receiver type inference for parameters and local variables (`svc.DailyRevenueFacts()` → `Service.DailyRevenueFacts`); not yet supported: dynamic dispatch on interface variables (matched by interface method name and tagged `heuristic`), chained struct fields (`h.svc.Method()`), and instantiated generic methods.
- **TS** supports relative imports, `tsconfig` path aliases, and same-file/named imports; re-exports, dynamic imports, and namespace imports are not yet handled.
- `ACC→FILE` edges under `implemented_by` are heuristic (inferred from `Evidence` command directories); `impact` ignores `heuristic` edges by default.
- Identical symbol names (e.g., multiple `NewService` definitions) resolve to the highest-degree node; prefer full IDs or file paths.
- `trace` returns a **neighborhood**, not a single linear chain: it expands two hops by default (pass `--deep` to include sibling requirements); `ORACLE-` and `ACC-` IDs for the same criterion are interchangeable.
- IDs referenced in specs without definitions (e.g., `ORACLE-ADMIN-FE-NAV`) create `placeholder` nodes to prevent broken links without counting as defined.
- `ready` relies on the ACC `Evidence level` field; legacy acceptance docs that omit it report `unknown` (never falsely reporting ready).
- Both legacy layout (v0.4 compatibility) and v0.5 (`slices`/`specs`) are supported, though `CAP` derivation edges remain heuristic.

## Benchmarks (Representative Mid-Size Multi-Domain Repo: 808 Tracked / 705 Code Files)

```
index: 4.9–5.4s      nodes 7047   edges 21886   db 14MB
calls: 5555 (exact 1476 / resolved 3808 / heuristic 271)
Method calls: resolved via param/var/:= receiver type inference (258 methods with call edges)
Queries: explain 0.11s / impact 0.17s

A/B spot checks (same question):
- REQ-ADMIN-001 chain: trace output 1.8KB (~450 tokens), 1 call;
  rg baseline matched 9 files / 8,149 lines (multiple file reads needed to reconstruct the chain).
- Symbol callers: explain 'SYM:...response.go#Write' returned 55 callers in one call (~1KB);
  rg returned only 6 candidate files requiring manual reads.
- Blast radius: impact commerce-data ~8.9KB, 0.17s, grouped by scope/impact.
```

## A/B Evaluation (Live Subagent, Read-Only Query: `REQ-ADMIN-001` Chain)

| Metric | Baseline (`rg`/`read` only) | Graph `trace` | Graph `dossier` (Recommended) |
|---|---|---|---|
| Tool calls | 12 (hit cap) | 10–12 | **3** (1 `dossier` + 2 `read`) |
| Files / lines read | 4 / ~580 lines | 4 / 272–810 lines | 2 / **~134 lines** |
| Answer characters | 2,650 | 1,150–2,100 | 1,150 |
| Extra findings | Evidence path drift | Drift + placeholder criterion | Drift + `unknown` evidence level |

Takeaway: a single `dossier` call returns criteria, tests, evidence commands, modules, evidence files, and gaps—cutting tool calls by **75%** and lines read by **77%** compared to baseline. Use `trace` when exploring neighborhood topology; default to `dossier` for direct chain lookups.

## Effectiveness Verification (2026-11-13)

### Chain Accuracy (5 REQs Cross-Checked Independently Against Source Docs)

| Metric | Result |
|---|---|
| ACC recall (acceptance `Protects` lines vs. `dossier`) | **9/9 = 100%** |
| TST recall (test-flow `Protects` blocks vs. `dossier`) | **9/9 = 100%** (pre-fix DRAMA was 0/2: matched `Protects:` only, missing bare `Protects REQ-X and …`) |
| Evidence file existence (delivery-ledger path evidence) | 29/29 exist; `dossier` flags missing paths as `[missing: stale evidence path]` |

### Multi-Turn A/B (3 Questions in One Subagent: Chain → Guard Location → Semantic Change Impact)

| Metric | Baseline `rg`/`read` | Graph Track |
|---|---|---|
| Tool calls | **9** | 18 (including 27 `ax-seg` subcommands) |
| Files / lines read | 5 / ~530 | 3 / **~133 (-75%)** |
| Answer characters | 3,020 | 2,150 |
| Quality delta | Finer citations; caught doc drift | Accurate chain/guard lookup; **previously cited a stale evidence path as live** → fixed by adding `[missing]` tag |

Takeaway: `dossier` excels at chain, blast-radius, and guard-location queries (-75% lines read), while deciding *what semantic change to make* still requires reading L2 directly—the graph locates, never replaces, source documents.

## Roadmap

- `M2` (Done): Go receiver type inference, interface `implements`, TS path aliases, `--changed` delta detection
- `M3`: Gate/review/issue nodes → `next` / `ready` ("what evidence is missing, what to do next")
- `M4`: Benchmarks (`rg` baseline vs. graph), Skill integration, optional MCP tools

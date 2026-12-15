---
name: ax-seg
description: Software Engineering Graph (SEG) queries for indexed repositories to retrieve Requirement → Criteria → Test → Evidence → Module → File → Symbol engineering chains. Use when locating impacted modules/symbols before modifying code or specs or checking delivery readiness; treat strictly as a derived localization index rather than a source of truth and always verify against source docs and command outputs.
---

# Software Engineering Graph Queries (`ax-seg`)

Combines SDD specifications and source code into a local graph so a single query replaces repeated `grep` and file-by-file reading. The graph is a **derived index**, not a source of truth.

## When to Use / Not Use
Use for: requirement chain tracing, pre-change impact analysis on contracts/modules, pre-delivery readiness checks, locating where a criterion's evidence or implementation lives, and detecting repository orphans.
Do not use when: the graph has not been built yet (run `ax-seg index` first), the graph is stale (check `stale` / run `index --changed`), or exact semantic judgment is required (go back to the raw L2 spec and source code).

## Commands
```bash
ax-seg index --repo <project> [--sdd <project>/sdd]   # Build graph (defaults to <project>/.seg/seg.sqlite)
ax-seg index --repo <project> --changed                # Sub-second skip if unchanged; rebuild if changed
ax-seg stale                                           # Compare against git HEAD + working tree; flag staleness
ax-seg dossier <REQ|ACC|TST>                           # Preferred: single call for full chain + evidence files + gaps
ax-seg trace <REQ|ACC|TST> [--deep]                    # REQ -> criteria -> test -> evidence -> module -> file (default 2 hops)
#      ORACLE-<DOMAIN>-NNN and ACC-<DOMAIN>-NNN refer to the same criterion and are interchangeable
ax-seg explain <ID|name>                               # One-hop upstream/downstream (with confidence)
ax-seg impact <module|file|symbol> [--all]             # Blast radius (omits heuristic edges by default)
ax-seg next [domain]                                   # What is still missing for delivery
ax-seg ready <ACC-ID>                                  # Whether a single criterion is ready to ship
ax-seg orphans                                         # Orphans: CAP without ACC, ACC without TST/evidence, file without module
```
When symbol names collide, qualify with the full ID: `SYM:<repo-relative-path>#<name>`.

## Usage Discipline
1. Run `stale` first and rebuild if outdated; always cite `node ID / file:line` when referencing graph results so conclusions can be checked against source files.
2. `confidence`: `exact` and `resolved` edges may be used directly; `heuristic` edges are leads only—verify against source files or note the caveat before passing `--all`.
3. Use the graph strictly for localization; **acceptance, `accepted` status, and evidence levels** remain governed by L2 specs and actual command outputs, never the graph alone. If an evidence entry is flagged `[missing: stale evidence path]`, documentation has drifted behind implementation and cannot be cited as current truth.
4. Generate graph data inside the target project repository (`.seg/` must be gitignored); never index external projects inside `brain`.

## Workflow Integration
- Use `trace` before G2 to scope requirements; `impact` before G3/G5 to assess blast radius; `next`/`ready` at G6 for evidence self-checks.
- Report conclusions to the user as "conclusion + evidence locations + unverified items"—never dump raw graph output.

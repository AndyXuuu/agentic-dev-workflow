# sdd-graph — SDD + Code Graph H5

Generates two interactive HTML5 navigation graphs from a project's `sdd/` artifacts and `ax-seg` code index:

```text
SDD Graph:  REQ → Domain → Flow → S2
Code Graph: Module → Module
            Module → Package → File → Symbol → Call
```

Graphs are derived navigation aids, not sources of truth; always verify conclusions against source docs, code, and commands.

## Usage

```bash
# 1. SDD Graph
node <brain>/agent/tools/sdd-graph/build.mjs \
  --repo <project> \
  --out /tmp/hb-sdd-graph

# 2. Code Graph data (requires SEG DB first)
node <brain>/agent/tools/seg/seg.mjs index \
  --repo <project> \
  --db /tmp/hb-seg.sqlite
node <brain>/agent/tools/sdd-graph/export-codegraph.mjs \
  --repo <project> \
  --db /tmp/hb-seg.sqlite \
  --out /tmp/hb-sdd-graph

# 3. Local server
node <brain>/agent/tools/sdd-graph/serve.mjs /tmp/hb-sdd-graph 4180
# http://127.0.0.1:4180/
```

## Pages

| Page | Contents |
|---|---|
| `index.html` | SDD: Domain, Flow, S2, REQ (no longer renders Interface/Module) |
| `flows.html` | FLOW directory |
| `flow.html?flow=FLOW-...` | Single-flow step/data/S2 diagram |
| `system.html` | Domain—S2—Domain topology |
| `code.html` | Module → Module dependencies, Module inspector panel, linked Flows |
| `code-module.html?module=user-rpc` | Package → File → Symbol → Call |
| `code-module.html?module=user-rpc&file=...` | Call graph for a specific file |

## Code Module Interactions

- Left sidebar: `Package / File` tree;
- Top toolbar: `Calls` / `Imports`, `Outgoing` / `Incoming` / `Both`, `Connected only`, `Package` / `File` / `Symbol` zoom level, `Matrix`, `Reset`;
- Selecting a symbol shows its `callers`/`callees` and lets you set path start/end nodes;
- URL preserves `module` / `package` / `file` / filter state;
- The full `Module → Module` graph remains on `code.html`; the detail page does not duplicate a simplified strip.

## SDD Graph Interactions

- Overview: domain cards;
- Domain view: left-side REQ, Domain, Flow, and S2; click any node to open its document;
- Deep links: `?domain=admin&node=REQ-ADMIN-001`, `?flow=FLOW-...`;
- Top navigation link ("Code Graph") switches to the Code Graph.

## Known Boundaries

- The SDD graph no longer includes Interface/Contract nodes; contracts are shown in the Module panel of the Code Graph.
- The Code Graph never renders all 75k nodes at once; data is sharded per module into `code/<module>.json`.
- File call graphs cap rendered sources/targets at 20 by default; the right-side symbol list preserves the full file and the header shows truncation counts.
- Module names come from the project's `sdd/index/modules.json`; switching frameworks requires updating the module table only, not the HTML5 app.
- Call edges come from SEG `calls`; cross-module targets are annotated with `dstModule`.
- Complex MDX or custom components are not guaranteed to render.

## Follow-Ups

See `ISSUES.md`; items are tracked and closed in `P0`/`P1`/`P2` order.

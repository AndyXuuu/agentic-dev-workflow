# Code Graph Issue Tracker

> Status: `[ ]` open / `[~]` in progress / `[x]` done / `[-]` deferred<br>
> Rule: modify one ID at a time; attach acceptance evidence upon completion to prevent missed or duplicate edits.
> Scope: `code.html`, `code-module.html`, `export-codegraph.mjs`, and corresponding exported data.

## Confirmed Decisions (Do Not Regress)

- [x] Retire circular Package layout; use layered column layout.
- [x] Do not draw a simplified `Module→Module` strip on the Code Module detail page; keep full module dependencies exclusively on `code.html`.
- [x] Never render all 75k nodes in Code Graph at once; shard by module and drill down on demand.

## Completion Log

- `CG-01`: Left tree + right graph; deep-link restoration for files.
- `CG-02/03/04`: `Calls` / `Imports`, `Outgoing`/`Incoming`/`Both`, connected-only (`1-hop`).
- `CG-05`: Symbol panel shows callers/callees; supports setting path start/end to highlight routes.
- `CG-06`: Package layers capped at two columns per tier; edge counts; empty state.
- `CG-07`: `module`/`package`/`file`/`edge`/`imports`/`dir`/`connected`/`zoom`/`matrix` persisted in URL; breadcrumbs.
- `CG-08`: Graph header displays `showing/total` and truncation indicator; panel retains full symbol list.
- `CG-09`: Package Matrix view with per-cell call counts.
- `CG-10`: Cross-module edges styled with `edge-bundle` / cross noise reduction (lightweight bundling).
- `CG-11`: `Package`/`File`/`Symbol` semantic zoom level selector.
- `CG-12`: `code.html?module=` highlights current module + `1-hop` neighbors and dims others.
- `CG-13`: `README.md` synced to current SDD/Code Graph architecture.
- `CG-14`: Call-graph target column shifts inward so it stays visible when the right panel is open.

Representative screenshots:
`/tmp/sdd-code-final-file.png`, `/tmp/sdd-code-focus.png`, `/tmp/sdd-code-matrix.png`.

## Execution Order

1. P0: `CG-01` File tree + graph
2. P0: `CG-02` Connected-only / 1-hop focus
3. P0: `CG-03` Calls/imports edge filtering
4. P0: `CG-04` Outgoing/incoming + incoming calls export
5. P1: `CG-05` Callers/callees and shortest path
6. P1: `CG-06` Package/File layout and empty state
7. P1: `CG-07` Deep links + breadcrumbs
8. P1: `CG-08` Large-file truncation indicator
9. P2: `CG-09` Matrix view
10. P2: `CG-10` Cross-module edge bundling
11. P2: `CG-11` Semantic zoom / aggregation
12. P2: `CG-12` Module graph focus on active module

---

## P0

### [x] CG-01 Left Tree + Right Graph

**Problem**: The Module detail page only rendered a graph with no persistent file tree; selecting a file lost context, and sparse Package graphs left large empty space on the left, hindering navigation.

**Goal**:
- Switch `code-module.html` to a left `Package / File` tree + right graph layout;
- Expand the active module by default; selecting a package highlights its node; selecting a file renders its file call graph directly;
- Preserve tree expansion state across graph redraws.

**Acceptance**:
- Opening `user-rpc` lets you browse any file under `internal/logic` in the left tree;
- Selecting a file renders its call graph on the right while keeping the file selected in the tree;
- Refreshing the URL (with `file`) restores the selection.

**Evidence**: `/tmp/sdd-code-tree-file.png`; `code-module.html?module=user-rpc&file=app/rpc/user/internal/logic/approveaffiliatepartnerapplicationadminlogic.go` auto-expands and highlights the file in the left tree.

### [x] CG-02 Connected-Only / 1-Hop Focus

**Problem**: Unrelated edges remained fully visible when a node was selected; in dense file call graphs, target relationships were drowned out by noise.

**Goal**:
- Highlight only 1-hop edges and neighbors by default when a node is selected, dimming everything else;
- Provide a "Connected only" toggle;
- Restore the full graph on deselection.

**Acceptance**:
- Clicking a symbol highlights only its callers/callees;
- Toggling off restores all edges;
- Selection survives graph redraws.

### [x] CG-03 Calls/Imports Edge Filtering

**Problem**: Package graphs mixed `calls` and `imports` with no way to distinguish them; file graphs lacked edge-type toggles.

**Goal**:
- Add `Calls` / `Imports` checkboxes above the graph;
- Enable `Calls` only by default;
- Match legend colors to edge colors and persist filter state in the URL.

**Acceptance**:
- Unchecking `Calls` hides call edges while keeping imports;
- Unchecking both displays an explicit empty state instead of a blank canvas;
- Filter state persists across page reloads.

### [x] CG-04 Outgoing/Incoming + Incoming Calls Export

**Problem**: `D.calls` previously exported only outgoing calls whose source resided in the active module; file graphs had no incoming calls and could not answer "who calls me?"

**Goal**:
- Export `incoming` calls (target inside the active module/file) in the exporter;
- Add `Outgoing` / `Incoming` / `Both` switcher to file graphs;
- Show both outgoing and incoming by default with distinct colors.

**Acceptance**:
- Functions invoked by other modules display their callers;
- Switching to `Outgoing` hides callers;
- No duplicate call edges are exported.

---

## P1

### [x] CG-05 Callers / Callees / Shortest Path

**Problem**: Users could inspect immediate edges only and could not answer "who calls this function?", "how does A reach B?", or "who breaks if I change this module?"

**Goal**:
- Display callers/callees lists for the selected symbol;
- Support shortest-path lookup `A→B` (BFS up to N hops);
- Display `dependents` (reverse dependencies) at the module level.

**Acceptance**:
- Any symbol lists direct callers and callees;
- Selecting two endpoints highlights a connecting path;
- Disconnected endpoints show a clear empty state.

### [x] CG-06 Package/File Layout & Empty State

**Problem**: Layered layout stacked many independent packages into a tall left column, leaving empty canvas space; single edges were hard to notice; no empty-state explanation existed.

**Goal**:
- Sort nodes within layered columns by directory/dependency to avoid overly tall columns;
- Render edge counts;
- Show "No cross-package calls in this module" with a file-list link when there are zero edges.

**Acceptance**:
- `user-rpc`'s 14 packages no longer stack in a single vertical column;
- Edge counts are visible when edges exist;
- Zero-edge modules show a meaningful empty state instead of blank space.

### [x] CG-07 Deep Links + Breadcrumbs

**Problem**: Only `?module=` and `?file=` were supported; package selection was absent from URLs, symbols could not be shared directly, and pages lacked clear breadcrumbs.

**Goal**:
- Support `module` / `package` / `file` / `symbol` / `edgeType` / `direction` in the URL;
- Render breadcrumbs: `Code Graph / module / package / file`;
- Restore state properly on browser Back navigation.

**Acceptance**:
- Copying and opening a URL restores package/file/symbol selection;
- Every breadcrumb segment is clickable;
- Browser Back never lands on a blank view.

### [x] CG-08 Large-File Truncation Indicator

**Problem**: File graphs render at most 20 sources/targets with no indication of hidden items; long symbol lists lacked truncation notices.

**Goal**:
- Display `showing X / Y` in the graph header;
- Show `+N more` when truncated, with a toggle between "Calls only" and "All";
- Keep the complete symbol list in the inspector panel.

**Acceptance**:
- Large files clearly report truncated counts;
- Nodes are never dropped silently;
- Users can still inspect the full symbol list.

---

## P2

### [x] CG-09 Matrix View

**Problem**: Dense call graphs still produce crossing lines in node-link layouts.

**Goal**: Provide a sortable matrix heatmap for the active package/file, switchable with node-link view.

**Acceptance**: Users can switch to matrix view on a selected module; cells show call counts; clicking a cell highlights both endpoints.

### [x] CG-10 Cross-Module Edge Bundling

**Problem**: High volumes of cross-module calls create cluttered edges spanning the entire canvas.

**Goal**: Bundle cross-module edges along curved paths grouped by shared ancestor or target module while keeping intra-module edges direct.

**Acceptance**: Visual clutter from cross-module edges drops via bundling; hovering still distinguishes individual edges.

### [x] CG-11 Semantic Zoom / Aggregation

**Problem**: Zooming out left overcrowded labels; package/file granularity did not adapt to zoom level.

**Goal**: Drive `package only` / `package+file` / `file+symbol` visibility from zoom level, with expandable aggregate nodes.

**Acceptance**: Zooming out collapses to packages; zooming in reveals files and symbols progressively; state is restorable.

### [x] CG-12 Module Graph Focus on Active Module

**Problem**: `code.html?module=` displayed all 27 modules equally and relied on the right panel for location, leaving heavy cross-domain edge noise.

**Goal**: When `?module=` is set, highlight the active module and its 1-hop dependencies/dependents while dimming all others; provide a "Show all" control.

**Acceptance**: Entering from a module detail page clearly highlights the active module; one click restores the full graph without degrading full-graph mode.

### [x] CG-13 README Drift vs. Actual H5

**Problem**: `agent/tools/sdd-graph/README.md` still documented `REQ → Domain → Logic Flow → Interface`, Interface nodes, and multi-column layouts, whereas the live app had moved to `Domain → Flow → S2` for SDD, moved Interfaces to Code Graph, and removed legacy domain swimlanes.

**Goal**: Keep `README.md` strictly factual; remove obsolete Interface/column descriptions; document Code Graph and `code-module.html` entry points.

**Acceptance**:
- `README.md` no longer references removed Interface nodes;
- Code Graph entry points, Module detail views, and file deep links are documented;
- Matches the "Confirmed Decisions" section in `ISSUES.md`.

### [x] CG-14 Call Graph Clipped When Right Panel Opens

**Problem**: Opening the right inspector panel in `code-module.html` pushed the file call graph's target column (e.g., `hashAffiliateLoginCode`) outside the visible canvas, clipping edges at the panel boundary.

**Goal**: Adapt graph layout to actual visible canvas width, or shift the target column inward when the panel opens so both source and target nodes stay visible.

**Acceptance**:
- Target nodes remain fully visible with the panel open;
- Layout does not regress when the panel is closed;
- Narrowing the viewport causes no horizontal clipping.

---

## References

- [CodeSee Overview](https://www.techtarget.com/it-infrastructure/news/252524399/CodeSee-brings-code-mapping-tool-to-enterprise-developers?vgnextfmt=print)
- [Sourcegraph Precise Code Navigation](https://sourcegraph.com/docs/code-navigation/precise-code-navigation)
- [GitHub Code Navigation](https://docs.github.com/en/repositories/working-with-files/using-files/navigating-code-on-github)
- [GitHub Dependency Graph](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/secure-your-dependencies/explore-dependencies)
- [Code Graph Visualization Best Practices](https://github.com/bobmatnyc/mcp-vector-search/blob/75bb6adedae038032ee6cd02de66f68b152e5ee5/docs/research/code-graph-visualization-best-practices-2025-12-05.md)

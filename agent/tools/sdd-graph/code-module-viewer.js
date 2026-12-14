/**
 * Code Module 详情（code-module.html）
 *
 * 数据：code/<module>.json（export-codegraph.mjs 生成）
 *   module / moduleDeps / dependents
 *   packages[]: { path, files[{ path, name, symbols[] }] }
 *   edges[]   : package→package（imports/calls 聚合，count）
 *   calls[]   : 出向 symbol calls（src 在当前 module）
 *   incoming[]: 入向 symbol calls（dst 在当前 module）
 *   fileEdges[]: file→file（imports/calls 聚合）
 *
 * 视图：
 *   - package: 分层 package 图 + Matrix
 *   - file   : 左树选中文件后的 symbol call graph
 *   - symbol : 与 file 相同，保留层级语义
 *
 * 状态 S：
 *   pkg/file/zoom/filter/dir/only/matrix/focus/pathFrom/pathTo/pathIds
 *   URL 会同步这些状态，刷新可恢复。
 */
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mod = new URLSearchParams(location.search).get('module');
  if (!mod) { $('modStat').textContent = '缺少 ?module='; return; }
  const panel = $('modPanel');
  let D = null;
  // 当前视图状态；所有 URL 参数都映射到这里。
  const S = {
    pkg: null, file: null, zoom: 'package', calls: true, imports: false,
    dir: 'both', only: true, matrix: false, focus: null,
    pathFrom: null, pathTo: null, pathIds: null
  };

  $('modStat').textContent = `loading ${mod}…`;
  fetch(`code/${encodeURIComponent(mod)}.json`, { cache: 'no-store' })
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data) => { D = data; $('modStat').textContent = `${D.module.id} · ${D.module.domain} · ${D.packages.length} packages · ${D.packages.reduce((n, p) => n + p.files.length, 0)} files · ${D.calls.length} calls`; renderTree(); bind(); restoreURL(); })
    .catch((e) => { $('modStat').textContent = `加载失败：${e.message}`; });

  panel.addEventListener('click', (e) => {
    if (e.target.id === 'modClose') panel.classList.remove('open');
    if (e.target.id === 'modBack') { if (S.pkg) showPackage(S.pkg); else renderPackages(); }
    if (e.target.id === 'pathStart' && S.focus) { S.pathFrom = S.focus; S.pathTo = null; S.pathIds = null; selectSymbolById(S.focus); }
    if (e.target.id === 'pathClear') { S.pathFrom = null; S.pathTo = null; S.pathIds = null; if (S.focus) selectSymbolById(S.focus); }
    if (e.target.id === 'pathHere' && S.pathFrom && S.focus) { S.pathTo = S.focus; S.pathIds = findPath(S.pathFrom, S.pathTo); draw(); }
  });

  /** 绑定顶部过滤器；每个控件改动后同步 URL 并重绘。 */
  function bind() {
    $('cbCalls').addEventListener('change', (e) => { S.calls = e.target.checked; setURL(); draw(); });
    $('cbImports').addEventListener('change', (e) => { S.imports = e.target.checked; setURL(); draw(); });
    $('dirSelect').addEventListener('change', (e) => { S.dir = e.target.value; setURL(); draw(); });
    $('cbOnly').addEventListener('change', (e) => { S.only = e.target.checked; setURL(); draw(); });
    $('zoomSelect').addEventListener('change', (e) => { S.zoom = e.target.value; if (S.zoom === 'package') S.file = null; setURL(); draw(); });
    $('matrixBtn').addEventListener('click', () => { S.matrix = !S.matrix; $('matrixBtn').textContent = S.matrix ? 'Matrix ✓' : 'Matrix'; setURL(); draw(); });
    $('resetBtn').addEventListener('click', () => { S.pkg = null; S.file = null; S.zoom = 'package'; S.calls = true; S.imports = false; S.dir = 'both'; S.only = true; S.matrix = false; S.focus = null; S.pathFrom = null; S.pathTo = null; S.pathIds = null; sync(); setURL(); renderTree(); draw(); });
  }
  function sync() {
    $('cbCalls').checked = S.calls; $('cbImports').checked = S.imports;
    $('dirSelect').value = S.dir; $('cbOnly').checked = S.only; $('zoomSelect').value = S.zoom;
    $('matrixBtn').textContent = S.matrix ? 'Matrix ✓' : 'Matrix';
  }
  /** 从 URL 恢复 module/package/file/过滤/视图状态。 */
  function restoreURL() {
    const p = new URLSearchParams(location.search);
    S.calls = p.get('calls') !== '0'; S.imports = p.get('imports') === '1';
    S.dir = ['both', 'out', 'in'].includes(p.get('dir')) ? p.get('dir') : 'both';
    S.only = p.get('connected') !== '0'; S.zoom = ['package', 'file', 'symbol'].includes(p.get('zoom')) ? p.get('zoom') : 'package';
    S.matrix = p.get('matrix') === '1';
    const fq = p.get('file'), pq = p.get('package');
    const file = fq && D.packages.flatMap((x) => x.files).find((x) => x.path === fq);
    const pkg = pq && D.packages.find((x) => x.path === pq);
    sync();
    if (file) showFile(file, false);
    else if (pkg) showPackage(pkg, false);
    else { draw(); }
    const gl = $('modGraphLink'); if (gl) gl.href = `code.html?module=${encodeURIComponent(D.module.id)}`;
  }
  /** 把当前状态写回 URL；使用 replaceState，避免每个点击都新增历史。 */
  function setURL() {
    const p = new URLSearchParams();
    p.set('module', D.module.id);
    if (S.file) p.set('file', S.file.path);
    else if (S.pkg) p.set('package', S.pkg.path);
    if (S.zoom !== 'package') p.set('zoom', S.zoom);
    if (!S.calls) p.set('calls', '0');
    if (S.imports) p.set('imports', '1');
    if (S.dir !== 'both') p.set('dir', S.dir);
    if (!S.only) p.set('connected', '0');
    if (S.matrix) p.set('matrix', '1');
    history.replaceState(null, '', `?${p.toString()}`);
  }
  function cssEscape(v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'); }
  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    return el;
  }
  function clear(svg) { while (svg.firstChild) svg.removeChild(svg.firstChild); }
  function markerDefs(svg, id) {
    const defs = svgEl('defs');
    const marker = svgEl('marker', { id, markerWidth: '7', markerHeight: '7', refX: '6', refY: '3.5', orient: 'auto' });
    marker.appendChild(svgEl('path', { d: 'M0,0 L7,3.5 L0,7 z', fill: '#64748b' }));
    defs.appendChild(marker); svg.appendChild(defs);
  }
  function edge(a, b, kind, bundle, path, isPath) {
    const p = svgEl('path', {
      d: path || `M${a.x},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x},${b.y}`,
      class: `pkg-edge ${kind === 'imports' ? 'pkg-import' : kind === 'in' ? 'pkg-in' : 'pkg-call'}${bundle ? ' edge-bundle' : ''}${isPath ? ' path-edge' : ''}`,
      'marker-end': 'url(#pkgArrow)'
    });
    $('modSvg').appendChild(p);
  }

  function breadcrumb() {
    const b = $('modBreadcrumb');
    let html = `<a href="code.html">Code Graph</a> / <a href="code-module.html?module=${encodeURIComponent(D.module.id)}">${esc(D.module.id)}</a>`;
    if (S.pkg) html += ` / <a href="code-module.html?module=${encodeURIComponent(D.module.id)}&package=${encodeURIComponent(S.pkg.path)}">${esc(S.pkg.path.replace(/^app\/(rpc|api)\//, ''))}</a>`;
    if (S.file) html += ` / <span>${esc(S.file.name)}</span>`;
    b.innerHTML = html;
    b.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => {
      const href = a.getAttribute('href');
      if (href === 'code.html') return;
      e.preventDefault();
      if (href.includes('package=')) { const p = D.packages.find((x) => x.path === decodeURIComponent(href.split('package=')[1])); if (p) showPackage(p); }
      else { S.pkg = null; S.file = null; S.zoom = 'package'; setURL(); draw(); }
    }));
  }

  /** 左侧 Package/File 树；只负责导航，不参与图布局。 */
  function renderTree() {
    const tree = $('modTree');
    tree.innerHTML = `<div class="tree-head">${esc(D.module.id)} · ${D.packages.reduce((n, p) => n + p.files.length, 0)} files</div>` + D.packages.map((p) => `<details class="tree-pkg" data-package="${esc(p.path)}"><summary title="${esc(p.path)}">${esc(p.path.replace(/^app\/(rpc|api)\//, ''))}</summary>${p.files.map((f) => `<button class="tree-file" data-file="${esc(f.path)}" title="${esc(f.path)}">${esc(f.name)}</button>`).join('')}</details>`).join('');
    tree.onclick = (e) => {
      const f = e.target.closest('button[data-file]');
      if (f) { const file = D.packages.flatMap((x) => x.files).find((x) => x.path === f.dataset.file); if (file) showFile(file); e.stopPropagation(); return; }
      const summary = e.target.closest('summary[data-package]');
      if (summary) { const p = D.packages.find((x) => x.path === summary.parentElement.dataset.package); if (p) showPackage(p); }
    };
    markTree();
  }
  function markTree() {
    document.querySelectorAll('.code-tree .active').forEach((x) => x.classList.remove('active'));
    if (S.file) {
      const b = document.querySelector(`.code-tree button[data-file="${cssEscape(S.file.path)}"]`);
      if (b) { b.classList.add('active'); const d = b.closest('details'); if (d) d.open = true; }
    } else if (S.pkg) {
      const d = document.querySelector(`.code-tree details[data-package="${cssEscape(S.pkg.path)}"]`);
      if (d) d.classList.add('active');
    }
  }

  function pkgEdges() { return D.edges.filter((e) => (e.kind === 'calls' && S.calls) || (e.kind === 'imports' && S.imports)); }

  /** 进入 package 视图（不选中具体文件）。 */
  function showPackage(p, update = true) {
    S.pkg = p; S.file = null; S.zoom = 'package'; S.matrix = false; S.focus = null; S.pathFrom = null; S.pathTo = null; S.pathIds = null;
    markTree(); breadcrumb(); sync(); if (update) setURL(); draw(); showPackagePanel(p);
  }
  /** 进入文件视图：左树高亮 + 右侧 call graph。 */
  function showFile(f, update = true) {
    S.file = f; S.pkg = D.packages.find((p) => p.files.includes(f)) || S.pkg; S.zoom = 'file'; S.matrix = false; S.focus = null; S.pathFrom = null; S.pathTo = null; S.pathIds = null;
    markTree(); breadcrumb(); sync(); if (update) setURL(); draw(); showFilePanel(f);
  }
  function draw() {
    breadcrumb();
    if (S.matrix) renderMatrix();
    else if (S.file && S.zoom !== 'package') renderCallGraph(S.file);
    else renderPackages();
  }

  /** Package 分层布局：按 depends_on/calls 计算 rank，每层最多两列，避免环形重叠。 */
  function renderPackages() {
    const svg = $('modSvg'); clear(svg);
    const edges = pkgEdges();
    const paths = D.packages.map((p) => p.path);
    const layer = new Map(paths.map((p) => [p, 0]));
    for (let i = 0; i < D.packages.length; i++) {
      for (const e of edges) {
        if (!layer.has(e.src) || !layer.has(e.dst)) continue;
        layer.set(e.dst, Math.max(layer.get(e.dst), Math.min(layer.get(e.src) + 1, D.packages.length - 1)));
      }
    }
    const grouped = new Map();
    for (const p of paths) { const l = layer.get(p); if (!grouped.has(l)) grouped.set(l, []); grouped.get(l).push(p); }
    const maxLayer = Math.max(...grouped.keys(), 0);
    const layerW = 660, rowH = 58, left = 70, top = 80;
    const rows = Math.max(...[...grouped.values()].map((a) => Math.ceil(a.length / 2)), 1);
    const W = Math.max(1200, left + (maxLayer + 1) * layerW + 300);
    const H = Math.max(560, top + rows * rowH + 40);
    const pos = new Map();
    for (const [l, ps] of grouped) ps.sort().forEach((p, i) => pos.set(p, { x: left + l * layerW + (i % 2) * 330, y: top + Math.floor(i / 2) * rowH }));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.style.height = H + 'px';
    markerDefs(svg, 'pkgArrow');
    if (!edges.length) {
      const t = svgEl('text', { x: '40', y: '40', class: 'code-domain-label' });
      t.textContent = S.calls || S.imports ? '当前 module 没有匹配的 package 边；点 package 查看文件。' : 'Calls/Imports 都关闭：没有可显示的边。';
      svg.appendChild(t);
    }
    for (const e of edges) {
      const a = pos.get(e.src), b = pos.get(e.dst); if (!a || !b) continue;
      edge({ x: a.x + 300, y: a.y + 16 }, { x: b.x, y: b.y + 16 }, e.kind, false, null);
      if (e.count > 1) {
        const t = svgEl('text', { x: String((a.x + 300 + b.x) / 2), y: String((a.y + b.y) / 2 + 12), class: 'edge-count' });
        t.textContent = String(e.count); svg.appendChild(t);
      }
    }
    for (const p of D.packages) {
      const q = pos.get(p.path);
      const g = svgEl('g', { class: 'pkg-node', transform: `translate(${q.x},${q.y})`, tabindex: '0', role: 'button' });
      g.appendChild(svgEl('rect', { width: 300, height: 32, rx: 8 }));
      const t = svgEl('text', { x: '9', y: '21' }); t.textContent = p.path.replace(/^app\/(rpc|api)\//, '').slice(-40); g.appendChild(t);
      const tt = svgEl('title'); tt.textContent = `${p.path}\n${p.files.length} files, ${p.symbols} symbols`; g.appendChild(tt);
      g.addEventListener('click', () => showPackage(p));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPackage(p); } });
      svg.appendChild(g);
    }
  }

  /** Package 邻接矩阵：密集调用时比 node-link 更易看模式；cell 显示聚合 count。 */
  function renderMatrix() {
    const svg = $('modSvg'); clear(svg);
    const ps = [...D.packages].map((p) => p.path).sort();
    const n = ps.length, cell = 44, left = 300, top = 70;
    const W = left + n * cell + 50, H = top + n * cell + 50;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.style.height = H + 'px';
    const counts = new Map();
    for (const e of pkgEdges()) counts.set(e.src + '\u0000' + e.dst, (counts.get(e.src + '\u0000' + e.dst) || 0) + e.count);
    const short = (p) => p.replace(/^app\/(rpc|api)\//, '').slice(-24);
    ps.forEach((p, i) => {
      const t = svgEl('text', { x: String(left - 8), y: String(top + i * cell + 26), 'text-anchor': 'end', class: 'matrix-label' }); t.textContent = short(p); svg.appendChild(t);
      const h = svgEl('text', { x: String(left + i * cell + 24), y: String(top - 10), class: 'matrix-label', transform: `rotate(-55 ${left + i * cell + 24} ${top - 10})` }); h.textContent = short(p); svg.appendChild(h);
    });
    ps.forEach((sp, i) => ps.forEach((dp, j) => {
      const c = counts.get(sp + '\u0000' + dp) || 0;
      const g = svgEl('g', { class: 'matrix-cell', transform: `translate(${left + j * cell},${top + i * cell})` });
      g.appendChild(svgEl('rect', { width: cell - 2, height: cell - 2, fill: c ? '#bfdbfe' : '#f8fafc', stroke: '#e2e8f0' }));
      if (c) { const t = svgEl('text', { x: '8', y: '27' }); t.textContent = String(c); g.appendChild(t); }
      const tt = svgEl('title'); tt.textContent = `${sp} → ${dp}: ${c}`; g.appendChild(tt);
      if (c) g.addEventListener('click', () => { const p = D.packages.find((x) => x.path === sp); if (p) showPackage(p); });
      svg.appendChild(g);
    }));
    const t = svgEl('text', { x: '20', y: '28', class: 'code-domain-label' }); t.textContent = 'Package matrix · row → column'; svg.appendChild(t);
  }

  function symbolMap(f) { const m = new Map(); for (const s of f.symbols) m.set(s.id, { ...s, file: f.path, role: 'current' }); return m; }

  /**
   * 文件调用图：callers ← current file symbols → callees。
   * dir 控制入向/出向；only+focus 只保留 1-hop；imports 以顶部虚线表示。
   */
  function renderCallGraph(f) {
    if (S.zoom === 'package') { renderPackages(); return; }
    const svg = $('modSvg'); clear(svg);
    const outAll = S.calls ? D.calls.filter((c) => c.srcFile === f.path) : [];
    const inAll = S.calls ? D.incoming.filter((c) => c.dstFile === f.path) : [];
    const out = S.dir === 'in' ? [] : outAll;
    const inc = S.dir === 'out' ? [] : inAll;
    const syms = symbolMap(f);
    const nodes = new Map();
    const add = (id, name, role, line, file, module) => { if (!nodes.has(id)) nodes.set(id, { id, name, role, line, file, module }); return nodes.get(id); };
    for (const s of f.symbols) add(s.id, s.name, 'current', s.line, f.path, D.module.id);
    for (const c of inc) {
      if (c.srcFile === f.path) continue;
      add(c.src, c.srcName, 'caller', c.line, c.srcFile, c.srcModule);
    }
    for (const c of out) {
      if (c.dstFile === f.path) continue;
      add(c.dst, c.dstName, 'callee', 0, c.dstFile, c.dstModule);
    }
    const edgeList = [];
    for (const c of inc) {
      const a = nodes.get(c.src), b = nodes.get(c.dst) || add(c.dst, c.dstName, 'current', c.line, f.path, D.module.id);
      if (a && b) edgeList.push({ a, b, kind: 'in' });
    }
    for (const c of out) {
      const a = nodes.get(c.src) || add(c.src, c.srcName, 'current', c.line, f.path, D.module.id), b = nodes.get(c.dst);
      if (a && b) edgeList.push({ a, b, kind: 'out' });
    }
    const focus = S.focus;
    const shownEdges = S.only && focus ? edgeList.filter((e) => e.a.id === focus || e.b.id === focus) : edgeList;
    const importEdges = S.imports ? (D.fileEdges || []).filter((e) => e.kind === 'imports' && (e.src === f.path || e.dst === f.path)) : [];
    const impTargets = [...new Set(importEdges.map((e) => e.src === f.path ? e.dst : e.src))].filter((p) => p !== f.path);
    const hasImports = importEdges.length > 0;
    const W = 900, top = hasImports ? 170 : 80, rowH = 38;
    const H = Math.max(560, top + Math.max(nodes.size, 1) * rowH + 40);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('height', H); svg.style.height = H + 'px';
    markerDefs(svg, 'pkgArrow');
    const title = svgEl('text', { x: '40', y: '32', class: 'code-domain-label' });
    const outShown = out.length, inShown = inc.length;
    const trunc = outAll.length > out.length || inAll.length > inc.length;
    title.textContent = `${f.path} · ${S.dir === 'in' ? 'incoming' : S.dir === 'out' ? 'outgoing' : 'outgoing + incoming'} calls · showing ${outShown + inShown}/${outAll.length + inAll.length}${trunc ? ' (truncated)' : ''}`;
    svg.appendChild(title);

    // imports strip (dashed) from a file anchor
    if (hasImports) {
      const anchor = { x: 40, y: 55, w: 260, h: 28 };
      drawBox(svg, anchor, `imports · ${f.name}`, 'file-anchor', () => {});
      impTargets.slice(0, 8).forEach((p, i) => {
        const b = { x: 650, y: 55 + i * 34, w: 430, h: 26 };
        drawBox(svg, b, p.split('/').slice(-2).join('/'), 'file-import', () => { const t = f; void t; });
        edge({ x: anchor.x + anchor.w, y: anchor.y + 14 }, { x: b.x, y: b.y + 13 }, 'imports', false, `M${anchor.x + anchor.w},${anchor.y + 14} C${anchor.x + anchor.w + 80},${anchor.y + 14} ${b.x - 80},${b.y + 13} ${b.x},${b.y + 13}`);
      });
    }

    // columns: callers / current / callees
    const hasCallers = inc.some((c) => c.srcFile !== f.path);
    const hasCallees = out.some((c) => c.dstFile !== f.path);
    const colX = hasCallers && hasCallees ? { caller: 20, current: 330, callee: 620 } : hasCallers ? { caller: 60, current: 520, callee: 0 } : hasCallees ? { caller: 0, current: 100, callee: 600 } : { current: 320 };
    const roles = { caller: [], current: [], callee: [] };
    for (const n of nodes.values()) roles[n.role].push(n);
    for (const r of ['caller', 'current', 'callee']) {
      roles[r].sort((a, b) => a.name.localeCompare(b.name));
      roles[r].slice(0, 20).forEach((n, i) => {
        n.x = (colX[r] ?? 350); n.y = top + i * rowH;
        drawSymbolNode(svg, n, r === 'caller' ? 'caller' : r === 'callee' ? 'callee' : 'current', shownEdges, focus);
      });
    }
    const pathSet = new Set(S.pathIds || []);
    for (const e of shownEdges) {
      const a = e.a, b = e.b;
      if (a.x == null || b.x == null) continue;
      const onPath = S.pathIds && pathSet.has(a.id) && pathSet.has(b.id);
      edge({ x: a.x + 260, y: a.y + 14 }, { x: b.x, y: b.y + 14 }, e.kind, !!(a.module && b.module && a.module !== b.module), null, onPath);
    }
    if (!out.length && !inc.length) {
      const t = svgEl('text', { x: '40', y: String(top + 20), class: 'code-domain-label' });
      t.textContent = !S.calls && S.imports ? '该文件没有 imports 边（SEG 当前只对 TS/JS 记录 file imports）。' : S.calls ? '该文件没有匹配方向的 call；可切换方向或打开 imports。' : 'Calls 已关闭。';
      svg.appendChild(t);
    }
    if (S.focus) {
      const t = svgEl('text', { x: '40', y: String(H - 16), class: 'code-domain-label' });
      t.textContent = `focus: ${nodes.get(S.focus)?.name || S.focus}${S.only ? ' · 只看 1-hop' : ''}`;
      svg.appendChild(t);
    }
  }

  function drawBox(svg, b, label, cls, onClick) {
    const g = svgEl('g', { class: `sym-node ${cls}`, transform: `translate(${b.x},${b.y})` });
    g.appendChild(svgEl('rect', { width: b.w, height: b.h, rx: 6 }));
    const t = svgEl('text', { x: '8', y: String(b.h - 9) }); t.textContent = String(label).slice(0, 64); g.appendChild(t);
    const tt = svgEl('title'); tt.textContent = label; g.appendChild(tt);
    g.addEventListener('click', onClick); svg.appendChild(g);
  }
  function drawSymbolNode(svg, n, role, edges, focus) {
    const w = 260, h = 28;
    const connected = new Set([focus]);
    for (const e of edges || []) { connected.add(e.a.id); connected.add(e.b.id); }
    const dim = focus && S.only && !connected.has(n.id);
    const g = svgEl('g', { class: `sym-node ${role}${n.id === focus ? ' focus' : ''}${dim ? ' dim' : ''}`, transform: `translate(${n.x},${n.y})`, tabindex: '0', role: 'button' });
    g.appendChild(svgEl('rect', { width: w, height: h, rx: 6 }));
    const t = svgEl('text', { x: '8', y: '19' }); t.textContent = String(n.name).slice(0, 38); g.appendChild(t);
    const tt = svgEl('title'); tt.textContent = `${n.name}\n${n.sig || ''}\n${n.doc || '（无 doc comment）'}\n${n.file || ''}${n.module ? '\nmodule: ' + n.module : ''}`; g.appendChild(tt);
    g.addEventListener('click', () => selectSymbolById(n.id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectSymbolById(n.id); } });
    svg.appendChild(g);
  }

  /**
   * 选中 symbol：显示 callers/callees；支持设置路径起点。
   * 路径搜索使用 D.calls 的有向边，BFS 输出 symbol id 序列。
   */
  function selectSymbolById(id) {
    const n = findNode(id); if (!n) return;
    S.focus = id; if (S.only) { /* keep focus filter */ }
    let pathMsg = '';
    if (S.pathFrom && S.pathFrom !== id) {
      S.pathTo = id; S.pathIds = findPath(S.pathFrom, S.pathTo);
      pathMsg = S.pathIds ? `路径：${S.pathIds.map((x) => findNode(x)?.name || x).join(' → ')}` : '两点之间没有有向调用路径。';
    }
    const ins = D.incoming.filter((c) => c.dst === id).slice(0, 12);
    const outs = D.calls.filter((c) => c.src === id).slice(0, 12);
    const list = (arr, dir) => arr.length ? arr.map((c) => `<div class="kv"><span>${dir === 'in' ? esc(c.srcModule || '') : esc(c.dstModule || '')}</span><b>${esc(dir === 'in' ? c.srcName : c.dstName)}</b></div>`).join('') : '<div class="muted">—</div>';
    panel.classList.add('open');
    panel.innerHTML = `<div class="panel-head"><div><div class="panel-kind">SYMBOL · ${esc(n.role)}</div><h2>${esc(n.name)}</h2></div><button id="modClose" class="icon">×</button></div>
      <div class="panel-meta"><div class="kv"><span>file</span><b>${esc(n.file || '—')}</b></div><div class="kv"><span>module</span><b>${esc(n.module || '—')}</b></div>${n.receiver ? `<div class="kv"><span>receiver</span><b>${esc(n.receiver)}</b></div>` : ''}<div class="kv"><span>line</span><b>${n.line || '—'}</b></div></div>
      ${n.sig ? `<div class="sym-sig"><code>${esc(n.sig)}</code></div>` : ''}
      ${n.doc ? `<div class="sym-doc">${esc(n.doc)}</div>` : '<div class="sym-doc muted">无 doc comment（显示签名）</div>'}
      <div class="panel-docs"><div class="panel-label">Callers（${ins.length}）</div>${list(ins, 'in')}<div class="panel-label" style="margin-top:10px">Callees（${outs.length}）</div>${list(outs, 'out')}</div>
      <div class="panel-actions"><button class="doc-btn" id="pathStart">设为路径起点</button>${S.pathFrom ? `<button class="doc-btn" id="pathHere">以 ${esc(findNode(S.pathFrom)?.name || S.pathFrom)} 为起点连到这里</button>` : ''}<button class="doc-btn" id="pathClear">清除路径</button>${pathMsg ? `<div class="code-note" style="margin-top:8px">${esc(pathMsg)}</div>` : ''}</div>`;
    draw();
  }
  function findNode(id) {
    for (const p of D.packages) for (const f of p.files) { const s = f.symbols.find((x) => x.id === id); if (s) return { ...s, file: f.path, role: 'current', module: D.module.id }; }
    for (const c of D.calls) { if (c.src === id) return { id, name: c.srcName, file: c.srcFile, module: c.srcModule, role: 'current', doc: c.srcDoc || '', sig: c.srcSig || '' }; if (c.dst === id) return { id, name: c.dstName, file: c.dstFile, module: c.dstModule, role: 'callee', doc: c.dstDoc || '', sig: c.dstSig || '' }; }
    for (const c of D.incoming) { if (c.src === id) return { id, name: c.srcName, file: c.srcFile, module: c.srcModule, role: 'caller', doc: c.srcDoc || '', sig: c.srcSig || '' }; if (c.dst === id) return { id, name: c.dstName, file: c.dstFile, module: c.dstModule, role: 'current', doc: c.dstDoc || '', sig: c.dstSig || '' }; }
    return null;
  }
  /** 有向调用图上的 BFS；只用于 UI 高亮，不改变数据。 */
  function findPath(from, to) {
    if (!from || !to) return null;
    const adj = new Map();
    for (const c of D.calls) { if (!adj.has(c.src)) adj.set(c.src, []); adj.get(c.src).push(c.dst); }
    const q = [[from]], seen = new Set([from]);
    while (q.length) {
      const path = q.shift(), last = path[path.length - 1];
      if (last === to) return path;
      for (const nxt of adj.get(last) || []) { if (seen.has(nxt)) continue; seen.add(nxt); q.push([...path, nxt]); }
    }
    return null;
  }

  function showPackagePanel(p) {
    panel.classList.add('open');
    panel.innerHTML = `<div class="panel-head"><div><div class="panel-kind">PACKAGE</div><h2>${esc(p.path)}</h2></div><button id="modClose" class="icon">×</button></div><div class="panel-docs"><div class="panel-label">Files（${p.files.length}）· 点文件看调用图</div>${p.files.map((f) => `<button class="doc-btn" data-file="${esc(f.path)}"><span>${esc(f.name)}</span><code>${f.symbols.length} symbols</code></button>`).join('')}</div>`;
    panel.querySelectorAll('button[data-file]').forEach((b) => b.addEventListener('click', () => { const f = p.files.find((x) => x.path === b.dataset.file); if (f) showFile(f); }));
  }
  function showFilePanel(f) {
    panel.classList.add('open');
    const groups = new Map();
    for (const s of f.symbols) {
      const key = s.receiver || (['TYPE', 'CLASS', 'INTERFACE'].includes(s.kind) ? s.name : 'Functions');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    const grouped = [...groups.entries()].sort((a, b) => (a[0] === 'Functions' ? 1 : b[0] === 'Functions' ? -1 : a[0].localeCompare(b[0]))).map(([key, syms]) => `<details class="sym-group" open><summary>${esc(key)} <code>${syms.length}</code></summary>${syms.map((s) => `<button class="doc-btn sym-row" data-symbol="${esc(s.id)}" title="${esc(s.doc || '无 doc comment')}"><span>${esc(s.name)}</span><code>${esc(s.kind)}:${s.line}</code>${s.doc ? `<small>${esc(s.doc.slice(0, 90))}</small>` : `<small class="muted">无 doc comment</small>`}${s.sig ? `<small class="sym-sig-row">${esc(s.sig.slice(0, 120))}</small>` : ''}</button>`).join('')}</details>`).join('');
    panel.innerHTML = `<div class="panel-head"><div><div class="panel-kind">FILE</div><h2>${esc(f.name)}</h2></div><button id="modClose" class="icon">×</button></div><div class="panel-meta"><div class="kv"><span>path</span><b>${esc(f.path)}</b></div><div class="kv"><span>symbols</span><b>${f.symbols.length}</b></div><div class="kv"><span>documented</span><b>${f.symbols.filter((s) => s.doc).length} / ${f.symbols.length}</b></div></div><div class="panel-docs"><button class="doc-btn" id="modBack">← 返回 packages</button><div class="panel-label" style="margin-top:10px">Symbols · 按 receiver / type 分组</div>${grouped || '<div class="muted">无 symbol</div>'}</div>`;
    panel.querySelectorAll('button[data-symbol]').forEach((b) => b.addEventListener('click', () => selectSymbolById(b.dataset.symbol)));
  }
})();

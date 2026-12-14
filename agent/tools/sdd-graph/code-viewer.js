/**
 * Code Graph 总览（code.html）
 *
 * 数据来源：
 *   - window.CODE_GRAPH: module / module depends_on / file count（export-codegraph.mjs 导出）
 *   - window.SDD_GRAPH : flow / primaryModule / usesModules（SDD H5 导出）
 *
 * 交互：
 *   - 点 module 直接进入 code-module.html?module=<id>
 *   - ?module=<id> 时只聚焦当前 module + 直接依赖/被依赖，其余节点 dim
 *   - ?domain=<domain> 时只显示该 domain + 直接依赖
 */
(function () {
  const G = window.CODE_GRAPH;
  if (!G) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = new Map(G.modules.map((m) => [m.id, m]));
  const SDD = window.SDD_GRAPH || { flows: [] };
  const domains = [...new Set(G.modules.map((m) => m.domain))].sort();
  const panel = $('codePanel');
  const colors = ['#dbeafe','#dcfce7','#fef3c7','#ede9fe','#ffedd5','#fee2e2','#ccfbf1','#e0e7ff','#fae8ff','#ecfccb','#cffafe','#fef9c3','#f1f5f9','#ffe4e6'];
  const domainColor = new Map(domains.map((d, i) => [d, colors[i % colors.length]]));
  let selected = null;

  for (const d of domains) {
    const o = document.createElement('option'); o.value = d; o.textContent = d; $('codeDomain').appendChild(o);
  }
  $('codeDomain').addEventListener('change', () => render($('codeDomain').value));
  $('codePanel').addEventListener('click', (e) => { if (e.target.id === 'codeClose') closePanel(); });

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    return el;
  }
  /** 画一条 module 依赖曲线；dim/cross 只影响样式，不改变数据。 */
  function addEdge(a, b, dashed, dim, cross) {
    const p = svgEl('path', { d: `M${a.x},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x},${b.y}`, class: 'code-edge' + (dashed ? ' code-edge-dep' : '') + (dim ? ' dim' : '') + (cross ? ' code-edge-cross' : '') });
    $('codeSvg').appendChild(p);
  }
  /** 画 module 节点；点击进入 module 详情，而不是只开右侧面板。 */
  function makeNode(m, x, y, w, h, domain, dim) {
    const g = svgEl('g', { class: 'code-node' + (dim ? ' dim' : ''), transform: `translate(${x},${y})`, tabindex: '0', role: 'button' });
    g.appendChild(svgEl('rect', { width: w, height: h, rx: '7', fill: domainColor.get(domain) || '#f1f5f9', stroke: '#94a3b8' }));
    const t = svgEl('text', { x: '9', y: h / 2 + 4 });
    t.textContent = m.name.length > 26 ? m.name.slice(0, 25) + '…' : m.name;
    g.appendChild(t);
    const tt = svgEl('title'); tt.textContent = `${m.name} · ${m.domain} · ${m.files} files · 点击进入 module 详情`; g.appendChild(tt);
    g.addEventListener('click', () => { location.href = `code-module.html?module=${encodeURIComponent(m.name)}`; });
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); location.href = `code-module.html?module=${encodeURIComponent(m.name)}`; } });
    $('codeSvg').appendChild(g);
  }

  /**
   * 渲染 module 依赖图。
   * domain 非空时只取该 domain 的 module + 其直接依赖；
   * ?module= 存在时计算 focusSet（当前 + 直接依赖 + 被依赖），用于 dim 非相关节点。
   */
  function render(domain) {
    const svg = $('codeSvg');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const cols = 4, cellW = 360, cellH = 250, left = 50, top = 80;
    const focusName = new URLSearchParams(location.search).get('module');
    const focusId = focusName ? G.modules.find((m) => m.name === focusName)?.id : null;
    const focusSet = focusId ? new Set([focusId]) : null;
    if (focusId) {
      const fm = G.modules.find((m) => m.id === focusId);
      for (const dep of fm.depends_on) focusSet.add(dep);
      for (const m of G.modules) if (m.depends_on.includes(focusId)) focusSet.add(m.id);
    }
    const included = new Set();
    if (!domain) {
      G.modules.forEach((m) => included.add(m.id));
    } else {
      for (const m of G.modules.filter((x) => x.domain === domain)) {
        included.add(m.id);
        for (const dep of m.depends_on) included.add(dep);
      }
    }
    const visible = G.modules.filter((m) => included.has(m.id));
    const groups = domains.filter((d) => visible.some((m) => m.domain === d));
    const pos = new Map();
    groups.forEach((d, i) => {
      const gx = left + (i % cols) * cellW, gy = top + Math.floor(i / cols) * cellH;
      const mods = visible.filter((m) => m.domain === d);
      mods.forEach((m, j) => {
        const x = gx + 60, y = gy + 34 + j * 38;
        pos.set(m.id, { x, y, w: 210, h: 30 });
      });
    });
    const W = Math.max(1500, cols * cellW + 80);
    const H = Math.max(700, top + Math.ceil(groups.length / cols) * cellH + 60);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('height', H);
    svg.style.height = H + 'px';
    // group labels
    groups.forEach((d, i) => {
      const gx = left + (i % cols) * cellW, gy = top + Math.floor(i / cols) * cellH;
      const t = svgEl('text', { x: String(gx + 12), y: String(gy + 18), class: 'code-domain-label' });
      t.textContent = `${d} · ${visible.filter((m) => m.domain === d).length} module`;
      svg.appendChild(t);
    });
    // edges first
    for (const m of visible) {
      const a = pos.get(m.id);
      if (!a) continue;
      for (const dep of m.depends_on) {
        const b = pos.get(dep);
        if (!b) continue;
        if (focusSet && (!focusSet.has(m.id) || !focusSet.has(dep))) continue;
        const depM = byId.get(dep);
        addEdge({ x: a.x + a.w, y: a.y + a.h / 2 }, { x: b.x, y: b.y + b.h / 2 }, false, focusSet && !focusSet.has(m.id), depM && depM.domain !== m.domain);
      }
    }
    for (const m of visible) {
      const p = pos.get(m.id);
      if (p) makeNode(m, p.x, p.y, p.w, p.h, m.domain, focusSet && !focusSet.has(m.id));
    }
    const focusNote = focusId ? ` · focus ${focusName} + 1-hop` : '';
    $('codeStat').textContent = domain ? `${domain} + direct deps · ${visible.length} / ${G.meta.counts.modules} module · ${G.meta.counts.edges} total depends_on${focusNote}` : `all domains · ${G.meta.counts.modules} module · ${G.meta.counts.edges} depends_on${focusNote}${G.meta.head ? ' · HEAD ' + G.meta.head.slice(0, 10) : ''}`;
  }

  /** 打开 module 信息面板；节点点击走 code-module.html，不经过这里。 */
  function selectModule(m) {
    selected = m;
    const deps = m.depends_on.map((id) => byId.get(id)?.name).filter(Boolean).join(', ') || '—';
    const contracts = m.source_contracts.join(', ') || '—';
    const paths = m.paths.join(', ') || '—';
    panel.classList.add('open');
    const related = (SDD.flows || []).filter((f) => f.primaryModule === m.name || (f.usesModules || []).includes(m.name));
    const flowLinks = related.map((f) => `<a class="doc-btn" href="index.html?flow=${encodeURIComponent(f.id)}"><span>${esc(f.id)}</span><code>${esc(f.title)}</code></a>`).join('');
    panel.innerHTML = `<div class="panel-head"><div><div class="panel-kind">MODULE · ${esc(m.domain)}</div><h2>${esc(m.name)}</h2></div><button id="codeClose" class="icon">×</button></div>
      <div class="panel-meta"><div class="kv"><span>files</span><b>${m.files}</b></div><div class="kv"><span>paths</span><b>${esc(paths)}</b></div><div class="kv"><span>contracts</span><b>${esc(contracts)}</b></div><div class="kv"><span>depends_on</span><b>${esc(deps)}</b></div><div class="kv"><span>owner</span><b>${esc(m.owner || '—')}</b></div></div>
      <div class="panel-docs"><a class="doc-btn" href="code-module.html?module=${encodeURIComponent(m.name)}"><span>查看文件 / 符号</span><code>package → file → symbol</code></a><div class="panel-label" style="margin-top:10px">关联 Flow（${related.length}）</div>${flowLinks || '<div class="muted">无关联 flow</div>'}<div class="panel-label" style="margin-top:10px">模块边界</div><div class="code-note">${esc(m.boundary || m.purpose || '—')}</div></div>`;
  }
  function closePanel() { panel.classList.remove('open'); }
  const params = new URLSearchParams(location.search);
  const qd = params.get('domain');
  if (qd && domains.includes(qd)) { $('codeDomain').value = qd; render(qd); } else render('');
  const qm = params.get('module');
  if (qm) { const m = G.modules.find((x) => x.name === qm); if (m) selectModule(m); }
})();

/**
 * SDD 图（index.html）
 *
 * 数据：graph.js 中的 window.SDD_GRAPH（build.mjs 生成）。
 * 视图：总览 / 单个 domain；domain 内为 REQ → Domain → Flow → S2。
 * 约束：只做导航，不内嵌规范原文；文档仍从 docs/ 读取。
 */
(function () {
  const G = window.SDD_GRAPH;
  if (!G) return;
  const byId = new Map(G.nodes.map((n) => [n.id, n]));
  const state = { domain: null, q: '', showUses: false };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const typeName = { req: '需求', domain: '领域', flow: '逻辑流', interface: '接口', s2: '跨域合同' };
  const truncate = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

  const panel = $('panel');
  const frame = $('panelFrame');

  function init() {
    const select = $('domainSelect');
    for (const d of G.domains) {
      const o = document.createElement('option');
      o.value = d.id;
      o.textContent = d.label + ' · ' + d.id;
      select.appendChild(o);
    }
    select.addEventListener('change', () => selectDomain(select.value));
    $('backOverview').addEventListener('click', overview);
    $('flowClose').addEventListener('click', closeFlowOverlay);
    if ($('showUses')) $('showUses').addEventListener('change', (e) => { state.showUses = e.target.checked; if (state.domain) renderDomain(state.domain); });
    $('search').addEventListener('input', (e) => {
      state.q = e.target.value.trim().toLowerCase();
      if (state.domain) renderDomain(state.domain);
    });
    $('domainsCount').textContent = G.domains.length;
    $('reqsCount').textContent = G.meta.counts.reqs;
    $('nodesCount').textContent = G.meta.counts.nodes;
    $('flowCount').textContent = (G.coverage && G.coverage.modeled) || (G.flows ? G.flows.length : 0);
    const hash = location.hash.replace(/^#/, '');
    const params = new URLSearchParams(location.search);
    const nodeParam = params.get('node');
    if (params.get('domain') && G.domains.some((d) => d.id === params.get('domain'))) selectDomain(params.get('domain'));
    else if (hash && G.domains.some((d) => d.id === hash)) selectDomain(hash);
    else overview();
    if (nodeParam && byId.has(nodeParam)) {
      const n = byId.get(nodeParam);
      if (!state.domain) selectDomain((n.domains || [])[0] || G.domains[0].id);
      selectNode(nodeParam);
    }
    const flowParam = params.get('flow');
    if (flowParam && G.flows) {
      const f = G.flows.find((x) => x.id === flowParam);
      if (f) { selectDomain(f.domain); openFlowOverlay(f.id); }
    }
  }

  function overview() {
    state.domain = null;
    const dc = $('domainCode'); if (dc) dc.hidden = true;
    $('domainSelect').value = '';
    $('overview').hidden = false;
    $('graphWrap').hidden = true;
    panel.classList.remove('open');
    $('stat').textContent = '点击领域卡片进入';
    const box = $('overview');
    box.innerHTML = '';
    for (const d of G.domains) {
      const card = document.createElement('button');
      card.className = 'domain-card';
      card.innerHTML = `<div class="domain-card-top"><span class="domain-name">${esc(d.label)}</span><span class="badge">${esc(d.id)}</span></div>
        <div class="domain-purpose">${esc(d.purpose || '')}</div>
        <div class="domain-metrics"><span>${d.reqs} REQ</span><span>${d.flows || 0} flow</span><span>${esc(d.role || '')}</span></div>`;
      card.addEventListener('click', () => selectDomain(d.id));
      box.appendChild(card);
    }
    if (G.s2 && G.s2.length) {
      const sec = document.createElement('div');
      sec.className = 's2-section';
      sec.innerHTML = '<h3>跨域 S2 · 点击进入参与域</h3>';
      for (const s of G.s2) {
        const card = document.createElement('div');
        card.className = 's2-card';
        const parts = (s.participants || []).join(' / ') || '—';
        const doc = (s.docLinks || [])[0];
        card.innerHTML = `<div class="s2-title"><span class="badge">${esc(s.id)}</span><b>${esc(s.primary)} → ${esc(parts)}</b></div>
          <div class="s2-nav">${[s.primary, ...(s.participants || [])].filter(Boolean).map((d) => `<button class="mini" data-domain="${esc(d)}">进入 ${esc(d)}</button>`).join('')}${doc ? `<a class="mini" href="${esc(doc.href)}" target="_blank" rel="noopener">打开合同</a>` : ''}</div>`;
        card.querySelectorAll('button[data-domain]').forEach((b) => b.addEventListener('click', () => selectDomain(b.dataset.domain)));
        sec.appendChild(card);
      }
      box.appendChild(sec);
    }
  }

  function selectDomain(id) {
    if (!G.domains.some((d) => d.id === id)) return;
    state.domain = id;
    $('domainSelect').value = id;
    const dc = $('domainCode'); if (dc) { dc.href = `code.html?domain=${encodeURIComponent(id)}`; dc.hidden = false; }
    $('overview').hidden = true;
    $('graphWrap').hidden = false;
    try { history.replaceState(null, '', '#' + id); } catch (_) {}
    renderDomain(id);
  }

  function renderDomain(domain) {
    const svg = $('graph');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const reqs = G.nodes.filter((n) => n.type === 'req' && n.domains && n.domains.includes(domain)).sort((a, b) => a.id.localeCompare(b.id));
    const dom = byId.get('DOM:' + domain);
    const flows = (G.flows || []).filter((f) => f.domain === domain).map((f) => byId.get('FLOW:' + f.id)).filter(Boolean);
    const s2s = G.nodes.filter((n) => n.type === 's2' && n.domains && n.domains.includes(domain));
    const reqX = 18, reqW = 210, reqH = 40, reqGap = 48;
    const width = 1180;
    const domainBox = { x: width / 2 - 90, y: 38, w: 180, h: 36 };
    const flowX = width / 2 - 120, flowY0 = 128, flowGap = 50, flowW = 240, flowH = 32;
    const flowPos = new Map();
    flows.forEach((f, i) => flowPos.set(f.id, { x: flowX, y: flowY0 + i * flowGap, w: flowW, h: flowH }));
    const s2Pos = new Map();
    s2s.forEach((n, i) => s2Pos.set(n.id, { x: width - 250, y: 40 + i * 44, w: 210, h: 30 }));
    const height = Math.max(560, flowY0 + flows.length * flowGap + 40, 70 + reqs.length * reqGap + 30, 40 + s2s.length * 44 + 40);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('height', height);
    svg.style.height = height + 'px';
    const defs = svgEl('defs');
    const marker = svgEl('marker', { id: 'arrow', markerWidth: '8', markerHeight: '8', refX: '7', refY: '4', orient: 'auto' });
    marker.appendChild(svgEl('path', { d: 'M0,0 L8,4 L0,8 z', fill: '#94a3b8' }));
    defs.appendChild(marker);
    svg.appendChild(defs);
    const reqPos = new Map();
    reqs.forEach((n, i) => reqPos.set(n.id, { x: reqX, y: 70 + i * reqGap, w: reqW, h: reqH }));
    if (reqs.length) {
      const railX = reqX + reqW + 8;
      const y1 = 70 + reqH / 2, y2 = 70 + (reqs.length - 1) * reqGap + reqH / 2;
      svg.appendChild(svgEl('line', { x1: String(railX), y1: String(y1), x2: String(railX), y2: String(y2), class: 'req-rail' }));
      addEdge({ x: railX, y: (y1 + y2) / 2, w: 0, h: 0 }, domainBox, 'edge-req');
      const label = svgEl('text', { x: String(reqX), y: '58', class: 'req-label' });
      label.textContent = `REQ × ${reqs.length}`;
      svg.appendChild(label);
    }
    for (const f of flows) addEdge(domainBox, flowPos.get(f.id));
    for (const n of s2s) addEdge(domainBox, s2Pos.get(n.id));
    for (const n of reqs) drawNode(n, reqPos.get(n.id), 'req');
    if (dom) drawNode(dom, domainBox, 'domain');
    for (const f of flows) drawNode(f, flowPos.get(f.id), 'featureflow');
    for (const n of s2s) drawNode(n, s2Pos.get(n.id), 's2');
    const q = state.q;
    for (const n of reqs) {
      const g = svg.querySelector(`[data-id="${cssEscape(n.id)}"]`);
      if (!g) continue;
      if (q && !(n.label + ' ' + n.id).toLowerCase().includes(q)) g.classList.add('dim');
    }
    $('stat').textContent = `${domain} · ${reqs.length} REQ · ${flows.length} flow · ${s2s.length} S2`;
    panel.classList.remove('open');
  }
  function addEdge(a, b, extraClass) {
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2;
    const dx = Math.max(40, (x2 - x1) / 2);
    const p = svgEl('path', { d: `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`, class: 'edge' + (extraClass ? ' ' + extraClass : ''), 'marker-end': 'url(#arrow)' });
    $('graph').appendChild(p);
  }

  function drawNode(n, box, cls) {
    const g = svgEl('g', { class: `node type-${cls}`, 'data-id': n.id, transform: `translate(${box.x},${box.y})`, tabindex: '0', role: 'button' });
    g.appendChild(svgEl('rect', { width: box.w, height: box.h, rx: '9' }));
    if (cls === 'req') {
      const idText = svgEl('text', { x: '10', y: '16', class: 'node-id' });
      idText.textContent = n.id;
      g.appendChild(idText);
      const t = svgEl('text', { x: '10', y: '33' });
      t.textContent = truncate(n.label, 18);
      g.appendChild(t);
    } else {
      const t = svgEl('text', { x: '10', y: box.h / 2 + 4 });
      t.textContent = truncate(n.label, 26);
      g.appendChild(t);
    }
    const title = svgEl('title');
    title.textContent = n.id + ' ' + n.label;
    g.appendChild(title);
    g.addEventListener('click', () => selectNode(n.id));
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectNode(n.id); } });
    $('graph').appendChild(g);
  }

  function selectNode(id) {
    if (id.startsWith('FLOW:FLOW-')) { openFlowOverlay(id.slice(5)); return; }
    const n = byId.get(id);
    if (!n) return;
    document.querySelectorAll('.node.selected').forEach((x) => x.classList.remove('selected'));
    const g = document.querySelector(`[data-id="${cssEscape(id)}"]`);
    if (g) g.classList.add('selected');
    const docs = n.docLinks || [];
    const bridge = n.type === 'domain' ? `<a class="open" href="code.html?domain=${encodeURIComponent(n.domains[0])}" target="_blank" rel="noopener">该域代码图</a>` : '';
    panel.classList.add('open');
    const domains = (n.domains || []).map((d) => `<span class="badge">${esc(d)}</span>`).join(' ');
    const meta = n.meta || {};
    const metaRows = Object.entries(meta).filter(([, v]) => v && (!Array.isArray(v) || v.length)).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${esc(Array.isArray(v) ? v.join(', ') : v)}</b></div>`).join('');
    panel.innerHTML = `<div class="panel-head"><div><div class="panel-kind">${esc(typeName[n.type] || n.type)}${n.type === 'req' ? ' · ' + esc(n.id) : ''}</div><h2>${esc(n.label)}</h2><div class="panel-domain">${domains}</div></div><button id="panelClose2" class="icon" aria-label="关闭">×</button></div>
      <div class="panel-meta">${metaRows}</div>
      <div class="panel-docs"><div class="panel-label">对应文档</div>${docs.length ? docs.map((d, i) => `<button class="doc-btn${i === 0 ? ' active' : ''}" data-href="${esc(d.href)}"><span>${esc(d.label)}</span><code>${esc(d.path)}</code></button>`).join('') : '<div class="muted">没有可打开的文档</div>'}</div>
      <div class="panel-frame-wrap"><iframe id="panelFrame" title="文档预览" src="${docs.length ? esc(docs[0].href) : 'about:blank'}"></iframe></div>
      <div class="panel-actions">${bridge}${docs.length ? `<a class="open" href="${esc(docs[0].href)}" target="_blank" rel="noopener">新窗口打开当前文档</a>` : ''}</div>`;
    panel.querySelector('#panelClose2').addEventListener('click', closePanel);
    panel.querySelectorAll('.doc-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        panel.querySelectorAll('.doc-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const f = panel.querySelector('#panelFrame');
        f.src = btn.dataset.href;
        const a = panel.querySelector('.open');
        if (a) a.href = btn.dataset.href;
      });
    });
  }

  function closePanel() {
    panel.classList.remove('open');
    document.querySelectorAll('.node.selected').forEach((x) => x.classList.remove('selected'));
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    return el;
  }
  function cssEscape(s) { return String(s).replace(/["\\]/g, '\\$&'); }

  function openFlowOverlay(id) {
    const frame = $('flowFrame');
    if (!frame) return;
    frame.src = `flow.html?flow=${encodeURIComponent(id)}`;
    $('flowOverlay').hidden = false;
  }
  function closeFlowOverlay() {
    const ov = $('flowOverlay');
    if (ov) ov.hidden = true;
    const frame = $('flowFrame');
    if (frame) frame.src = 'about:blank';
  }

  init();
})();

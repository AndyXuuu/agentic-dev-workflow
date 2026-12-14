/**
 * 单条 FLOW 的步骤图（flow.html）
 *
 * 数据：window.SDD_GRAPH.flows[]；节点来自 FLOW 的步骤/数据/契约。
 * 这里只做可视化与文档深链，不重新解释 FLOW 语义。
 */
(function () {
  const G = window.SDD_GRAPH;
  if (!G) return;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const trunc = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');
  const panel = $('fgPanel');
  let current = null;

  const domains = [...new Set(G.flows.map((f) => f.domain))].sort();
  for (const d of domains) {
    const o = document.createElement('option');
    o.value = d;
    o.textContent = d;
    $('fgDomain').appendChild(o);
  }
  $('fgDomain').addEventListener('change', () => { fillFlows($('fgDomain').value); render($('fgFlow').value); });
  $('fgFlow').addEventListener('change', () => render($('fgFlow').value));
  $('fgPanel').addEventListener('click', (e) => { if (e.target.id === 'fgClose') closePanel(); });

  function flowsOf(d) { return G.flows.filter((f) => f.domain === d); }
  function fillFlows(d) {
    const sel = $('fgFlow');
    sel.innerHTML = '';
    for (const f of flowsOf(d)) {
      const o = document.createElement('option');
      o.value = f.id;
      o.textContent = `${f.id} — ${trunc(f.title, 44)}`;
      sel.appendChild(o);
    }
  }
  function init() {
    const params = new URLSearchParams(location.search);
    let f = params.get('flow') ? G.flows.find((x) => x.id === params.get('flow')) : null;
    if (!f) f = G.flows[0];
    if (!f) return;
    $('fgDomain').value = f.domain;
    fillFlows(f.domain);
    $('fgFlow').value = f.id;
    render(f.id);
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    return el;
  }
  function addLine(a, b, cls, label) {
    const p = svgEl('path', { d: `M${a.x},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x},${b.y}`, class: cls });
    $('fgSvg').appendChild(p);
    if (label) {
      const t = svgEl('text', { x: String((a.x + b.x) / 2), y: String((a.y + b.y) / 2 - 3), class: 'fg-edge-label', 'text-anchor': 'middle' });
      t.textContent = label;
      $('fgSvg').appendChild(t);
    }
  }
  function makeNode(x, y, w, h, cls, text, title, onClick) {
    const g = svgEl('g', { class: `fg-node ${cls}`, transform: `translate(${x},${y})`, tabindex: '0', role: 'button' });
    g.appendChild(svgEl('rect', { width: w, height: h, rx: '9' }));
    const t = svgEl('text', { x: '10', y: cls.includes('fg-step') ? '20' : String(h / 2 + 4) });
    t.textContent = trunc(text, 34);
    g.appendChild(t);
    const tt = svgEl('title'); tt.textContent = title; g.appendChild(tt);
    g.addEventListener('click', onClick);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } });
    $('fgSvg').appendChild(g);
    return g;
  }

  function render(id) {
    const flow = G.flows.find((f) => f.id === id);
    if (!flow) return;
    current = flow;
    $('fgFlow').value = flow.id;
    $('fgDomain').value = flow.domain;
    try { history.replaceState(null, '', `?flow=${encodeURIComponent(flow.id)}`); } catch (_) {}
    $('fgStat').textContent = `${flow.id} · ${flow.domain} · ${flow.cap} · ${flow.steps.length} 步 · ${flow.primaryModule || 'module?'}${flow.s2 ? ' · ' + flow.s2 : ''}`;
    const svg = $('fgSvg');
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    panel.classList.remove('open');

    const W = 1320, top = 80, gap = 92, stepH = 62, stepW = 360, stepX = 430;
    const readX = 36, writeX = 850, writeW = 180, s2X = 1060;
    const readNames = [], writeNames = [];
    for (const st of flow.steps) {
      for (const r of st.reads || []) if (!readNames.some((x) => x.name === r.name)) readNames.push(r);
      for (const w of st.writes || []) if (!writeNames.some((x) => x.name === w.name)) writeNames.push(w);
    }
    const dataH = 30, dataGap = 42;
    const stepYs = flow.steps.map((_, i) => top + i * gap);
    const readY = new Map(readNames.map((r, i) => [r.name, top + i * dataGap]));
    const writeY = new Map(writeNames.map((w, i) => [w.name, top + i * dataGap]));
    const H = Math.max(620, top + flow.steps.length * gap + 100, top + Math.max(readNames.length, writeNames.length) * dataGap + 80);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('height', H);
    svg.style.height = H + 'px';

    const start = { x: stepX + stepW / 2, y: 32 };
    const end = { x: stepX + stepW / 2, y: top + (flow.steps.length - 1) * gap + stepH + 56 };
    addLine(start, { x: stepX + stepW / 2, y: stepYs[0] }, 'fg-edge-step');
    makeNode(stepX + stepW / 2 - 70, 8, 140, 32, 'fg-start', '开始 / ' + flow.cap, flow.title, () => showFlow(flow));
    for (let i = 0; i < flow.steps.length; i++) {
      const st = flow.steps[i];
      const y = stepYs[i];
      if (i > 0) addLine({ x: stepX + stepW / 2, y: stepYs[i - 1] + stepH }, { x: stepX + stepW / 2, y }, 'fg-edge-step');
      const g = makeNode(stepX, y, stepW, stepH, 'fg-step', `${st.n}. ${st.node}`, st.action, () => showStep(flow, st));
      const act = svgEl('text', { x: '10', y: '42', class: 'fg-action' });
      act.textContent = trunc(st.action, 30);
      g.appendChild(act);
      const type = svgEl('text', { x: String(stepW - 10), y: '15', class: 'fg-type', 'text-anchor': 'end' });
      type.textContent = trunc(st.type, 14);
      g.appendChild(type);
      for (const r of st.reads || []) if (readY.has(r.name)) {
        const ry = readY.get(r.name);
        addLine({ x: readX + 180, y: ry + dataH / 2 }, { x: stepX, y: y + stepH / 2 }, 'fg-edge-read', '读');
      }
      for (const w of st.writes || []) if (writeY.has(w.name)) {
        const wy = writeY.get(w.name);
        addLine({ x: stepX + stepW, y: y + stepH / 2 }, { x: writeX, y: wy + dataH / 2 }, 'fg-edge-write', '写');
      }
      if (flow.s2 && st.s2Ref) {
        addLine({ x: stepX + stepW, y: y + stepH / 2 }, { x: s2X, y: 70 + stepH / 2 }, 'fg-edge-s2', 'S2');
      }
    }
    addLine({ x: stepX + stepW / 2, y: stepYs[stepYs.length - 1] + stepH }, end, 'fg-edge-step');
    makeNode(stepX + stepW / 2 - 60, end.y + 12, 120, 32, 'fg-end', '结束', flow.title, () => showFlow(flow));

    for (const r of readNames) makeNode(readX, readY.get(r.name), 180, dataH, 'fg-data read', r.name, `读取：${r.name}`, () => showData(flow, r, '读取'));
    for (const w of writeNames) makeNode(writeX, writeY.get(w.name), writeW, dataH, 'fg-data write', w.name, `写入：${w.name}`, () => showData(flow, w, '写入'));
    if (flow.s2 && flow.s2DocLink) makeNode(s2X, 70, 210, 32, 'fg-s2', flow.s2.replace(/^S2-/, ''), flow.s2, () => showS2(flow));
  }

  function link(d, target) {
    return `<a class="doc-btn" href="${esc(d.href)}" target="${target || '_self'}" rel="noopener"><span>${esc(d.label)}</span><code>${esc(d.path)}</code></a>`;
  }
  function showPanel(title, kind, meta, docs) {
    panel.classList.add('open');
    const links = (docs || []).map((d) => link(d)).join('');
    panel.innerHTML = `<div class="panel-head"><div><div class="panel-kind">${esc(kind)}</div><h2>${esc(title)}</h2></div><button id="fgClose" class="icon" aria-label="关闭">×</button></div><div class="panel-meta">${meta || ''}</div><div class="panel-docs"><div class="panel-label">对应文档</div>${links || '<div class="muted">无文档</div>'}</div>`;
  }
  function showFlow(flow) {
    showPanel(flow.title, '功能流', `<div class="kv"><span>FLOW</span><b>${esc(flow.id)}</b></div><div class="kv"><span>CAP</span><b>${esc(flow.cap)}</b></div><div class="kv"><span>REQ</span><b>${esc(flow.req)}</b></div><div class="kv"><span>Primary module</span><b>${esc(flow.primaryModule || '—')}</b></div><div class="kv"><span>Uses modules</span><b>${esc((flow.usesModules || []).join(', ') || '—')}</b></div><div class="kv"><span>实现</span><b>${flow.primaryModule ? `<a href="code.html?module=${encodeURIComponent(flow.primaryModule)}" target="_blank" rel="noopener">打开代码图</a>` : '—'}</b></div><div class="kv"><span>S2</span><b>${esc(flow.s2 || 'none')}</b></div>`, [flow.docLink, ...(flow.s2DocLink ? [flow.s2DocLink] : [])]);
  }
  function showStep(flow, st) {
    const meta = `<div class="kv"><span>步骤</span><b>${st.n} / ${flow.steps.length}</b></div><div class="kv"><span>类型</span><b>${esc(st.type)}</b></div><div class="kv"><span>动作</span><b>${esc(st.action)}</b></div><div class="kv"><span>调用/事件</span><b>${esc(st.calls || '—')}</b></div><div class="kv"><span>输出</span><b>${esc(st.output || '—')}</b></div><div class="kv"><span>失败</span><b>${esc(st.failure || '—')}</b></div>`;
    showPanel(`${st.n}. ${st.node}`, '步骤', meta, st.docLinks || []);
  }
  function showData(flow, d, kind) {
    showPanel(d.name, kind, `<div class="kv"><span>FLOW</span><b>${esc(flow.id)}</b></div>`, d.docLink ? [d.docLink] : []);
  }
  function showS2(flow) {
    showPanel(flow.s2, '跨域 S2', `<div class="kv"><span>FLOW</span><b>${esc(flow.id)}</b></div><div class="kv"><span>参与域</span><b>见合同</b></div>`, flow.s2DocLink ? [flow.s2DocLink] : []);
  }
  function closePanel() { panel.classList.remove('open'); }

  init();
})();

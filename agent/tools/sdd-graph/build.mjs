#!/usr/bin/env node
/**
 * sdd-graph/build.mjs — 从项目的 sdd/ 生成静态 H5 工程图。
 *
 * 用法：
 *   node build.mjs --repo <project> [--sdd <project>/sdd] [--out <dir>]
 *
 * 图只做导航：节点/边来自 sdd/ 的索引与规范文件；文档原文仍是权威。
 * 输出：index.html + graph.js + viewer.js/viewer.css + docs/*.html
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const args = parseArgs(process.argv.slice(2));
if (!args.repo) {
  console.error('用法：node build.mjs --repo <project> [--sdd <project>/sdd] [--out <dir>]');
  process.exit(2);
}
const repo = path.resolve(args.repo);
const sdd = path.resolve(args.sdd || path.join(repo, 'sdd'));
const out = path.resolve(args.out || path.join('/tmp', `sdd-graph-${path.basename(repo)}`));
const here = path.dirname(fileURLToPath(import.meta.url));

const reqDir = path.join(sdd, 'requirements');
const domainsFile = path.join(sdd, 'index', 'domains.json');
if (!fs.existsSync(domainsFile)) fail(`缺少 ${domainsFile}`);
if (!fs.existsSync(reqDir)) fail(`缺少 ${reqDir}`);

const domainsDoc = JSON.parse(fs.readFileSync(domainsFile, 'utf8'));
const domains = Array.isArray(domainsDoc) ? domainsDoc : domainsDoc.domains || [];
if (!domains.length) fail('domains.json 没有 domains');
const domainMap = new Map(domains.map((d) => [d.id, d]));

const nodes = [];
const edges = [];
const nodeIds = new Set();

function rel(p) { return path.relative(repo, p).split(path.sep).join('/'); }
function exists(p) { try { return fs.existsSync(p) && fs.statSync(p).isFile(); } catch { return false; } }
function read(p) { return fs.readFileSync(p, 'utf8'); }
function fail(msg) { console.error(`[sdd-graph] ${msg}`); process.exit(1); }
function addNode(node) {
  if (nodeIds.has(node.id)) return node;
  nodeIds.add(node.id);
  nodes.push(node);
  return node;
}
function addEdge(source, target, kind, confidence = 'resolved') {
  if (!nodeIds.has(source) || !nodeIds.has(target)) return;
  edges.push({ source, target, kind, confidence });
}
function mdTitle(p, fallback) {
  if (!exists(p)) return fallback;
  const m = read(p).match(/^#\s+(.+)$/m);
  return (m ? m[1] : fallback).trim();
}

/* ---------- REQ ---------- */
const reqs = [];
for (const dir of fs.readdirSync(reqDir)) {
  const full = path.join(reqDir, dir);
  if (!fs.statSync(full).isDirectory()) continue;
  for (const file of fs.readdirSync(full)) {
    if (!/^REQ-.*\.md$/.test(file)) continue;
    const p = path.join(full, file);
    const text = read(p);
    const id = (text.match(/^-\s*ID:\s*`?([^`\n]+)`?/m) || [])[1]?.trim();
    if (!id) continue;
    const rawTitle = (text.match(/^#\s+(.+)$/m) || [])[1]?.trim() || id;
    const title = rawTitle.replace(/^REQ\s*[—–-]\s*/, '').trim();
    const owner = (text.match(/^-\s*Owner:\s*(.+)$/m) || [])[1]?.trim() || '';
    const cap = (text.match(/^-\s*Capability:\s*`?([^`\n]+)`?/m) || [])[1]?.trim() || '';
    const specLink = (text.match(/^-\s*Spec:\s*\[[^\]]*\]\(([^)]+)\)/m) || [])[1];
    const domain = domainMap.has(owner) ? owner : (cap.match(/^CAP-([A-Z0-9]+)-/)?.[1]?.toLowerCase() || 'unknown');
    const spec = specLink ? path.resolve(path.dirname(p), specLink.split('#')[0]) : null;
    const docs = [{ label: 'REQ', path: p }];
    if (spec && exists(spec)) docs.push({ label: 'SPEC', path: spec });
    reqs.push({ id, title, owner, cap, domain, status: (text.match(/^-\s*Status:\s*`?([^`\n]+)`?/m) || [])[1]?.trim() || '', docs });
  }
}

/* ---------- domains / flows ---------- */
for (const d of domains) {
  const spec = path.join(sdd, 'specs', d.id, 'spec.md');
  const prd = path.join(sdd, 'prd', `PRD-${d.id.toUpperCase()}.md`);
  const flow = path.join(sdd, 'flows', `${d.id}.md`);
  const docs = [];
  if (exists(spec)) docs.push({ label: 'SPEC', path: spec });
  if (exists(prd)) docs.push({ label: 'PRD', path: prd });
  addNode({ id: `DOM:${d.id}`, type: 'domain', layer: 1, label: d.label || d.id, domains: [d.id], docs, meta: { role: d.role || '', purpose: d.purpose || '', modules: d.modules || [] } });
  if (exists(flow)) {
    addNode({ id: `FLOW:${d.id}`, type: 'flow', layer: 2, label: `域索引 · ${d.id}`, domains: [d.id], docs: [{ label: 'FLOW', path: flow }], meta: { kind: 'domain-index', title: mdTitle(flow, d.id) } });
  }
}


/* ---------- S2 contracts (SDD graph); interfaces live in Code Graph ---------- */
const ifReadme = path.join(sdd, 'interfaces', 'README.md');
const contractsDir = path.join(sdd, 'contracts');
if (fs.existsSync(contractsDir)) {
  for (const file of fs.readdirSync(contractsDir)) {
    if (!/^S2-.*\.md$/.test(file)) continue;
    const p = path.join(contractsDir, file);
    const t = read(p);
    const sid = (t.match(/^- ID:\s*`?([^`\n]+)`?/m) || [])[1]?.trim() || file.replace(/\.md$/, '');
    const domLine = (t.match(/^- 主 Domain \/ 受影响 Domain:\s*(.+)$/m) || [])[1] || '';
    const ds = domLine.replace(/（[^）]*）/g, '').trim().split(/[/、]/).map((x) => x.trim()).filter((x) => domainMap.has(x));
    const owner = (t.match(/^- 可问责 Owner:\s*(.+)$/m) || [])[1]?.trim() || '';
    const primary = ds[0] || (domainMap.has(owner) ? owner : '');
    const participants = ds.slice(1);
    const domains = [...new Set([primary, ...participants].filter(Boolean))];
    const docs = [{ label: 'S2', path: p }];
    if (exists(ifReadme)) docs.push({ label: '接口索引', path: ifReadme });
    addNode({ id: `S2:${sid}`, type: 's2', layer: 3, label: `S2 · ${sid.replace(/^S2-/, '')}`, domains, docs, meta: { contract: rel(p), primary, participants } });
  }
}

/* ---------- feature flows (FLOW-<DOMAIN>-NNN) ---------- */
const dataTablesByDomain = new Map();
for (const d of domains) {
  const dp = path.join(sdd, 'data', `${d.id}.md`);
  const names = new Set();
  if (exists(dp)) {
    const txt = read(dp);
    for (const m of txt.matchAll(/^###\s+`([^`]+)`/gm)) names.add(m[1]);
  }
  dataTablesByDomain.set(d.id, names);
}
const featureFlows = [];
const flowLinkRe = /\[([^\]]+)\]\(([^)]+)\)/g;
function flowLinks(cell, base) {
  const out = [];
  for (const m of cell.matchAll(flowLinkRe)) {
    const clean = m[2].split('#')[0].trim();
    if (!clean || /^https?:/.test(clean)) continue;
    const abs = path.resolve(base, clean);
    if (!exists(abs)) continue;
    out.push({ label: m[1].trim(), path: abs, anchor: m[2].split('#')[1] || null });
  }
  return out;
}
function dataRefs(cell, domain) {
  const known = dataTablesByDomain.get(domain) || new Set();
  const dataDoc = path.join(sdd, 'data', `${domain}.md`);
  const out = [];
  for (const m of cell.matchAll(/`([^`]+)`/g)) {
    const name = m[1].trim();
    if (!known.has(name) || !exists(dataDoc)) continue;
    if (!out.some((x) => x.name === name)) out.push({ name, path: dataDoc, anchor: name });
  }
  return out;
}
for (const d of domains) {
  const flowFiles = [path.join(sdd, 'flows', `${d.id}.md`), path.join(sdd, 'specs', d.id, 'flow.md')];
  // 切片级 flow.md 按 spec 的 Domain 或 FLOW 的 CAP 前缀归属本域
  const slicesRoot = path.join(sdd, 'slices');
  if (fs.existsSync(slicesRoot)) {
    for (const entry of fs.readdirSync(slicesRoot)) {
      const candidate = path.join(slicesRoot, entry, 'flow.md');
      if (!exists(candidate)) continue;
      const specPath = path.join(slicesRoot, entry, 'spec.md');
      const specDomain = (exists(specPath) ? ((read(specPath).match(/^-\s*Domain:\s*`?([^`\n]+)`?/m) || [])[1] || '').trim() : '');
      const capDomain = (read(candidate).match(/`CAP-([A-Z0-9]+)-\d+`/) || [])[1]?.toLowerCase() || '';
      if ((specDomain || capDomain) === d.id) flowFiles.push(candidate);
    }
  }
  for (const flowPath of flowFiles) {
    if (!exists(flowPath)) continue;
    const text = read(flowPath);
    const parts = text.split(/^## (FLOW-[^\n]+)$/m);
    for (let i = 1; i < parts.length; i += 2) {
      const heading = parts[i].trim();
      const body = parts[i + 1] || '';
      const flowId = heading.split('—')[0].trim();
      if (!/^FLOW-[A-Z0-9-]+$/.test(flowId)) continue;
      if (featureFlows.some((f) => f.id === flowId)) continue;
      const title = heading.split('—').slice(1).join('—').trim();
      const feat = body.match(/^- Feature \/ CAP:\s*(.+)$/m);
      const cap = (feat?.[1].match(/`(CAP-[^`]+)`/) || [])[1] || '';
      const req = (feat?.[1].match(/`(REQ-[^`]+)`/) || [])[1] || '';
      const s2Raw = (body.match(/^- Cross-domain:\s*(.+)$/m) || [])[1] || '';
      const s2 = s2Raw.replace(/`/g, '').trim();
      const primaryModule = ((body.match(/^- Primary module:\s*`?([^`\n]+)`?/m) || [])[1] || '').trim();
      const usesRaw = ((body.match(/^- Uses modules:\s*(.+)$/m) || [])[1] || '').trim();
      const usesModules = usesRaw && usesRaw !== 'none' ? [...usesRaw.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()) : [];
      const steps = [];
      let inTable = false;
      for (const line of body.split('\n')) {
        if (/^\|\s*#\s*\|/.test(line)) { inTable = true; continue; }
        if (!inTable) continue;
        if (!line.startsWith('|')) break;
        const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (cells.every((c) => /^-+$/.test(c) || c === '')) continue;
        if (cells.length < 11) continue;
        const [n, node, type, action, reads, writes, calls, state, output, failure, docs] = cells;
        const docLinks = flowLinks(docs, path.dirname(flowPath));
        if (!docLinks.length) fail(`FLOW 步骤没有文档：${flowId} #${n}`);
        const s2Ref = !!(s2 && s2 !== 'none' && (calls.includes(s2) || docLinks.some((x) => x.path.includes(s2))));
        steps.push({ n: Number(n), node, type, action, reads: dataRefs(reads, d.id), writes: dataRefs(writes, d.id), calls, state, output, failure, docs: docLinks, s2Ref });
      }
      if (!steps.length) continue;
      const flow = { id: flowId, title, domain: d.id, cap, req, primaryModule, usesModules, s2: s2 && s2 !== 'none' ? s2 : null, steps, flowDoc: { label: 'FLOW', path: flowPath, anchor: slugId(flowId) }, s2Doc: null };
      featureFlows.push(flow);
      // CAP node (if not already)
      if (cap) {
        const capNode = addNode({ id: `CAP:${cap}`, type: 'cap', layer: 1, label: cap, domains: [d.id], docs: [{ label: 'SPEC', path: path.join(sdd, 'specs', d.id, 'spec.md'), anchor: 'logic-chains-cap' }], meta: { domain: d.id } });
        if (capNode) addEdge(`DOM:${d.id}`, `CAP:${cap}`, 'has_capability');
      }
      const flowNodeId = `FLOW:${flowId}`;
      addNode({ id: flowNodeId, type: 'featureflow', layer: 2, label: `${flowId} · ${title}`, domains: [d.id], docs: [flow.flowDoc], meta: { feature: cap, req, primaryModule, usesModules, s2: flow.s2 } });
      if (primaryModule && nodeIds.has(`MOD:${primaryModule}`)) addEdge(`MOD:${primaryModule}`, flowNodeId, 'has_flow');
      else addEdge(`DOM:${d.id}`, flowNodeId, 'has_flow');
      for (const u of usesModules) if (nodeIds.has(`MOD:${u}`)) addEdge(`MOD:${u}`, flowNodeId, 'uses');
      if (cap) addEdge(`CAP:${cap}`, flowNodeId, 'modeled_by');
      if (flow.s2) {
        const contract = path.join(sdd, 'contracts', `${flow.s2}.md`);
        if (exists(contract)) {
          const s2NodeId = `S2:${flow.s2}`;
          if (!nodeIds.has(s2NodeId)) addNode({ id: s2NodeId, type: 's2', layer: 3, label: `S2 · ${flow.s2.replace(/^S2-/, '')}`, domains: [d.id], docs: [{ label: 'S2', path: contract }, { label: '接口索引', path: ifReadme }], meta: { contract: rel(contract) } });
          flow.s2Doc = { label: 'S2', path: contract };
        }
      }
      for (const step of steps) {
        const stepId = `STEP:${flowId}:${step.n}`;
        addNode({ id: stepId, type: 'step', layer: 2.5, label: `${step.n}. ${step.node}`, domains: [d.id], docs: step.docs, meta: { flow: flowId, type: step.type, action: step.action, state: step.state, output: step.output, failure: step.failure, calls: step.calls } });
        addEdge(flowNodeId, stepId, 'step');
        for (const r of [...step.reads]) if (r.name) {
          const dataId = `DATA:${d.id}:${r.name}`;
          addNode({ id: dataId, type: 'data', layer: 4, label: r.name, domains: [d.id], docs: [{ label: 'DATA', path: r.path, anchor: r.anchor }], meta: { entity: r.name, domain: d.id } });
          addEdge(stepId, dataId, 'reads');
        }
        for (const w of [...step.writes]) if (w.name) {
          const dataId = `DATA:${d.id}:${w.name}`;
          addNode({ id: dataId, type: 'data', layer: 4, label: w.name, domains: [d.id], docs: [{ label: 'DATA', path: w.path, anchor: w.anchor }], meta: { entity: w.name, domain: d.id } });
          addEdge(stepId, dataId, 'writes');
        }
        if (step.s2Ref) addEdge(stepId, `S2:${flow.s2}`, 'cross_domain');
      }
    }
  }
}
// S2 metadata from contracts (primary/participants)
for (const n of nodes) {
  if (n.type !== 's2') continue;
  const p = n.docs && n.docs[0] && n.docs[0].path;
  if (!p || !exists(p)) continue;
  const t = read(p);
  const owner = (t.match(/^- 可问责 Owner:\s*(.+)$/m) || [])[1] || '';
  const domLine = (t.match(/^- 主 Domain \/ 受影响 Domain:\s*(.+)$/m) || [])[1] || '';
  const clean = domLine.replace(/（[^）]*）/g, '').trim();
  const ds = clean.split(/[/、]/).map((x) => x.trim()).filter(Boolean);
  n.meta = n.meta || {};
  n.meta.primary = ds[0] || owner.trim();
  n.meta.participants = ds.slice(1);
  n.domains = [...new Set([...(n.domains || []), ...ds])];
}

/* ---------- REQ nodes + edges ---------- */
for (const r of reqs) {
  addNode({ id: r.id, type: 'req', layer: 0, label: r.title, domains: [r.domain], docs: r.docs, meta: { owner: r.owner, capability: r.cap, status: r.status } });
}
for (const r of reqs) addEdge(r.id, `DOM:${r.domain}`, 'belongs_to');
for (const d of domains) {
  if (nodeIds.has(`FLOW:${d.id}`)) addEdge(`DOM:${d.id}`, `FLOW:${d.id}`, 'has_flow');
}

/* ---------- domain summaries ---------- */
const domainSummaries = domains.map((d) => {
  const reqsIn = reqs.filter((r) => r.domain === d.id).length;
  const flowsIn = featureFlows.filter((f) => f.domain === d.id).length;
  return { id: d.id, label: d.label || d.id, role: d.role || '', purpose: d.purpose || '', reqs: reqsIn, flows: flowsIn };
});

/* ---------- docs ---------- */
fs.mkdirSync(out, { recursive: true });
const docsDir = path.join(out, 'docs');
fs.rmSync(docsDir, { recursive: true, force: true });
fs.mkdirSync(docsDir, { recursive: true });

function safeName(s) { return String(s).replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'doc'; }
function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function inline(s) {
  let t = escapeHtml(s);
  const codes = [];
  t = t.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => `${label} <span class="doclink">(${escapeHtml(href)})</span>`);
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${escapeHtml(codes[Number(i)])}</code>`);
  return t;
}
function slugId(s) {
  const t = s.replace(/`/g, '').trim().split(/\s+[—–-]\s+/)[0].toLowerCase();
  return t.replace(/[^\p{L}\p{N}_]+/gu, '-').replace(/^-+|-+$/g, '');
}
function rowId(s) {
  const t = s.replace(/`/g, '').trim();
  return /^(R-\d+|ACC-[A-Z0-9-]+|[a-z][a-z0-9_]+)$/.test(t) ? t.toLowerCase() : '';
}
function renderTable(rows) {
  const cells = rows.map((r) => r.replace(/^\||\|$/g, '').split('|').map((s) => s.trim()));
  if (!cells.length) return '';
  const head = cells[0];
  const body = cells.slice(2).filter((r) => !r.every((c) => /^-{2,}$/.test(c)));
  let html = '<table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>';
  for (const row of body) {
    const id = rowId(row[0] || '');
    html += `<tr${id ? ` id="${id}"` : ''}>` + row.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>';
  }
  return html + '</tbody></table>';
}
function renderMarkdown(text) {
  const lines = text.split(/\r?\n/);
  let outHtml = '';
  let inCode = false;
  let code = [];
  let codeLang = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      if (!inCode) { inCode = true; code = []; codeLang = line.slice(3).trim(); }
      else { outHtml += `<pre><code class="lang-${escapeHtml(codeLang)}">${escapeHtml(code.join('\n'))}</code></pre>`; inCode = false; codeLang = ''; }
      continue;
    }
    if (inCode) { code.push(line); continue; }
    if (/^\s*$/.test(line)) { outHtml += ''; continue; }
    if (/^\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
      i--;
      outHtml += renderTable(rows);
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.+)$/);
    if (h) { const id = slugId(h[2]); outHtml += `<h${h[1].length}${id ? ` id="${id}"` : ''}>${inline(h[2])}</h${h[1].length}>`; continue; }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++; }
      i--;
      outHtml += '<ul>' + items.map((x) => `<li>${inline(x)}</li>`).join('') + '</ul>';
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+\.\s+/, '')); i++; }
      i--;
      outHtml += '<ol>' + items.map((x) => `<li>${inline(x)}</li>`).join('') + '</ol>';
      continue;
    }
    if (/^>/.test(line)) { outHtml += `<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`; continue; }
    outHtml += `<p>${inline(line)}</p>`;
  }
  if (inCode) outHtml += `<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`;
  return outHtml;
}
function docHtml(doc) {
  const text = read(doc.path);
  const isMd = /\.md$/i.test(doc.path);
  const body = isMd ? renderMarkdown(text) : `<pre><code>${escapeHtml(text)}</code></pre>`;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(doc.label)} · ${escapeHtml(rel(doc.path))}</title><link rel="stylesheet" href="../viewer.css"></head><body class="doc"><a id="top"></a><header class="docbar"><span>${escapeHtml(doc.label)}</span><code>${escapeHtml(rel(doc.path))}</code></header><main class="docbody">${body}</main><script>const f=document.getElementById("flowFilter");if(f){f.addEventListener("change",()=>{const d=f.value;document.querySelectorAll(".flow-card").forEach((c)=>{c.hidden=!!d&&c.dataset.domain!==d;});});}</script></body></html>`;
}
// 文档按源文件去重：同一 SPEC/契约只生成一份 HTML，节点只引用 docRef。
const docRegistry = new Map();
function docEntry(doc) {
  if (docRegistry.has(doc.path)) return docRegistry.get(doc.path);
  const file = `doc-${String(docRegistry.size + 1).padStart(3, '0')}-${safeName(path.basename(doc.path))}.html`;
  fs.writeFileSync(path.join(docsDir, file), docHtml(doc));
  const entry = { file, path: rel(doc.path) };
  docRegistry.set(doc.path, entry);
  return entry;
}
for (const node of nodes) {
  const links = [];
  const seen = new Set();
  for (const doc of node.docs || []) {
    if (!doc || !doc.path || !exists(doc.path) || seen.has(doc.path)) continue;
    seen.add(doc.path);
    const entry = docEntry(doc);
    const hash = doc.anchor ? `#${doc.anchor}` : '';
    links.push({ label: doc.label, href: `docs/${entry.file}${hash}`, path: rel(doc.path), anchor: doc.anchor || null });
  }
  if (!links.length) fail(`节点没有文档绑定：${node.id}`);
  node.docLinks = links;
  delete node.docs;
}

function docRef(doc) {
  if (!doc || !doc.path || !exists(doc.path)) fail(`文档不存在：${doc && doc.path}`);
  const entry = docEntry(doc);
  return { label: doc.label || '文档', href: `docs/${entry.file}${doc.anchor ? '#' + doc.anchor : ''}`, path: rel(doc.path), anchor: doc.anchor || null };
}
for (const flow of featureFlows) {
  flow.docLink = docRef(flow.flowDoc);
  delete flow.flowDoc;
  for (const step of flow.steps) {
    step.docLinks = (step.docs || []).map(docRef);
    if (!step.docLinks.length) fail(`FLOW 步骤没有文档绑定：${flow.id} #${step.n}`);
    delete step.docs;
    for (const r of [...step.reads, ...step.writes]) if (r.name) r.docLink = docRef({ label: 'DATA', path: r.path, anchor: r.anchor });
  }
  if (flow.s2Doc) { flow.s2DocLink = docRef(flow.s2Doc); delete flow.s2Doc; }
}

/* ---------- coverage ---------- */
const coveragePath = path.join(sdd, 'flows', 'COVERAGE.md');
const coverage = { total: 0, modeled: 0, required: 0, notRequired: 0, untriaged: 0 };
if (exists(coveragePath)) {
  for (const line of read(coveragePath).split('\n')) {
    const m = line.match(/^\|\s*`(CAP-[A-Z0-9-]+)`\s*\|[^|]*\|[^|]*\|\s*(modeled|required|not-required|untriaged)\s*\|/);
    if (!m) continue;
    coverage.total++;
    if (m[2] === 'modeled') coverage.modeled++;
    else if (m[2] === 'required') coverage.required++;
    else if (m[2] === 'not-required') coverage.notRequired++;
    else coverage.untriaged++;
  }
}

/* ---------- flows.html ---------- */
function chip(text, href) { return href ? `<a class="chip" href="${escapeHtml(href)}">${escapeHtml(text)}</a>` : `<span class="chip muted">${escapeHtml(text)}</span>`; }
const flowHtml = featureFlows.map((flow) => {
  const s2 = flow.s2 ? `<span class="badge s2badge">${escapeHtml(flow.s2)}</span>` : '';
  const s2Links = flow.s2DocLink ? `<a class="doc-btn" href="${escapeHtml(flow.s2DocLink.href)}"><span>S2</span><code>${escapeHtml(flow.s2DocLink.path)}</code></a>` : '';
  const steps = flow.steps.map((st) => {
    const reads = st.reads.map((r) => chip(r.name, r.docLink && r.docLink.href)).join('') || '<span class="muted">—</span>';
    const writes = st.writes.map((r) => chip(r.name, r.docLink && r.docLink.href)).join('') || '<span class="muted">—</span>';
    const docs = st.docLinks.map((d) => `<a class="doc-btn" href="${escapeHtml(d.href)}"><span>${escapeHtml(d.label)}</span><code>${escapeHtml(d.path)}</code></a>`).join('');
    return `<li class="flow-step"><div class="step-top"><span class="step-num">${st.n}</span><b>${escapeHtml(st.node)}</b><span class="badge">${escapeHtml(st.type)}</span></div>
      <div class="step-action">${escapeHtml(st.action)}</div>
      <div class="step-flow"><div><span class="lbl">读取</span>${reads}</div><div><span class="lbl">写入</span>${writes}</div><div><span class="lbl">调用/事件</span><code>${escapeHtml(st.calls || '—')}</code></div></div>
      <div class="step-meta"><span>状态：${escapeHtml(st.state || '—')}</span><span>输出：${escapeHtml(st.output || '—')}</span><span class="fail">失败：${escapeHtml(st.failure || '—')}</span></div>
      <div class="step-docs">${docs}</div></li>`;
  }).join('');
  return `<article class="flow-card" id="${escapeHtml(flow.id)}" data-domain="${escapeHtml(flow.domain)}"><div class="flow-head"><div><div class="panel-kind">FEATURE FLOW</div><h2>${escapeHtml(flow.id)} — ${escapeHtml(flow.title)}</h2><div class="flow-badges"><span class="badge">${escapeHtml(flow.cap)}</span><span class="badge">${escapeHtml(flow.req)}</span>${s2}</div></div><div><a class="open" href="index.html?flow=${encodeURIComponent(flow.id)}">图视图</a> ${flow.primaryModule ? `<a class="open" href="code.html?module=${encodeURIComponent(flow.primaryModule)}">代码实现</a>` : ''} <a class="open" href="${escapeHtml(flow.docLink.href)}" target="_blank" rel="noopener">打开 FLOW 文档</a></div></div>
    <div class="flow-docs">${s2Links}</div><ol class="flow-steps">${steps}</ol></article>`;
}).join('');
const flowsPage = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>功能流 · SDD Graph</title><link rel="stylesheet" href="viewer.css"></head><body class="flows-page"><header class="topbar"><div class="brand"><span class="dot"></span> SDD Graph <span class="sub">功能流：步骤 + 数据 + S2</span></div><div class="controls"><a class="ctrl-link" href="code.html">代码图</a><a class="ctrl-link" href="flow.html">图视图</a><a class="ctrl-link" href="system.html">系统 S2</a><select id="flowFilter"><option value="">全部域</option>${[...new Set(featureFlows.map((f) => f.domain))].sort().map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("")}</select><a class="ctrl-link" href="index.html">← 总览</a></div></header><main class="flow-page"><div class="flow-intro"><h1>功能流</h1><p>coverage：${coverage.modeled} modeled / ${coverage.required} required / ${coverage.notRequired} not-required / ${coverage.untriaged} untriaged（共 ${coverage.total} CAP）。点步骤文档定位到 L2 Rule/ACC，数据 chip 打开 DATA 表，S2 chip 打开合同。</p></div>${flowHtml}</main><script>const f=document.getElementById("flowFilter");if(f){f.addEventListener("change",()=>{const d=f.value;document.querySelectorAll(".flow-card").forEach((c)=>{c.hidden=!!d&&c.dataset.domain!==d;});});}</script></body></html>`;
fs.writeFileSync(path.join(out, 'flows.html'), flowsPage);

/* ---------- output ---------- */
const s2Summary = nodes.filter((n) => n.type === 's2').map((n) => ({ id: n.id, label: n.label, domains: n.domains || [], primary: n.meta?.primary || '', participants: n.meta?.participants || [], docLinks: n.docLinks || [] }));

/* ---------- system.html (Domain—S2—Domain SVG) ---------- */
const sysW = 1400, sysH = 1000, scx = 700, scy = 500, sR = 410;
const dPos = new Map();
domainSummaries.forEach((d, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / domainSummaries.length;
  dPos.set(d.id, { x: scx + Math.cos(a) * sR, y: scy + Math.sin(a) * sR, a });
});
const s2Pos = new Map();
s2Summary.forEach((s, i) => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / s2Summary.length;
  s2Pos.set(s.id, { x: scx + Math.cos(a) * 220, y: scy + Math.sin(a) * 220, a });
});
let sysEdges = '', sysDomains = '', sysS2 = '';
for (const s of s2Summary) {
  const sp = s2Pos.get(s.id);
  if (!sp) continue;
  const p = dPos.get(s.primary);
  if (p) sysEdges += `<line class="edge-provider" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${sp.x.toFixed(1)}" y2="${sp.y.toFixed(1)}"/>`;
  for (const c of s.participants || []) {
    const q = dPos.get(c);
    if (q) sysEdges += `<line class="edge-consumer" x1="${sp.x.toFixed(1)}" y1="${sp.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>`;
  }
}
for (const d of domainSummaries) {
  const p = dPos.get(d.id);
  sysDomains += `<g class="domain-node" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><a href="index.html#${escapeHtml(d.id)}"><circle r="34"/><text y="54" text-anchor="middle">${escapeHtml(d.id)}</text><title>${escapeHtml(d.label)} · ${d.reqs} REQ / ${d.flows || 0} flow</title></a></g>`;
}
for (const s of s2Summary) {
  const p = s2Pos.get(s.id);
  const href = s.docLinks && s.docLinks[0] ? s.docLinks[0].href : '#';
  const label = s.id.replace(/^S2:/, '').replace(/^S2-/, '');
  const parts = (s.participants || []).join(' / ') || '—';
  sysS2 += `<g class="s2-node" transform="translate(${(p.x - 92).toFixed(1)},${(p.y - 18).toFixed(1)})"><a href="${escapeHtml(href)}"><rect width="184" height="36" rx="18"/><text x="92" y="23" text-anchor="middle">${escapeHtml(label.length > 24 ? label.slice(0, 23) + '…' : label)}</text><title>${escapeHtml(s.id)} · ${escapeHtml(s.primary)} → ${escapeHtml(parts)}</title></a></g>`;
}
const s2Table = s2Summary.map((s) => `<tr><td><a href="${escapeHtml(s.docLinks && s.docLinks[0] ? s.docLinks[0].href : '#')}">${escapeHtml(s.id)}</a></td><td>${escapeHtml(s.primary)}</td><td>${escapeHtml((s.participants || []).join(' / ') || '—')}</td></tr>`).join('');
const systemPage = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>系统跨域 · Domain × S2</title><link rel="stylesheet" href="viewer.css"></head><body class="system-page"><header class="topbar"><div class="brand"><span class="dot"></span> SDD System <span class="sub">Domain—S2—Domain 跨域边</span></div><div class="controls"><a class="ctrl-link" href="code.html">代码图</a><a class="ctrl-link" href="flows.html">功能流</a><a class="ctrl-link" href="index.html">总览</a></div></header><main class="system-main"><div class="system-head"><div><h1>Domain × S2</h1><p>实线 = 主域 → S2；虚线 = S2 → 参与域。点 S2 打开合同，点 domain 进入域视图。</p></div><div class="system-legend"><span><i class="lg-provider"></i>主域 → S2</span><span><i class="lg-consumer"></i>S2 → 参与域</span></div></div><svg class="system-svg" viewBox="0 0 ${sysW} ${sysH}" role="img" aria-label="Domain 与 S2 跨域图"><g class="system-edges">${sysEdges}</g><g class="system-domains">${sysDomains}</g><g class="system-s2">${sysS2}</g></svg><details class="system-table"><summary>S2 合同列表（${s2Summary.length}）</summary><table><thead><tr><th>S2</th><th>主域</th><th>参与域</th></tr></thead><tbody>${s2Table}</tbody></table></details></main></body></html>`;
fs.writeFileSync(path.join(out, 'system.html'), systemPage);

const graph = { meta: { repo, sdd, generatedAt: new Date().toISOString(), counts: { nodes: nodes.length, edges: edges.length, reqs: reqs.length, domains: domains.length, flows: featureFlows.length } }, coverage, domains: domainSummaries, flows: featureFlows, s2: s2Summary, nodes, edges };
fs.writeFileSync(path.join(out, 'graph.js'), `window.SDD_GRAPH = ${JSON.stringify(graph).replace(/</g, '\\u003c')};\n`);
for (const f of ['index.html', 'viewer.js', 'viewer.css', 'flow.html', 'flowgraph.js', 'code.html', 'code-viewer.js', 'code-module.html', 'code-module-viewer.js']) {
  fs.copyFileSync(path.join(here, f), path.join(out, f));
}
console.log(`[sdd-graph] wrote ${out}`);
console.log(`[sdd-graph] nodes=${nodes.length} edges=${edges.length} reqs=${reqs.length} domains=${domains.length} docs=${docRegistry.size} (deduped)`);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--repo') out.repo = argv[++i];
    else if (a === '--sdd') out.sdd = argv[++i];
    else if (a === '--out') out.out = argv[++i];
    else if (a === '--help' || a === '-h') { console.log('node build.mjs --repo <project> [--sdd <project>/sdd] [--out <dir>]'); process.exit(0); }
    else fail(`未知参数：${a}`);
  }
  return out;
}

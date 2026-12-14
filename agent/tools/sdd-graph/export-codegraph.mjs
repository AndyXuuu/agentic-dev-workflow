#!/usr/bin/env node
/**
 * export-codegraph.mjs — 从 SEG SQLite + modules.json 导出代码关系图数据。
 * 用法：node export-codegraph.mjs --repo <project> --db <seg.sqlite> --out <site-dir>
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { DatabaseSync } from 'node:sqlite';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i] === '--repo') args.repo = process.argv[++i];
  else if (process.argv[i] === '--db') args.db = process.argv[++i];
  else if (process.argv[i] === '--out') args.out = process.argv[++i];
}
// 1. 读取项目索引模块/domain；module 表来自 modules.json，依赖边来自 SEG。
const repo = path.resolve(args.repo || '.');
const dbPath = path.resolve(args.db || path.join(repo, '.seg', 'seg.sqlite'));
const out = path.resolve(args.out || path.join('/tmp', `codegraph-${path.basename(repo)}`));
const modulesPath = path.join(repo, 'sdd', 'index', 'modules.json');
const domainsPath = path.join(repo, 'sdd', 'index', 'domains.json');
if (!fs.existsSync(dbPath)) { console.error(`缺少 SEG DB: ${dbPath}`); process.exit(2); }
const modulesDoc = JSON.parse(fs.readFileSync(modulesPath, 'utf8'));
const domainsDoc = JSON.parse(fs.readFileSync(domainsPath, 'utf8'));
const domains = domainsDoc.domains || [];
const domainMap = new Map(domains.map((d) => [d.id, d]));
const modules = (modulesDoc.modules || []).map((m) => ({
  id: `MODULE:${m.id}`, name: m.id, label: m.label || m.id, domain: m.domain,
  paths: m.paths || [], source_contracts: m.source_contracts || [],
  owner: m.owner || '', boundary: m.boundary || '', purpose: m.purpose || '',
  serves_domains: m.serves_domains || [], files: 0, depends_on: []
}));
const byId = new Map(modules.map((m) => [m.id, m]));
const moduleByPath = (p) => modules.find((m) => m.paths.some((x) => p === x || p.startsWith(x.replace(/\/$/, '') + '/')));
const moduleById = (id) => byId.get('MODULE:' + id) || byId.get(id);
// 2. 读取 SEG 的 module→module depends_on；只保留项目声明的 module。
const db = new DatabaseSync(dbPath);
for (const r of db.prepare("SELECT src, dst FROM edges WHERE kind='depends_on' AND src LIKE 'MODULE:%' AND dst LIKE 'MODULE:%'").all()) {
  const s = byId.get(r.src), d = byId.get(r.dst);
  if (!s || !d) continue;
  s.depends_on.push(d.id);
}
// 3. 统计每个 module 的 file 数（按 module.paths 前缀）。
const files = db.prepare("SELECT path FROM nodes WHERE kind='FILE'").all();
for (const f of files) {
  for (const m of modules) if (m.paths.some((p) => f.path === p || f.path.startsWith(p.replace(/\/$/, '') + '/'))) m.files++;
}
db.close();
const head = (() => { try { const d = new DatabaseSync(dbPath); const r = d.prepare("SELECT value FROM meta WHERE key='head_sha'").get(); d.close(); return r ? r.value : ''; } catch { return ''; } })();
const graph = { meta: { repo, head, generatedAt: new Date().toISOString(), counts: { modules: modules.length, edges: modules.reduce((n, m) => n + m.depends_on.length, 0) } }, domains, modules };
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'codegraph.js'), `window.CODE_GRAPH = ${JSON.stringify(graph).replace(/</g, '\\u003c')};\n`);
// 4. Module 详情：package 聚合 + file/symbol + 出向/入向 calls + file edges。
//    按 module 分片写 code/<module>.json，避免浏览器一次加载 75k 节点。
const detailDb = new DatabaseSync(dbPath);
const fileRows = detailDb.prepare("SELECT id, path FROM nodes WHERE kind='FILE'").all();
const fileById = new Map(fileRows.map((r) => [r.id, r.path]));
const symbols = detailDb.prepare("SELECT id, name, path, kind, line, attrs FROM nodes WHERE kind IN ('FUNCTION','METHOD','TYPE','CLASS','INTERFACE')").all();
const fileLinesCache = new Map();
const docCache = new Map();
function linesOf(file) {
  if (!fileLinesCache.has(file)) {
    const abs = path.join(repo, file);
    try { fileLinesCache.set(file, fs.readFileSync(abs, 'utf8').split(/\r?\n/)); }
    catch { fileLinesCache.set(file, []); }
  }
  return fileLinesCache.get(file);
}
/** 抽取声明上方紧邻的行注释或块注释；没有就返回空串。 */
function docFor(file, line) {
  const key = file + ':' + line;
  if (docCache.has(key)) return docCache.get(key);
  const lines = linesOf(file);
  const out = [];
  let i = Number(line) - 2;
  while (i >= 0 && i < lines.length) {
    const t = lines[i].trim();
    if (t.startsWith('//')) { out.unshift(t.replace(/^\/\/\s?/, '')); i--; continue; }
    if (t.endsWith('*/')) {
      const block = [];
      let j = i;
      while (j >= 0) {
        block.unshift(lines[j].replace(/^\s*\/\*\*?/, '').replace(/\*\/\s*$/, '').replace(/^\s*\*\s?/, ''));
        if (lines[j].trim().startsWith('/*')) break;
        j--;
      }
      out.unshift(block.join(' '));
      break;
    }
    break;
  }
  const doc = out.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600);
  docCache.set(key, doc);
  return doc;
}
function signatureFor(file, line) {
  const lines = linesOf(file);
  const start = Math.max(0, Number(line) - 1);
  let out = (lines[start] || '').trim();
  // 多行声明：补到第一个 { 或最多 4 行，避免把整个函数体带进来。
  for (let i = 1; i < 4 && out && !out.includes('{') && start + i < lines.length; i++) out += ' ' + lines[start + i].trim();
  return out.replace(/\s+/g, ' ').slice(0, 320);
}
function receiverOf(attrs) {
  try { const a = JSON.parse(attrs || '{}'); return (a.receiver || '').replace(/^[A-Za-z_]\w*\s+/, '').trim(); }
  catch { return ''; }
}
const symById = new Map(symbols.map((r) => [r.id, r]));
const symByPath = new Map();
for (const s of symbols) {
  if (!symByPath.has(s.path)) symByPath.set(s.path, []);
  symByPath.get(s.path).push({ id: s.id, name: s.name, kind: s.kind, line: s.line, receiver: receiverOf(s.attrs), doc: docFor(s.path, s.line), sig: signatureFor(s.path, s.line) });
}
const imports = detailDb.prepare("SELECT src, dst FROM edges WHERE kind='imports'").all();
const calls = detailDb.prepare("SELECT src, dst FROM edges WHERE kind='calls'").all();
const relPath = (p) => path.relative(repo, p).split(path.sep).join('/');
const pkgOf = (p) => path.posix.dirname(p);
const codeDir = path.join(out, 'code');
fs.mkdirSync(codeDir, { recursive: true });
for (const m of modules) {
  const inModule = (p) => m.paths.some((x) => p === x || p.startsWith(x.replace(/\/$/, '') + '/'));
  const mfiles = fileRows.filter((f) => inModule(f.path));
  const fileSet = new Set(mfiles.map((f) => f.path));
  const packages = new Map();
  for (const f of mfiles) {
    const pkg = pkgOf(f.path);
    if (!packages.has(pkg)) packages.set(pkg, { path: pkg, files: [] });
    packages.get(pkg).files.push({ path: f.path, name: path.basename(f.path), symbols: symByPath.get(f.path) || [] });
  }
  const pkgEdges = new Map();
  const bump = (a, b, kind) => {
    if (!a || !b || a === b) return;
    const key = a + '\u0000' + b + '\u0000' + kind;
    pkgEdges.set(key, (pkgEdges.get(key) || 0) + 1);
  };
  for (const e of imports) {
    const a = fileById.get(e.src), b = fileById.get(e.dst);
    if (a && b && fileSet.has(a) && fileSet.has(b)) bump(pkgOf(a), pkgOf(b), 'imports');
  }
  for (const e of calls) {
    const a = symById.get(e.src), b = symById.get(e.dst);
    if (a && b && fileSet.has(a.path) && fileSet.has(b.path)) bump(pkgOf(a.path), pkgOf(b.path), 'calls');
  }
  const moduleDeps = (m.depends_on || []).map((id) => moduleById(id)).filter(Boolean).map((x) => ({ id: x.id.replace(/^MODULE:/, ''), label: x.label, domain: x.domain }));
  const dependents = modules.filter((x) => (x.depends_on || []).includes(m.id)).map((x) => ({ id: x.id.replace(/^MODULE:/, ''), label: x.label, domain: x.domain }));
  const moduleCalls = calls.filter((c) => { const s = symById.get(c.src); return s && fileSet.has(s.path); }).map((c) => {
    const s = symById.get(c.src), t = symById.get(c.dst);
    if (!s || !t) return null;
    const tm = moduleByPath(t.path);
    return { src: s.id, srcName: s.name, srcFile: s.path, dst: t.id, dstName: t.name, dstFile: t.path, dstModule: tm ? tm.id.replace(/^MODULE:/, '') : '', line: s.line, srcDoc: s.doc, dstDoc: t.doc, srcSig: s.sig, dstSig: t.sig };
  }).filter(Boolean);
  const moduleIncoming = calls.filter((c) => { const t = symById.get(c.dst); return t && fileSet.has(t.path); }).map((c) => {
    const s = symById.get(c.src), t = symById.get(c.dst);
    if (!s || !t) return null;
    const sm = moduleByPath(s.path);
    return { src: s.id, srcName: s.name, srcFile: s.path, srcModule: sm ? sm.id.replace(/^MODULE:/, '') : '', dst: t.id, dstName: t.name, dstFile: t.path, line: t.line, srcDoc: s.doc, dstDoc: t.doc, srcSig: s.sig, dstSig: t.sig };
  }).filter(Boolean);
  const fileEdgeMap = new Map();
  const bumpFile = (a, b, kind) => {
    if (!a || !b || a === b) return;
    const key = a + '\u0000' + b + '\u0000' + kind;
    fileEdgeMap.set(key, (fileEdgeMap.get(key) || 0) + 1);
  };
  for (const e of imports) {
    const a = fileById.get(e.src), b = fileById.get(e.dst);
    if (a && b && fileSet.has(a) && fileSet.has(b)) bumpFile(a, b, 'imports');
  }
  for (const e of calls) {
    const a = symById.get(e.src), b = symById.get(e.dst);
    if (a && b && fileSet.has(a.path) && fileSet.has(b.path)) bumpFile(a.path, b.path, 'calls');
  }
  const fileEdges = [...fileEdgeMap.entries()].map(([k, count]) => { const [src, dst, kind] = k.split('\u0000'); return { src, dst, kind, count }; });
  const detail = {
    module: { id: m.id.replace(/^MODULE:/, ''), label: m.label, domain: m.domain, paths: m.paths, contracts: m.source_contracts },
    moduleDeps, dependents,
    packages: [...packages.values()].map((p) => ({ path: p.path, files: p.files, symbols: p.files.reduce((n, f) => n + f.symbols.length, 0) })).sort((a, b) => a.path.localeCompare(b.path)),
    edges: [...pkgEdges.entries()].map(([k, count]) => { const [src, dst, kind] = k.split('\u0000'); return { src, dst, kind, count }; }),
    calls: moduleCalls,
    incoming: moduleIncoming,
    fileEdges
  };
  const name = m.id.replace(/^MODULE:/, '').replace(/[^A-Za-z0-9._-]+/g, '-');
  fs.writeFileSync(path.join(codeDir, `${name}.json`), JSON.stringify(detail));
}
detailDb.close();
console.log(`[codegraph] modules=${modules.length} edges=${graph.meta.counts.edges} files=${files.length} details=${modules.length} -> ${out}/codegraph.js`);

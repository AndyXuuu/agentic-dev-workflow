#!/usr/bin/env node
/**
 * ax-seg — Software Engineering Graph (SEG) v0.1（POC）
 *
 * 把「规范（SDD）+ 代码」物化成一张可查询的图，给 agent 一次调用拿到工程链路，
 * 而不是 grep + 逐个读文件。
 *
 * 用法：
 *   node seg.mjs index  --repo <path> [--sdd <path>] [--db <path>] [--no-code]
 *   node seg.mjs explain <ID|name> [--db <path>] [--json]
 *   node seg.mjs impact <path|ID|name> [--db <path>] [--depth 3] [--all]
 *   node seg.mjs orphans [--db <path>]
 *   node seg.mjs search <text> [--db <path>]
 *   node seg.mjs stats [--db <path>]
 *   node seg.mjs stale [--db <path>]
 *
 * 设计要点：
 * - 数据是派生索引（不是真相）：生成时记 git HEAD，查询可提示过期。
 * - 边带 confidence（exact / resolved / heuristic），默认只信前两种。
 * - 不做守护进程；增量留到 M2，本版全量重建。
 * - 仅依赖 node:sqlite + web-tree-sitter WASM（无需原生编译、无需 Go 工具链）。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { Parser, Language } from 'web-tree-sitter';

const VERSION = '0.1.0';
const SCHEMA_VERSION = '1';

// ---------------------------------------------------------------------------
// 基础工具
// ---------------------------------------------------------------------------

function die(message) {
  console.error(`seg: ${message}`);
  process.exit(2);
}

function info(message) {
  console.error(`seg: ${message}`);
}

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

function sha1(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);
}

function rel(root, file) {
  return path.relative(root, file).split(path.sep).join('/');
}

function nodeId(kind, key) {
  return `${kind}:${key}`;
}

function stripQuotes(text) {
  return String(text || '').replace(/^["'`]|["'`]$/g, '').trim();
}

/** 递归收集文件名（优先 git ls-files，含未跟踪文件；无 git 时退化为遍历）。 */
function listRepoFiles(repo, { includeUntracked = true } = {}) {
  let files = [];
  const ls = run('git', ['ls-files', '-z'], repo);
  if (ls.status === 0) {
    files = ls.stdout.split('\0').filter(Boolean);
    if (includeUntracked) {
      const untracked = run('git', ['ls-files', '-z', '--others', '--exclude-standard'], repo);
      if (untracked.status === 0) {
        files.push(...untracked.stdout.split('\0').filter(Boolean));
      }
    }
  } else {
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else files.push(rel(repo, full));
      }
    };
    walk(repo);
  }
  return [...new Set(files)];
}

const CODE_EXT = {
  '.go': 'go',
  '.ts': 'typescript',
  '.tsx': 'tsx',
  '.js': 'javascript',
  '.jsx': 'javascript',
};

const SKIP_DIRS = /^(node_modules|vendor|dist|build|target|\.git|\.seg|\.next|coverage|third_party)\//;

// ---------------------------------------------------------------------------
// SQLite
// ---------------------------------------------------------------------------

function openDb(dbPath, { reset = false } = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  if (reset && fs.existsSync(dbPath)) fs.rmSync(dbPath, { force: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS nodes (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, layer TEXT NOT NULL,
      name TEXT NOT NULL, path TEXT, line INTEGER,
      owner TEXT, status TEXT, attrs TEXT
    );
    CREATE TABLE IF NOT EXISTS edges (
      src TEXT NOT NULL, kind TEXT NOT NULL, dst TEXT NOT NULL,
      confidence TEXT NOT NULL DEFAULT 'exact', evidence TEXT,
      PRIMARY KEY (src, kind, dst)
    );
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
    CREATE INDEX IF NOT EXISTS idx_edges_src ON edges(src);
    CREATE INDEX IF NOT EXISTS idx_edges_dst ON edges(dst);
    CREATE INDEX IF NOT EXISTS idx_nodes_kind ON nodes(kind);
    CREATE INDEX IF NOT EXISTS idx_nodes_path ON nodes(path);
  `);
  try {
    db.exec('CREATE VIRTUAL TABLE IF NOT EXISTS nodes_fts USING fts5(id, name, path);');
  } catch {
    /* FTS5 不可用时回退 LIKE */
  }
  return db;
}

// ---------------------------------------------------------------------------
// tree-sitter
// ---------------------------------------------------------------------------

let TS = null;

async function initParsers(packageDir) {
  await Parser.init();
  const wasmDir = path.join(packageDir, 'node_modules/tree-sitter-wasms/out');
  const lang = async (name) => {
    const file = path.join(wasmDir, `tree-sitter-${name}.wasm`);
    if (!fs.existsSync(file)) return null;
    const language = await Language.load(file);
    const parser = new Parser();
    parser.setLanguage(language);
    return parser;
  };
  TS = {
    go: await lang('go'),
    typescript: await lang('typescript'),
    tsx: await lang('tsx'),
    javascript: await lang('javascript'),
  };
}

function walkTree(node, visit) {
  visit(node);
  for (const child of node.children) walkTree(child, visit);
}

function fieldText(node, field) {
  const child = node.childForFieldName(field);
  return child ? child.text : null;
}

// ---------------------------------------------------------------------------
// Go 解析
// ---------------------------------------------------------------------------

function parseGo(file, relPath, text, pkgSymbols) {
  const tree = TS.go.parse(text);
  const out = {
    file: relPath,
    package: null,
    imports: [], // {alias, importPath}
    symbols: [], // {name, kind, line, receiver, receiverType}
    calls: [], // {caller, callee, qualifier, line}
    routes: [], // {method, path, handler, line}
    locals: new Map(), // funcName → Map<var, typeName>（参数 + var/short 声明）
  };
  let currentFunc = null;
  let currentInterface = null;

  const typeOf = (typeNode) => {
    if (!typeNode) return null;
    let text = typeNode.text;
    text = text.replace(/^\*+/, '').replace(/^\[\]/, '').replace(/^map\[[^\]]*\]/, '');
    const parts = text.split('.');
    return parts[parts.length - 1].trim();
  };
  const recordParamList = (paramsNode, target) => {
    if (!paramsNode) return;
    for (const child of paramsNode.children) {
      if (child.type === 'parameter' || child.type === 'variadic_parameter_declaration') {
        const typeNode = child.childForFieldName('type');
        const typeName = typeOf(typeNode);
        if (!typeName) continue;
        for (const nameNode of child.namedChildren || []) {
          if (nameNode.type === 'identifier' && nameNode !== typeNode) target.set(nameNode.text, typeName);
        }
      }
    }
  };
  const inferAssignedType = (exprNode, locals) => {
    if (!exprNode) return null;
    const text = exprNode.text;
    if (exprNode.type === 'unary_expression' && text.startsWith('&')) {
      return inferAssignedType(exprNode.namedChildren[0], locals);
    }
    if (exprNode.type === 'composite_literal') {
      const typeNode = exprNode.childForFieldName('type');
      return typeOf(typeNode);
    }
    if (exprNode.type === 'call_expression') {
      const fn = exprNode.childForFieldName('function');
      if (fn && fn.type === 'identifier') {
        const name = fn.text;
        if (name.startsWith('New') && name.length > 3) return name.slice(3);
        return locals.get(name) || null;
      }
      if (fn && fn.type === 'selector_expression') {
        const field = fn.childForFieldName('field');
        if (field && field.text.startsWith('New') && field.text.length > 3) return field.text.slice(3);
      }
    }
    if (exprNode.type === 'identifier') return locals.get(text) || null;
    return null;
  };
  const currentLocals = () => {
    if (!currentFunc) return new Map();
    if (!out.locals.has(currentFunc)) out.locals.set(currentFunc, new Map());
    return out.locals.get(currentFunc);
  };

  walkTree(tree.rootNode, (node) => {
    switch (node.type) {
      case 'package_clause': {
        for (const child of node.children) {
          if (child.type === 'package_identifier') out.package = child.text;
        }
        break;
      }
      case 'import_spec': {
        const importPath = stripQuotes(fieldText(node, 'path') || '');
        const nameNode = node.childForFieldName('name');
        const alias = nameNode ? nameNode.text : path.posix.basename(importPath);
        out.imports.push({ alias, importPath });
        break;
      }
      case 'function_declaration': {
        const name = fieldText(node, 'name');
        if (name) {
          out.symbols.push({ name, kind: 'function', line: node.startPosition.row + 1, receiver: null, receiverType: null });
          currentFunc = name;
          const params = node.childForFieldName('parameters');
          recordParamList(params, currentLocals());
        }
        break;
      }
      case 'method_declaration': {
        const name = fieldText(node, 'name');
        const receiver = fieldText(node, 'receiver');
        if (name) {
          const receiverText = receiver ? receiver.replace(/[()*]/g, '').trim() : null;
          const receiverType = receiverText ? receiverText.split(/\s+/).pop() : null;
          out.symbols.push({
            name,
            kind: 'method',
            line: node.startPosition.row + 1,
            receiver: receiverText,
            receiverType,
          });
          currentFunc = name;
          const params = node.childForFieldName('parameters');
          recordParamList(params, currentLocals());
        }
        break;
      }
      case 'short_var_declaration': {
        const locals = currentLocals();
        const left = node.childForFieldName('left');
        const right = node.childForFieldName('right');
        if (left && right) {
          const leftIds = (left.namedChildren || []).filter((child) => child.type === 'identifier');
          const rights = right.namedChildren || [];
          for (let index = 0; index < leftIds.length; index += 1) {
            const typeName = inferAssignedType(rights[index], locals);
            if (typeName) locals.set(leftIds[index].text, typeName);
          }
        }
        break;
      }
      case 'var_spec': {
        const locals = currentLocals();
        const typeNode = node.childForFieldName('type');
        const typeName = typeOf(typeNode);
        if (typeName) {
          for (const nameNode of node.namedChildren || []) {
            if (nameNode.type === 'identifier') locals.set(nameNode.text, typeName);
          }
        }
        break;
      }
      case 'type_spec': {
        const name = fieldText(node, 'name');
        const typeNode = node.childForFieldName('type');
        if (name && typeNode) {
          currentInterface = typeNode.type === 'interface_type' ? name : null;
          out.symbols.push({
            name,
            kind: typeNode.type === 'interface_type' ? 'interface' : 'type',
            line: node.startPosition.row + 1,
            receiver: null,
            receiverType: typeNode.type === 'interface_type' ? name : null,
          });
        }
        break;
      }
      case 'method_elem': {
        if (!currentInterface) break;
        const nameNode = node.childForFieldName('name') || node.namedChildren.find((child) => child.type === 'field_identifier');
        if (nameNode) {
          out.symbols.push({
            name: nameNode.text,
            kind: 'interface_method',
            line: node.startPosition.row + 1,
            receiver: currentInterface,
            receiverType: currentInterface,
          });
        }
        break;
      }
      case 'call_expression': {
        if (!currentFunc) break;
        const fn = node.childForFieldName('function');
        if (!fn) break;
        if (fn.type === 'identifier') {
          out.calls.push({ caller: currentFunc, callee: fn.text, qualifier: null, line: node.startPosition.row + 1 });
        } else if (fn.type === 'selector_expression') {
          const operand = fn.childForFieldName('operand');
          const field = fn.childForFieldName('field');
          if (operand && field && operand.type === 'identifier') {
            out.calls.push({
              caller: currentFunc,
              callee: field.text,
              qualifier: operand.text,
              line: node.startPosition.row + 1,
            });
          }
        }
        break;
      }
      default:
        break;
    }

    // Gin / net-http 路由：r.GET("/x", handler) / mux.HandleFunc(...)
    if (node.type === 'call_expression') {
      const fn = node.childForFieldName('function');
      const argList = node.childForFieldName('arguments');
      if (fn && fn.type === 'selector_expression' && argList) {
        const methodNode = fn.childForFieldName('field');
        const args = argList.namedChildren || [];
        const method = methodNode ? methodNode.text : '';
        const httpVerbs = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS', 'Any', 'Handle', 'HandleFunc'];
        if (httpVerbs.includes(method) && args.length >= 1) {
          const routePath = stripQuotes(args[0].text || '');
          const handler = args[1] ? (args[1].text || '').replace(/[()]/g, '').trim() : '';
          if (routePath.startsWith('/')) {
            out.routes.push({
              method: method === 'HandleFunc' || method === 'Handle' ? 'ANY' : method.toUpperCase(),
              path: routePath,
              handler,
              line: node.startPosition.row + 1,
            });
          }
        }
      }
    }
  });

  return out;
}

// ---------------------------------------------------------------------------
// TypeScript / TSX / JS 解析
// ---------------------------------------------------------------------------

let TS_ALIASES = []; // {pattern, baseDir, targets:[...]}

function parseJsonLoose(text) {
  const cleaned = text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function loadTsAliases(repo) {
  const configs = [];
  const candidates = ['tsconfig.json'];
  try {
    for (const entry of fs.readdirSync(repo, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) candidates.push(`${entry.name}/tsconfig.json`);
    }
  } catch {
    return [];
  }
  for (const candidate of candidates) {
    const file = path.join(repo, candidate);
    if (!fs.existsSync(file)) continue;
    const data = parseJsonLoose(fs.readFileSync(file, 'utf8'));
    if (!data || !data.compilerOptions) continue;
    const options = data.compilerOptions;
    const baseDir = path.posix.normalize(path.posix.join(path.posix.dirname(candidate), options.baseUrl || '.'));
    for (const [pattern, targets] of Object.entries(options.paths || {})) {
      configs.push({ pattern, baseDir, targets: Array.isArray(targets) ? targets : [targets] });
    }
  }
  return configs;
}

function resolveCandidate(base) {
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}/index.ts`, `${base}/index.tsx`];
  return candidates.find((item) => repoFilesSetGlobal.has(item)) || null;
}

let repoFilesSetGlobal = new Set();

function tsImportTargets(relPath, repoFilesSet, spec) {
  // 相对路径：./x、../x，补全扩展名与 index
  if (spec.startsWith('.')) {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), spec));
    const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}/index.ts`, `${base}/index.tsx`];
    return candidates.find((item) => repoFilesSet.has(item)) || null;
  }
  // tsconfig paths 别名：@/* → src/*
  for (const alias of TS_ALIASES) {
    const wildcard = alias.pattern.includes('*') ? alias.pattern.split('*')[0] : alias.pattern;
    if (!spec.startsWith(wildcard)) continue;
    const rest = alias.pattern.includes('*') ? spec.slice(wildcard.length) : '';
    for (const target of alias.targets) {
      const resolved = path.posix.normalize(path.posix.join(alias.baseDir, target.replace('*', rest)));
      const found = resolveCandidate(resolved);
      if (found) return found;
    }
  }
  return null;
}

function parseTs(file, relPath, text, parser, repoFilesSet) {
  const tree = parser.parse(text);
  const out = {
    file: relPath,
    imports: [], // {local, imported, source, target}
    symbols: [], // {name, kind, line}
    calls: [], // {caller, callee, qualifier, line}
    renders: [], // {caller, component}
    routes: [], // {method, path, handler, line}
    isRouteFile: false,
  };
  let currentFunc = null;

  const handleDecl = (node, kind) => {
    const name = fieldText(node, 'name');
    if (!name) return;
    out.symbols.push({ name, kind, line: node.startPosition.row + 1 });
    currentFunc = name;
  };

  walkTree(tree.rootNode, (node) => {
    switch (node.type) {
      case 'import_statement': {
        const sourceNode = node.childForFieldName('source');
        const source = stripQuotes(sourceNode ? sourceNode.text : '');
        const target = tsImportTargets(relPath, repoFilesSet, source);
        const clause = node.children.find((child) => child.type === 'import_clause');
        if (clause) {
          for (const child of clause.children) {
            if (child.type === 'identifier') {
              out.imports.push({ local: child.text, imported: 'default', source, target });
            } else if (child.type === 'named_imports') {
              for (const spec of child.namedChildren || []) {
                if (spec.type !== 'import_specifier') continue;
                const imported = fieldText(spec, 'name') || spec.text;
                const local = fieldText(spec, 'alias') || imported;
                out.imports.push({ local, imported, source, target });
              }
            }
          }
        } else if (source) {
          out.imports.push({ local: null, imported: null, source, target });
        }
        break;
      }
      case 'function_declaration':
        handleDecl(node, 'function');
        break;
      case 'class_declaration':
        handleDecl(node, 'class');
        break;
      case 'interface_declaration':
        handleDecl(node, 'interface');
        break;
      case 'type_alias_declaration':
        handleDecl(node, 'type');
        break;
      case 'method_definition': {
        if (!currentFunc) {
          const name = fieldText(node, 'name');
          if (name) out.symbols.push({ name, kind: 'method', line: node.startPosition.row + 1 });
        }
        break;
      }
      case 'lexical_declaration': {
        for (const child of node.children) {
          if (child.type !== 'variable_declarator') continue;
          const name = fieldText(child, 'name');
          const value = child.childForFieldName('value');
          if (name && value && (value.type === 'arrow_function' || value.type === 'function_expression')) {
            out.symbols.push({ name, kind: 'function', line: node.startPosition.row + 1 });
            currentFunc = name;
          }
        }
        break;
      }
      case 'call_expression': {
        if (!currentFunc) break;
        const fn = node.childForFieldName('function');
        if (!fn) break;
        if (fn.type === 'identifier') {
          out.calls.push({ caller: currentFunc, callee: fn.text, qualifier: null, line: node.startPosition.row + 1 });
        } else if (fn.type === 'member_expression') {
          const object = fieldText(fn, 'object');
          const property = fieldText(fn, 'property');
          if (object && property) {
            out.calls.push({ caller: currentFunc, callee: property, qualifier: object, line: node.startPosition.row + 1 });
          }
        }
        break;
      }
      case 'jsx_opening_element':
      case 'jsx_self_closing_element': {
        const nameNode = node.childForFieldName('name');
        if (nameNode && currentFunc) {
          const component = nameNode.text;
          if (/^[A-Z]/.test(component)) out.renders.push({ caller: currentFunc, component });
        }
        break;
      }
      default:
        break;
    }
  });

  // Next.js / SvelteKit 风格的约定式路由（POC 只认 Next app/pages）
  const m = relPath.match(/^(?:src\/)?app\/(.*)\/route\.(?:ts|js|tsx)$/);
  const m2 = relPath.match(/^(?:src\/)?pages\/api\/(.*)\.(?:ts|js)$/);
  if (m || m2) {
    out.isRouteFile = true;
    const suffix = m ? m[1] : m2[1];
    out.routes.push({
      method: 'ANY',
      path: `/${suffix.replace(/\[([^\]]+)\]/g, ':$1')}`,
      handler: relPath,
      line: 1,
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// SDD 解析（兼容 v0.4 兼容布局与 v0.5）
// ---------------------------------------------------------------------------

function parseManifest(sddDir) {
  const file = path.join(sddDir, 'manifest.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function asList(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') {
    for (const key of ['domains', 'modules', 'items', 'entries']) {
      if (Array.isArray(value[key])) return value[key];
    }
  }
  return [];
}

/** 扫描 markdown 里的稳定 ID。 */
function findIds(text) {
  const ids = new Set();
  for (const pattern of [/\bREQ-[A-Z0-9][A-Z0-9-]*\b/g, /\bCAP-[A-Z0-9][A-Z0-9-]*\b/g]) {
    for (const match of text.matchAll(pattern)) ids.add(match[0]);
  }
  return [...ids];
}

/** 按二级标题切块，返回 [{heading, body, line}]。 */
function splitSections(text, level = 2) {
  const lines = text.split('\n');
  const sections = [];
  let current = null;
  const prefix = '#'.repeat(level);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(/^(#{1,6})\s+(.*)$/);
    if (match && match[1] === prefix) {
      if (current) sections.push(current);
      current = { heading: match[2].trim(), body: [], line: index + 1 };
    } else if (current) {
      current.body.push(line);
    }
  }
  if (current) sections.push(current);
  return sections.map((section) => ({ ...section, body: section.body.join('\n') }));
}

function parseSdd(sddDir) {
  const sdd = {
    manifest: parseManifest(sddDir),
    domains: [], // {id, label, owner, status, role, purpose, modules, dependsOn, paths}
    modules: [], // {id, label, owner, status, role, purpose, paths, dependsOn, sourceContracts}
    artifacts: [],
    accs: [], // {id, title, file, line, evidence: [], tstRefs: [], protects: [], text}
    tsts: [], // {id, title, file, line, protects: [], verification: [], evidence level}
    units: [], // {id, file, stage, closure, evidence}
    contracts: [], // {id, file, title}
    slices: [], // {id, file, accIds, tstIds}
    reqs: new Set(),
    caps: new Set(),
  };

  // 1) 索引与域元数据
  const domainEntries = asList(readJson(path.join(sddDir, 'index/domains.json')));
  for (const entry of domainEntries) {
    if (!entry || !entry.id) continue;
    sdd.domains.push({
      id: entry.id,
      label: entry.label || entry.id,
      owner: entry.owner || null,
      status: entry.status || null,
      role: entry.role || null,
      purpose: entry.purpose || null,
      modules: entry.modules || [],
      dependsOn: entry.depends_on || [],
      paths: entry.paths || [],
    });
  }

  const walkDomains = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkDomains(full);
      else if (entry.name === 'domain.json') {
        const data = readJson(full);
        if (!data || !data.id) continue;
        // 同名域以 domain.json 为准（更详细）
        const existing = sdd.domains.find((item) => item.id === data.id);
        const parsed = {
          id: data.id,
          label: data.label || data.id,
          owner: data.owner || null,
          status: data.status || null,
          role: data.role || null,
          purpose: data.purpose || null,
          modules: Array.isArray(data.modules) ? data.modules : [],
          dependsOn: Array.isArray(data.depends_on) ? data.depends_on : [],
          paths: [],
        };
        if (existing) Object.assign(existing, parsed);
        else sdd.domains.push(parsed);
      }
    }
  };
  walkDomains(path.join(sddDir, 'domains'));

  const moduleEntries = asList(readJson(path.join(sddDir, 'index/modules.json')));
  for (const entry of moduleEntries) {
    if (!entry || !entry.id) continue;
    sdd.modules.push({
      id: entry.id,
      label: entry.label || entry.id,
      owner: entry.owner || null,
      status: entry.status || null,
      role: entry.role || null,
      purpose: entry.purpose || null,
      paths: Array.isArray(entry.paths) ? entry.paths : [],
      dependsOn: Array.isArray(entry.depends_on) ? entry.depends_on : [],
      sourceContracts: entry.source_contracts || [],
      domain: entry.domain || null,
    });
  }

  // 2) manifest artifacts（显式引用边）
  if (sdd.manifest && Array.isArray(sdd.manifest.artifacts)) {
    for (const artifact of sdd.manifest.artifacts) {
      if (!artifact || !artifact.id) continue;
      sdd.artifacts.push({
        id: artifact.id,
        kind: artifact.kind || 'artifact',
        path: artifact.path || null,
        status: artifact.status || null,
        owner: artifact.owner || null,
        references: Array.isArray(artifact.references) ? artifact.references : [],
      });
    }
  }

  // 3) 规范文件：acceptance / delivery / contracts / slices / specs / domains/*/spec.md
  const mdFiles = listRepoFiles(sddDir).filter((file) => file.endsWith('.md'));
  for (const file of mdFiles) {
    const abs = path.join(sddDir, file);
    let text = '';
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    if (!text) continue;
    for (const id of findIds(text)) {
      if (id.startsWith('REQ-')) sdd.reqs.add(id);
      else if (id.startsWith('CAP-')) sdd.caps.add(id);
    }

    const sections = splitSections(text, 2);
    for (const section of sections) {
      const heading = section.heading;
      const accMatch = heading.match(/^(ORACLE|ACC)-([A-Z0-9-]+)/);
      if (accMatch) {
        const id = `${accMatch[1]}-${accMatch[2]}`;
        const evidence = [];
        const tstRefs = new Set();
        const protects = new Set();
        for (const line of section.body.split('\n')) {
          const evidenceMatch = line.match(/^\s*Evidence\s*[:：]\s*(.+)$/i);
          if (evidenceMatch) evidence.push(evidenceMatch[1].trim());
          for (const match of line.matchAll(/\bTST-[A-Z0-9][A-Z0-9-]*\b/g)) tstRefs.add(match[0]);
          const protectsMatch = line.match(/^\s*Protects\s*[:：]?\s*(.+)$/i);
          if (protectsMatch) {
            for (const match of protectsMatch[1].matchAll(/\b(?:REQ|CAP)-[A-Z0-9][A-Z0-9-]*\b/g)) protects.add(match[0]);
          }
        }
        sdd.accs.push({
          id,
          kind: accMatch[1] === 'ORACLE' ? 'ORACLE' : 'ACC',
          title: section.heading.replace(/^(ORACLE|ACC)-[A-Z0-9-]+\s*[—:-]?\s*/, ''),
          file,
          line: section.line,
          evidence,
          tstRefs: [...tstRefs],
          protects: [...protects],
          evidenceLevel: (section.body.match(/Evidence level\s*[:：]\s*`?(automated|manual|unverified)/i) || [])[1] || null,
        });
        continue;
      }
      const tstMatch = heading.match(/^(TST|TEST|TESTPLAN)-([A-Z0-9-]+)/);
      if (tstMatch) {
        const id = `${tstMatch[1]}-${tstMatch[2]}`;
        const protects = []; // ACC/ORACLE 目标
        const protectsOther = []; // REQ/CAP/FLOW 等
        const verification = [];
        for (const line of section.body.split('\n')) {
          const protectsMatch = line.match(/^\s*Protects\s*[:：]\s*(.+)$/i);
          const inlineProtects = line.match(/^\s*(?:[-*]\s*)?Protects\b\s+(.+)$/i);
          const bullet = line.match(/^\s*[-*]\s+(.+)$/);
          const scope = protectsMatch ? protectsMatch[1] : inlineProtects ? inlineProtects[1] : bullet ? bullet[1] : '';
          for (const match of scope.matchAll(/\b(?:ACC|ORACLE)-[A-Z0-9][A-Z0-9-]*\b/g)) protects.push(match[0]);
          for (const match of scope.matchAll(/\b(?:REQ|CAP|FLOW)-[A-Z0-9][A-Z0-9-]*\b/g)) protectsOther.push(match[0]);
          const verifyMatch = line.match(/^\s*Verification\s*[:：]\s*(.+)$/i);
          if (verifyMatch) verification.push(verifyMatch[1].trim());
          // 反引号命令（test-flow 的 Evidence and verification 段）
          for (const command of line.matchAll(/`((?:go|npm|npx|make|node|pytest|bun)[^`]*)`/g)) {
            verification.push(command[1].trim());
          }
        }
        sdd.tsts.push({
          id,
          kind: 'TST',
          title: section.heading.replace(/^(TST|TEST|TESTPLAN)-[A-Z0-9-]+\s*[—:-]?\s*/, ''),
          file,
          line: section.line,
          protects,
          protectsOther,
          verification: [...new Set(verification)],
          source: /test-flow\.md$/.test(file) ? 'test-flow' : 'oracle',
        });
        continue;
      }
    }

    // 交付账本：UNIT 表格行（Unit ID | Kind | Stage | Source | Evidence | Closure）
    if (file.startsWith('delivery/')) {
      const lines = text.split('\n');
      let header = null;
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index].trim();
        if (!line.startsWith('|')) continue;
        const cells = line.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
        if (cells.some((cell) => /^unit id$/i.test(cell))) {
          header = cells.map((cell) => cell.toLowerCase());
          continue;
        }
        if (!header) continue;
        const first = cells[0] || '';
        if (!/^`?UNIT-[A-Z0-9][A-Z0-9-]*`?$/.test(first)) continue;
        const id = first.replace(/`/g, '');
        const get = (name) => {
          const idx = header.findIndex((cell) => cell.includes(name));
          return idx >= 0 ? (cells[idx] || '').replace(/`/g, '') : null;
        };
        sdd.units.push({ id, file, line: index + 1, stage: get('stage'), closure: get('closure'), evidence: get('evidence') });
      }
    }

    // 合同
    if (file.startsWith('contracts/')) {
      const firstHeading = (text.match(/^#\s+(.+)$/m) || [])[1] || path.posix.basename(file, '.md');
      const idMatch = firstHeading.match(/\bS2-[A-Za-z0-9-]+/) || file.match(/\bS2-[A-Za-z0-9-]+/);
      sdd.contracts.push({ id: idMatch ? idMatch[0] : path.posix.basename(file, '.md'), title: firstHeading.trim(), file });
    }

    // v0.5 切片与领域规范
    const sliceMatch = file.match(/^slices\/([^/]+)\/(spec|oracle|test)\.md$/);
    if (sliceMatch) {
      const sliceId = sliceMatch[1];
      let slice = sdd.slices.find((item) => item.id === sliceId);
      if (!slice) {
        slice = { id: sliceId, file: `slices/${sliceId}/spec.md`, accIds: [], tstIds: [] };
        sdd.slices.push(slice);
      }
      for (const match of text.matchAll(/\b(?:ACC|ORACLE)-[A-Z0-9][A-Z0-9-]*\b/g)) slice.accIds.push(match[0]);
      for (const match of text.matchAll(/\bTST-[A-Z0-9][A-Z0-9-]*\b/g)) slice.tstIds.push(match[0]);
      slice.accIds = [...new Set(slice.accIds)];
      slice.tstIds = [...new Set(slice.tstIds)];
    }
  }

  // 交付账本 JSON（v0.4 兼容布局）：units[].evidence[] → path/command
  let deliveryFiles = [];
  try {
    deliveryFiles = fs.readdirSync(path.join(sddDir, 'delivery')).filter((file) => file.endsWith('.json'));
  } catch {
    deliveryFiles = [];
  }
  for (const file of deliveryFiles) {
    const data = readJson(path.join(sddDir, 'delivery', file));
    if (!data || !Array.isArray(data.units)) continue;
    for (const unit of data.units) {
      if (!unit || !unit.id) continue;
      const evidence = Array.isArray(unit.evidence) ? unit.evidence : [];
      sdd.units.push({
        id: unit.id,
        file: `delivery/${file}`,
        line: null,
        stage: unit.stage || null,
        closure: unit.stage === 'delivery' ? 'done' : unit.stage,
        kind: unit.kind || null,
        domain: data.domain || null,
        sourceRef: unit.source && unit.source.ref ? unit.source.ref : null,
        sourceDoc: unit.source && unit.source.doc ? unit.source.doc : null,
        evidencePaths: evidence.filter((item) => item.kind === 'path').map((item) => item.ref),
        evidenceCommands: evidence.filter((item) => item.kind === 'command').map((item) => item.ref),
      });
    }
  }

  return sdd;
}

// ---------------------------------------------------------------------------
// 索引构建
// ---------------------------------------------------------------------------

function insertNode(db, node) {
  db.prepare(
    `INSERT INTO nodes (id, kind, layer, name, path, line, owner, status, attrs)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET kind=excluded.kind, name=excluded.name, path=excluded.path,
       line=excluded.line, owner=excluded.owner, status=excluded.status, attrs=excluded.attrs`,
  ).run(
    node.id,
    node.kind,
    node.layer || 'code',
    node.name || '',
    node.path || null,
    node.line || null,
    node.owner || null,
    node.status || null,
    JSON.stringify(node.attrs || {}),
  );
}

function insertEdge(db, edge) {
  if (!edge.src || !edge.dst || edge.src === edge.dst) return;
  db.prepare(
    `INSERT INTO edges (src, kind, dst, confidence, evidence) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(src, kind, dst) DO UPDATE SET confidence=excluded.confidence, evidence=excluded.evidence`,
  ).run(edge.src, edge.kind, edge.dst, edge.confidence || 'exact', edge.evidence || null);
}

function gitSignature(repo) {
  const head = run('git', ['rev-parse', 'HEAD'], repo);
  const status = run('git', ['status', '--porcelain', '--', 'sdd', 'apps', 'src', 'pkg', 'internal', 'cmd', 'web', 'packages'], repo);
  return {
    head: head.status === 0 ? head.stdout.trim() : '',
    dirty: status.status === 0 ? sha1(status.stdout) : '',
    changedFiles: status.status === 0 ? status.stdout.split('\n').filter(Boolean).length : 0,
  };
}

function buildIndex({ repo, sddDir, dbPath, withCode = true, packageDir }) {
  const started = Date.now();
  const db = openDb(dbPath, { reset: true });
  const stats = { nodes: 0, edges: 0, files: 0, codeFiles: 0 };
  const insertNodeTx = (node) => {
    insertNode(db, node);
    stats.nodes += 1;
  };
  const insertEdgeTx = (edge) => {
    insertEdge(db, edge);
    stats.edges += 1;
  };

  // ---------- SDD ----------
  const sdd = parseSdd(sddDir);
  for (const domain of sdd.domains) {
    insertNodeTx({
      id: nodeId('DOMAIN', domain.id),
      kind: 'DOMAIN',
      layer: 'spec',
      name: domain.label || domain.id,
      owner: domain.owner,
      status: domain.status,
      attrs: { role: domain.role, purpose: domain.purpose, depends_on: domain.dependsOn },
    });
  }
  for (const domain of sdd.domains) {
    for (const moduleId of domain.modules || []) {
      insertEdgeTx({ src: nodeId('DOMAIN', domain.id), kind: 'contains', dst: nodeId('MODULE', moduleId), confidence: 'exact' });
    }
    for (const dep of domain.dependsOn || []) {
      insertEdgeTx({ src: nodeId('DOMAIN', domain.id), kind: 'depends_on', dst: nodeId('DOMAIN', dep), confidence: 'resolved' });
    }
  }

  for (const module of sdd.modules) {
    insertNodeTx({
      id: nodeId('MODULE', module.id),
      kind: 'MODULE',
      layer: 'spec',
      name: module.label || module.id,
      owner: module.owner,
      status: module.status,
      attrs: { role: module.role, purpose: module.purpose, paths: module.paths },
    });
    for (const dep of module.dependsOn || []) {
      insertEdgeTx({ src: nodeId('MODULE', module.id), kind: 'depends_on', dst: nodeId('MODULE', dep), confidence: 'resolved' });
    }
  }

  for (const artifact of sdd.artifacts) {
    insertNodeTx({
      id: nodeId('ARTIFACT', artifact.id),
      kind: 'ARTIFACT',
      layer: 'spec',
      name: artifact.id,
      path: artifact.path,
      owner: artifact.owner,
      status: artifact.status,
      attrs: { artifact_kind: artifact.kind },
    });
    for (const reference of artifact.references) {
      insertEdgeTx({ src: nodeId('ARTIFACT', artifact.id), kind: 'references', dst: nodeId('ARTIFACT', reference), confidence: 'exact' });
    }
  }

  const accIdFor = (id) => {
    const normalized = id.replace(/^ORACLE-/, 'ACC-');
    return nodeId('ACC', normalized);
  };
  for (const acc of sdd.accs) {
    const id = accIdFor(acc.id);
    insertNodeTx({
      id,
      kind: 'ACC',
      layer: 'spec',
      name: acc.title || acc.id,
      path: acc.file,
      line: acc.line,
      status: null,
      attrs: { oracle_id: acc.id, evidence_level: acc.evidenceLevel, protects: acc.protects },
    });
    insertEdgeTx({ src: nodeId('FILE', `sdd/${acc.file}`), kind: 'contains', dst: id, confidence: 'exact', evidence: acc.file });
    for (const tst of acc.tstRefs) {
      const targetId = nodeId('TST', tst);
      if (!db.prepare('SELECT 1 FROM nodes WHERE id = ?').get(targetId)) {
        insertNodeTx({ id: targetId, kind: 'TST', layer: 'spec', name: tst, attrs: { placeholder: true } });
      }
      insertEdgeTx({ src: id, kind: 'covered_by', dst: targetId, confidence: 'resolved', evidence: acc.file });
    }
    for (const target of acc.protects) {
      const kind = target.startsWith('CAP-') ? 'CAP' : target.startsWith('REQ-') ? 'REQ' : 'ARTIFACT';
      insertEdgeTx({ src: id, kind: 'protects', dst: nodeId(kind, target), confidence: 'resolved', evidence: acc.file });
    }
    for (const [index, command] of acc.evidence.entries()) {
      const evidenceId = nodeId('EVIDENCE', sha1(`${acc.id}:${index}:${command}`));
      insertNodeTx({
        id: evidenceId,
        kind: 'EVIDENCE',
        layer: 'evidence',
        name: command.slice(0, 160),
        path: acc.file,
        attrs: { command },
      });
      insertEdgeTx({ src: id, kind: 'evidenced_by', dst: evidenceId, confidence: 'exact', evidence: acc.file });
    }
  }

  for (const tst of sdd.tsts) {
    const id = nodeId('TST', tst.id);
    insertNodeTx({
      id,
      kind: 'TST',
      layer: 'spec',
      name: tst.title || tst.id,
      path: tst.file,
      line: tst.line,
      attrs: { verification: tst.verification },
    });
    insertEdgeTx({ src: nodeId('FILE', `sdd/${tst.file}`), kind: 'contains', dst: id, confidence: 'exact' });
    for (const acc of tst.protects) {
      const targetId = accIdFor(acc);
      if (!db.prepare('SELECT 1 FROM nodes WHERE id = ?').get(targetId)) {
        insertNodeTx({ id: targetId, kind: 'ACC', layer: 'spec', name: acc, attrs: { placeholder: true, oracle_id: acc } });
      }
      insertEdgeTx({ src: id, kind: 'verifies', dst: targetId, confidence: 'exact', evidence: tst.file });
    }
    for (const other of tst.protectsOther || []) {
      const kind = other.startsWith('REQ-') ? 'REQ' : other.startsWith('CAP-') ? 'CAP' : 'FLOW';
      const targetId = nodeId(kind, other);
      if (!db.prepare('SELECT 1 FROM nodes WHERE id = ?').get(targetId)) {
        insertNodeTx({ id: targetId, kind, layer: 'spec', name: other, attrs: { placeholder: true } });
      }
      insertEdgeTx({ src: id, kind: 'protects', dst: targetId, confidence: 'resolved', evidence: tst.file });
    }
    for (const command of tst.verification) {
      const evidenceId = nodeId('EVIDENCE', sha1(`${tst.id}:${command}`));
      insertNodeTx({ id: evidenceId, kind: 'EVIDENCE', layer: 'evidence', name: command.slice(0, 160), path: tst.file, attrs: { command } });
      insertEdgeTx({ src: id, kind: 'evidenced_by', dst: evidenceId, confidence: 'exact', evidence: tst.file });
    }
  }

  for (const unit of sdd.units) {
    insertNodeTx({
      id: nodeId('UNIT', unit.id),
      kind: 'UNIT',
      layer: 'evidence',
      name: unit.id,
      path: `sdd/${unit.file}`,
      attrs: { stage: unit.stage, closure: unit.closure, kind: unit.kind, domain: unit.domain, source: unit.sourceRef },
    });
    if (unit.sourceRef) {
      const kind = unit.sourceRef.startsWith('REQ-') ? 'REQ' : unit.sourceRef.startsWith('ACC-') ? 'ACC' : null;
      if (kind) insertEdgeTx({ src: nodeId('UNIT', unit.id), kind: 'evidences', dst: nodeId(kind, unit.sourceRef), confidence: 'resolved', evidence: unit.file });
    }
    for (const pathRef of unit.evidencePaths || []) {
      insertEdgeTx({ src: nodeId('UNIT', unit.id), kind: 'evidenced_by_path', dst: nodeId('FILE', pathRef), confidence: 'exact', evidence: unit.file });
    }
    for (const command of unit.evidenceCommands || []) {
      const evidenceId = nodeId('EVIDENCE', sha1(`${unit.id}:${command}`));
      insertNodeTx({ id: evidenceId, kind: 'EVIDENCE', layer: 'evidence', name: command.slice(0, 160), path: unit.file, attrs: { command } });
      insertEdgeTx({ src: nodeId('UNIT', unit.id), kind: 'evidenced_by', dst: evidenceId, confidence: 'exact', evidence: unit.file });
    }
  }

  for (const contract of sdd.contracts) {
    insertNodeTx({
      id: nodeId('CONTRACT', contract.id),
      kind: 'CONTRACT',
      layer: 'spec',
      name: contract.title,
      path: `sdd/${contract.file}`,
    });
  }

  for (const slice of sdd.slices) {
    const sliceId = nodeId('SLICE', slice.id);
    insertNodeTx({ id: sliceId, kind: 'SLICE', layer: 'spec', name: slice.id, path: `sdd/${slice.file}` });
    for (const acc of slice.accIds) insertEdgeTx({ src: sliceId, kind: 'contains', dst: accIdFor(acc), confidence: 'exact' });
    for (const tst of slice.tstIds) insertEdgeTx({ src: sliceId, kind: 'contains', dst: nodeId('TST', tst), confidence: 'exact' });
  }

  for (const req of sdd.reqs) insertNodeTx({ id: nodeId('REQ', req), kind: 'REQ', layer: 'spec', name: req });
  for (const cap of sdd.caps) insertNodeTx({ id: nodeId('CAP', cap), kind: 'CAP', layer: 'spec', name: cap });

  // CAP → ACC：同文件出现即视为派生（heuristic）
  const accsByFile = new Map();
  for (const acc of sdd.accs) {
    const list = accsByFile.get(acc.file) || [];
    list.push(acc);
    accsByFile.set(acc.file, list);
  }
  for (const [file, accs] of accsByFile) {
    const abs = path.join(sddDir, file);
    let text = '';
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    const caps = [...text.matchAll(/\bCAP-[A-Z0-9][A-Z0-9-]*\b/g)].map((match) => match[0]);
    for (const cap of new Set(caps)) {
      for (const acc of accs) {
        insertEdgeTx({ src: nodeId('CAP', cap), kind: 'derives', dst: accIdFor(acc.id), confidence: 'heuristic', evidence: file });
      }
    }
  }

  // ---------- 代码 ----------
  const codeFiles = withCode
    ? listRepoFiles(repo).filter((file) => {
        const ext = path.posix.extname(file);
        if (!CODE_EXT[ext]) return false;
        return !SKIP_DIRS.test(file);
      })
    : [];
  const repoFilesSet = new Set(listRepoFiles(repo));
  repoFilesSetGlobal = repoFilesSet;
  TS_ALIASES = loadTsAliases(repo);

  // 文件节点（规范 + 代码 + 文档）
  const allFiles = new Set([...listRepoFiles(sddDir).map((file) => `sdd/${file}`), ...listRepoFiles(repo)]);
  for (const file of allFiles) {
    if (SKIP_DIRS.test(file)) continue;
    insertNodeTx({
      id: nodeId('FILE', file),
      kind: 'FILE',
      layer: file.startsWith('sdd/') ? 'spec' : 'code',
      name: path.posix.basename(file),
      path: file,
      attrs: { ext: path.posix.extname(file) },
    });
  }

  // MODULE → FILE（paths 前缀）
  for (const module of sdd.modules) {
    for (const modulePath of module.paths || []) {
      const prefix = modulePath.replace(/^\.\//, '').replace(/\/+$/, '');
      for (const file of allFiles) {
        if (file === prefix || file.startsWith(`${prefix}/`)) {
          insertEdgeTx({ src: nodeId('MODULE', module.id), kind: 'contains', dst: nodeId('FILE', file), confidence: 'exact' });
        }
      }
    }
  }

  // 代码解析
  const goPackages = new Map(); // dir → {package, files:Set, symbols:Map(name→{id,kind})}
  const tsFiles = new Map(); // rel → {symbols:Map(name→id), imports:[], packageDir?}
  const fileToModule = new Map();
  for (const module of sdd.modules) {
    for (const modulePath of module.paths || []) {
      fileToModule.set(modulePath.replace(/\/+$/, ''), module.id);
    }
  }

  const goModulePath = (() => {
    const gomod = path.join(repo, 'go.mod');
    if (!fs.existsSync(gomod)) return null;
    const match = fs.readFileSync(gomod, 'utf8').match(/^module\s+(\S+)$/m);
    return match ? match[1] : null;
  })();

  for (const file of codeFiles) {
    const lang = CODE_EXT[path.posix.extname(file)];
    let text = '';
    try {
      text = fs.readFileSync(path.join(repo, file), 'utf8');
    } catch {
      continue;
    }
    stats.codeFiles += 1;
    if (lang === 'go' && TS.go) {
      const parsed = parseGo(file, file, text);
      const dir = path.posix.dirname(file);
      if (!goPackages.has(dir)) goPackages.set(dir, { package: parsed.package, files: new Set(), symbols: new Map(), methodsByType: new Map(), locals: new Map() });
      const pkg = goPackages.get(dir);
      pkg.files.add(file);
      for (const [funcName, vars] of parsed.locals || []) pkg.locals.set(funcName, vars);
      insertEdgeTx({ src: nodeId('PKG', dir), kind: 'contains', dst: nodeId('FILE', file), confidence: 'exact' });
      insertNodeTx({ id: nodeId('PKG', dir), kind: 'PACKAGE', layer: 'code', name: `go:${dir}` });
      for (const symbol of parsed.symbols) {
        const id = nodeId('SYM', `${file}#${symbol.name}`);
        pkg.symbols.set(symbol.name, { id, kind: symbol.kind });
        if (symbol.receiverType) {
          if (!pkg.methodsByType.has(symbol.receiverType)) pkg.methodsByType.set(symbol.receiverType, new Map());
          pkg.methodsByType.get(symbol.receiverType).set(symbol.name, id);
        }
        insertNodeTx({
          id,
          kind: symbol.kind === 'method' ? 'METHOD' : symbol.kind === 'interface' ? 'INTERFACE' : symbol.kind === 'type' ? 'TYPE' : symbol.kind === 'interface_method' ? 'FUNCTION' : 'FUNCTION',
          layer: 'code',
          name: symbol.name,
          path: file,
          line: symbol.line,
          attrs: { lang: 'go', package: dir, receiver: symbol.receiver },
        });
        insertEdgeTx({ src: nodeId('FILE', file), kind: 'contains', dst: id, confidence: 'exact' });
        insertEdgeTx({ src: nodeId('PKG', dir), kind: 'contains', dst: id, confidence: 'exact' });
      }
      if (file.endsWith('_test.go')) {
        insertNodeTx({ id: nodeId('TEST', file), kind: 'TEST', layer: 'code', name: path.posix.basename(file), path: file, attrs: { lang: 'go' } });
        for (const other of pkg.files) {
          if (!other.endsWith('_test.go')) insertEdgeTx({ src: nodeId('TEST', file), kind: 'tests', dst: nodeId('FILE', other), confidence: 'resolved' });
        }
      }
      // 路由
      for (const route of parsed.routes) {
        const routeId = nodeId('ROUTE', `${route.method} ${route.path}`);
        insertNodeTx({ id: routeId, kind: 'ROUTE', layer: 'code', name: `${route.method} ${route.path}`, path: file, line: route.line, attrs: { method: route.method } });
        const handlerName = route.handler.split(/[.#]/).pop();
        const target = pkg.symbols.get(handlerName);
        if (target) insertEdgeTx({ src: routeId, kind: 'routes_to', dst: target.id, confidence: 'resolved', evidence: file });
      }
    } else if (lang && lang !== 'go' && TS[lang]) {
      const parser = TS[lang];
      const parsed = parseTs(file, file, text, parser, repoFilesSet);
      const symbols = new Map();
      for (const symbol of parsed.symbols) {
        const id = nodeId('SYM', `${file}#${symbol.name}`);
        symbols.set(symbol.name, id);
        insertNodeTx({
          id,
          kind: symbol.kind === 'class' ? 'CLASS' : symbol.kind === 'interface' ? 'INTERFACE' : symbol.kind === 'type' ? 'TYPE' : 'FUNCTION',
          layer: 'code',
          name: symbol.name,
          path: file,
          line: symbol.line,
          attrs: { lang, exported: true },
        });
        insertEdgeTx({ src: nodeId('FILE', file), kind: 'contains', dst: id, confidence: 'exact' });
      }
      tsFiles.set(file, { symbols, imports: parsed.imports, calls: parsed.calls, renders: parsed.renders });
      if (file.match(/\.(test|spec)\.(ts|tsx|js|jsx)$/)) {
        insertNodeTx({ id: nodeId('TEST', file), kind: 'TEST', layer: 'code', name: path.posix.basename(file), path: file, attrs: { lang } });
      }
      for (const route of parsed.routes) {
        const routeId = nodeId('ROUTE', `${route.method} ${route.path}`);
        insertNodeTx({ id: routeId, kind: 'ROUTE', layer: 'code', name: `${route.method} ${route.path}`, path: file, attrs: { method: route.method, framework: 'next' } });
      }
    }
  }

  // Go 调用边：先按包内解析，再按 import 别名跨包解析
  for (const file of codeFiles.filter((item) => item.endsWith('.go'))) {
    let text = '';
    try {
      text = fs.readFileSync(path.join(repo, file), 'utf8');
    } catch {
      continue;
    }
    const parsed = parseGo(file, file, text);
    const dir = path.posix.dirname(file);
    const pkg = goPackages.get(dir);
    if (!pkg) continue;
    const imports = new Map(parsed.imports.map((item) => [item.alias, item.importPath]));
    for (const call of parsed.calls) {
      const caller = pkg.symbols.get(call.caller);
      if (!caller) continue;
      let target = null;
      let confidence = 'heuristic';
      if (call.qualifier) {
        const importPath = imports.get(call.qualifier);
        if (importPath && goModulePath && importPath.startsWith(goModulePath)) {
          const targetDir = path.posix.normalize(importPath.slice(goModulePath.length + 1));
          const targetPkg = goPackages.get(targetDir);
          if (targetPkg && targetPkg.symbols.has(call.callee)) {
            target = targetPkg.symbols.get(call.callee).id;
            confidence = 'exact';
          }
        }
      } else if (pkg.symbols.has(call.callee)) {
        target = pkg.symbols.get(call.callee).id;
        confidence = 'resolved';
      }
      // receiver 变量类型推断：svc.DailyRevenueFacts() → Service.DailyRevenueFacts
      if (!target && call.qualifier) {
        const locals = pkg.locals.get(call.caller);
        const typeName = locals ? locals.get(call.qualifier) : null;
        if (typeName) {
          const methods = pkg.methodsByType.get(typeName);
          if (methods && methods.has(call.callee)) {
            target = methods.get(call.callee);
            confidence = 'resolved';
          } else {
            for (const [, otherPkg] of goPackages) {
              const otherMethods = otherPkg.methodsByType.get(typeName);
              if (otherMethods && otherMethods.has(call.callee)) {
                target = otherMethods.get(call.callee);
                confidence = 'heuristic';
                break;
              }
            }
          }
        }
      }
      if (target) insertEdgeTx({ src: caller.id, kind: 'calls', dst: target, confidence, evidence: `${file}:${call.line}` });
    }
  }

  // Go 接口实现：结构类型的方法集覆盖接口方法集合 → implements（resolved）
  for (const [, pkg] of goPackages) {
    const interfaces = [...pkg.methodsByType.entries()].filter(([typeName]) => {
      const anySymbol = [...pkg.symbols.values()].find((symbol) => symbol.id.endsWith(`#${typeName}`));
      return anySymbol && (anySymbol.kind === 'interface' || anySymbol.kind === 'interface_method');
    });
    for (const [typeName, methods] of pkg.methodsByType) {
      const symbol = [...pkg.symbols.values()].find((item) => item.id.endsWith(`#${typeName}`));
      if (!symbol || symbol.kind !== 'type') continue;
      for (const [interfaceName, interfaceMethods] of interfaces) {
        if (interfaceName === typeName) continue;
        const interfaceMethodNames = [...interfaceMethods.keys()];
        if (!interfaceMethodNames.length) continue;
        if (interfaceMethodNames.every((name) => methods.has(name))) {
          const typeId = pkg.symbols.get(typeName)?.id;
          const interfaceId = pkg.symbols.get(interfaceName)?.id;
          if (typeId && interfaceId) {
            insertEdgeTx({ src: typeId, kind: 'implements', dst: interfaceId, confidence: 'resolved', evidence: 'method set match' });
          }
        }
      }
    }
  }

  // TS 调用/组件边：同文件 + import 解析（跨文件）
  for (const [file, data] of tsFiles) {
    const importMap = new Map();
    for (const item of data.imports) {
      if (!item.local) continue;
      if (item.target && tsFiles.has(item.target)) {
        const targetSymbols = tsFiles.get(item.target).symbols;
        // default import 指向文件内 default 声明（POC 取第一个导出的同名符号或同名）
        const targetId = item.imported === 'default' ? [...targetSymbols.values()][0] : targetSymbols.get(item.imported);
        if (targetId) importMap.set(item.local, targetId);
      }
    }
    for (const call of data.calls) {
      const caller = data.symbols.get(call.caller);
      if (!caller) continue;
      const target = importMap.get(call.callee) || data.symbols.get(call.callee);
      if (target) insertEdgeTx({ src: caller, kind: 'calls', dst: target, confidence: importMap.has(call.callee) ? 'exact' : 'resolved', evidence: `${file}:${call.line}` });
    }
    for (const render of data.renders) {
      const caller = data.symbols.get(render.caller);
      if (!caller) continue;
      const target = importMap.get(render.component) || data.symbols.get(render.component);
      if (target) insertEdgeTx({ src: caller, kind: 'renders', dst: target, confidence: importMap.has(render.component) ? 'exact' : 'resolved', evidence: file });
    }
    for (const item of data.imports) {
      if (item.target && item.target !== file) insertEdgeTx({ src: nodeId('FILE', file), kind: 'imports', dst: nodeId('FILE', item.target), confidence: 'exact', evidence: file });
    }
  }

  // ACC → MODULE / FILE（经测试命令与域归属，POC 用启发式）
  for (const acc of sdd.accs) {
    const accNode = accIdFor(acc.id);
    const domain = sdd.domains.find((item) => acc.file.includes(item.id));
    if (domain) {
      for (const moduleId of domain.modules || []) {
        insertEdgeTx({ src: accNode, kind: 'implemented_by', dst: nodeId('MODULE', moduleId), confidence: 'resolved', evidence: acc.file });
      }
    }
    for (const command of acc.evidence) {
      for (const match of command.matchAll(/\.\/([A-Za-z0-9_.\/-]+)/g)) {
        const target = match[1].replace(/\/\.\.\.$/, '').replace(/\/$/, '');
        const dir = target.split('/').slice(0, -1).join('/');
        if (!dir) continue;
        for (const file of allFiles) {
          if (file === target || file.startsWith(`${dir}/`)) {
            if (file.endsWith('.go') || file.endsWith('.ts') || file.endsWith('.tsx')) {
              insertEdgeTx({ src: accNode, kind: 'implemented_by', dst: nodeId('FILE', file), confidence: 'heuristic', evidence: command });
            }
          }
        }
      }
    }
  }

  // 元信息
  const head = run('git', ['rev-parse', 'HEAD'], repo);
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('schema_version', SCHEMA_VERSION);
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('head_sha', head.status === 0 ? head.stdout.trim() : '');
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('built_at', new Date().toISOString());
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('repo', repo);
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('sdd', sddDir);
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('version', VERSION);
  const signature = gitSignature(repo);
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('git_signature', `${signature.head}:${signature.dirty}`);

  // FTS 重建
  try {
    db.exec('DELETE FROM nodes_fts;');
    db.exec('INSERT INTO nodes_fts (id, name, path) SELECT id, name, coalesce(path, "") FROM nodes;');
  } catch {
    /* 忽略 FTS 失败 */
  }

  db.close();
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  return { stats, elapsed, dbPath, head: head.status === 0 ? head.stdout.trim() : null };
}

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

function openExisting(dbPath) {
  if (!fs.existsSync(dbPath)) die(`没有索引：${dbPath}（先跑 seg index --repo <path>）`);
  return new DatabaseSync(dbPath);
}

function fetchNode(db, ref) {
  const rows = db.prepare('SELECT * FROM nodes WHERE id = ?').all(ref);
  if (rows.length) return rows[0];
  // ORACLE-ADMIN-001 与 ACC-ADMIN-001 是同一判据的两种写法
  const aliases = [];
  if (/^ORACLE-/.test(ref)) aliases.push(`ACC:${ref.replace(/^ORACLE-/, 'ACC-')}`);
  if (/^ACC-/.test(ref)) aliases.push(`ACC:ACC${ref.slice(4)}`);
  for (const alias of aliases) {
    const hit = db.prepare('SELECT * FROM nodes WHERE id = ?').all(alias);
    if (hit.length) return hit[0];
  }
  const byName = db.prepare("SELECT * FROM nodes WHERE name = ? ORDER BY CASE kind WHEN 'FUNCTION' THEN 0 WHEN 'METHOD' THEN 1 ELSE 2 END LIMIT 12").all(ref);
  if (byName.length) {
    const degree = (id) => db.prepare('SELECT (SELECT COUNT(*) FROM edges WHERE src = ?) + (SELECT COUNT(*) FROM edges WHERE dst = ?) AS n').get(id, id).n;
    const preferredKind = (ref) => {
      if (/^REQ-/.test(ref)) return 'REQ';
      if (/^CAP-/.test(ref)) return 'CAP';
      if (/^(ACC|ORACLE)-/.test(ref)) return 'ACC';
      if (/^(TST|TEST|TESTPLAN)-/.test(ref)) return 'TST';
      if (/^S[12]-/.test(ref)) return 'SLICE';
      return null;
    };
    const kind = preferredKind(ref);
    const rank = (row) => (kind && row.kind === kind ? 0 : 1);
    const ranked = byName.map((row) => ({ row, degree: degree(row.id) })).sort((a, b) => rank(a.row) - rank(b.row) || b.degree - a.degree);
    if (ranked.length > 1 && !(kind && ranked[0].row.kind === kind)) {
      info(`"${ref}" 匹配 ${ranked.length} 个节点，按连接度取第一个；其他候选：`);
      for (const item of ranked.slice(1, 5)) info(`  ${item.row.id} @ ${item.row.path || ''}`);
    }
    return ranked[0].row;
  }
  const byPath = db.prepare('SELECT * FROM nodes WHERE path = ? ORDER BY kind LIMIT 5').all(ref);
  if (byPath.length) return byPath[0];
  const bySuffix = db.prepare('SELECT * FROM nodes WHERE id LIKE ? ORDER BY CASE kind WHEN \'FUNCTION\' THEN 0 WHEN \'METHOD\' THEN 1 ELSE 2 END LIMIT 5').all(`%:${ref}`);
  return bySuffix[0] || null;
}

function fetchEdges(db, id, direction, confidenceFilter) {
  const allowed = (confidence) => confidenceFilter === 'all' || confidence === 'exact' || confidence === 'resolved';
  const sql = direction === 'out'
    ? 'SELECT src, kind, dst, confidence, evidence FROM edges WHERE src = ?'
    : 'SELECT src, kind, dst, confidence, evidence FROM edges WHERE dst = ?';
  return db.prepare(sql).all(id).filter((edge) => allowed(edge.confidence));
}

function nodeLabel(db, id) {
  const row = db.prepare('SELECT kind, name, path, line FROM nodes WHERE id = ?').get(id);
  if (!row) return `${id} (missing)`;
  const location = row.path ? ` @ ${row.path}${row.line ? `:${row.line}` : ''}` : '';
  return `[${row.kind}] ${row.name || id}${location}`;
}

function cmdExplain(db, ref, { json = false } = {}) {
  const node = fetchNode(db, ref);
  if (!node) die(`找不到节点：${ref}`);
  const out = fetchEdges(db, node.id, 'out', 'all');
  const inn = fetchEdges(db, node.id, 'in', 'all');
  if (json) {
    console.log(JSON.stringify({ node, out, in: inn }, null, 2));
    return;
  }
  console.log(`${nodeLabel(db, node.id)}`);
  if (node.attrs && node.attrs !== '{}') console.log(`attrs: ${node.attrs}`);
  const group = (edges, direction) => {
    const byKind = new Map();
    for (const edge of edges) {
      const list = byKind.get(edge.kind) || [];
      list.push({ id: direction === 'out' ? edge.dst : edge.src, confidence: edge.confidence, evidence: edge.evidence });
      byKind.set(edge.kind, list);
    }
    for (const [kind, list] of [...byKind.entries()].sort()) {
      console.log(`\n${direction === 'out' ? '→' : '←'} ${kind} (${list.length})`);
      for (const item of list.slice(0, 40)) {
        console.log(`  ${nodeLabel(db, item.id)}${item.confidence !== 'exact' ? ` [${item.confidence}]` : ''}`);
      }
      if (list.length > 40) console.log(`  … 另有 ${list.length - 40} 条`);
    }
  };
  group(out, 'out');
  group(inn, 'in');
}

function cmdImpact(db, ref, { depth = 3, includeHeuristic = false } = {}) {
  const start = fetchNode(db, ref);
  if (!start) die(`找不到节点：${ref}`);
  const allowedKinds = new Set(['calls', 'imports', 'renders', 'depends_on', 'covered_by', 'verifies', 'routes_to', 'references', 'derives', 'protects']);

  // 范围（仅展示用）：向下展开一层包含 + 向上回溯两层；影响扩散只用结构内节点做种子
  const scopeIds = new Set([start.id]);
  const addScope = (id) => {
    if (scopeIds.has(id)) return false;
    scopeIds.add(id);
    return true;
  };
  const childrenOf = (id) => db.prepare('SELECT dst, kind FROM edges WHERE kind = ? AND src = ?').all('contains', id).map((edge) => edge.dst);
  const parentsOf = (id) => db.prepare('SELECT src FROM edges WHERE kind = ? AND dst = ?').all('contains', id).map((edge) => edge.src);

  for (const child of childrenOf(start.id)) addScope(child);
  for (const parent of parentsOf(start.id)) if (addScope(parent)) addScope(parent);
  for (const parent of parentsOf(start.id)) for (const grand of parentsOf(parent)) addScope(grand);

  const seedIds = new Set([start.id]);
  const addSeed = (id) => seedIds.add(id);
  for (const child of childrenOf(start.id)) addSeed(child);
  if (['MODULE', 'DOMAIN', 'PACKAGE', 'SLICE'].includes(start.kind)) {
    for (const child of childrenOf(start.id)) {
      if (['MODULE', 'DOMAIN'].includes(start.kind) && !child.startsWith('FILE:')) continue;
      for (const grand of childrenOf(child)) addSeed(grand);
    }
  }
  if (['METHOD', 'FUNCTION', 'CLASS', 'INTERFACE', 'TYPE'].includes(start.kind)) {
    for (const parent of parentsOf(start.id)) if (parent.startsWith('FILE:')) addSeed(parent);
  }
  if (['ACC', 'TST', 'FLOW'].includes(start.kind)) {
    for (const parent of parentsOf(start.id)) addSeed(parent);
  }
  const seeds = new Map([...seedIds].map((id) => [id, 1]));
  seeds.set(start.id, 0);
  const seen = new Map(seeds);
  let frontier = [...seeds.keys()];
  const visitedEdges = [];
  for (let level = 1; level <= depth; level += 1) {
    const next = [];
    for (const id of frontier) {
      for (const edge of [...fetchEdges(db, id, 'in', includeHeuristic ? 'all' : 'strict'), ...fetchEdges(db, id, 'out', includeHeuristic ? 'all' : 'strict')]) {
        if (!allowedKinds.has(edge.kind)) continue;
        const other = edge.src === id ? edge.dst : edge.src;
        visitedEdges.push(edge);
        if (!seen.has(other)) {
          seen.set(other, level);
          next.push(other);
        }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  const scopeByKind = new Map();
  for (const id of scopeIds) {
    const row = db.prepare('SELECT kind, name, path FROM nodes WHERE id = ?').get(id);
    if (!row) continue;
    const list = scopeByKind.get(row.kind) || [];
    list.push(row);
    scopeByKind.set(row.kind, list);
  }
  const byLayer = new Map();
  for (const [id, level] of seen) {
    if (id === start.id || scopeIds.has(id)) continue;
    const row = db.prepare('SELECT kind, layer, name, path FROM nodes WHERE id = ?').get(id);
    if (!row) continue;
    const key = `${row.layer}/${row.kind}`;
    const list = byLayer.get(key) || [];
    list.push({ id, level, ...row });
    byLayer.set(key, list);
  }
  console.log(`impact: ${nodeLabel(db, start.id)}  (depth ${depth}${includeHeuristic ? ', 含启发式' : ''})`);
  if (scopeIds.size) {
    const summary = [...scopeByKind.entries()].map(([kind, list]) => `${kind} ${list.length}`).join(', ');
    console.log(`\n范围（它包含的组成部分，不是影响）：${summary}`);
  }
  for (const [key, list] of [...byLayer.entries()].sort()) {
    console.log(`\n${key} (${list.length})`);
    for (const item of list.slice(0, 20)) {
      console.log(`  L${item.level} [${item.kind}] ${item.name}${item.path ? ` @ ${item.path}` : ''}`);
    }
    if (list.length > 20) console.log(`  … 另有 ${list.length - 20} 条`);
  }
}

function cmdDossier(db, ref) {
  const start = fetchNode(db, ref);
  if (!start) die(`找不到节点：${ref}`);

  const edgesTo = (id, kind) => db.prepare('SELECT src, dst FROM edges WHERE kind = ? AND dst = ?').all(kind, id).map((edge) => edge.src);
  const edgesFrom = (id, kind) => db.prepare('SELECT src, dst FROM edges WHERE kind = ? AND src = ?').all(kind, id).map((edge) => edge.dst);
  const node = (id) => db.prepare('SELECT id, kind, name, path, line, attrs FROM nodes WHERE id = ?').get(id);

  // 目标判据集合
  let accIds = [];
  if (['ACC', 'ORACLE'].includes(start.kind)) accIds = [start.id];
  else if (start.kind === 'TST') accIds = edgesFrom(start.id, 'verifies');
  else accIds = edgesTo(start.id, 'protects').filter((id) => id.startsWith('ACC:')); // REQ/CAP 被 ACC protects

  const section = (title) => console.log(`\n${title}`);
  console.log(`dossier: ${nodeLabel(db, start.id)}`);

  if (accIds.length) {
    section(`判据（${accIds.length}）`);
    for (const id of accIds) {
      const row = node(id);
      if (!row) continue;
      let attrs = {};
      try {
        attrs = JSON.parse(row.attrs || '{}');
      } catch {
        /* ignore */
      }
      const level = attrs.evidence_level || 'unknown';
      const placeholder = attrs.placeholder ? ' [placeholder: 仅被引用未定义]' : '';
      console.log(`  ${row.id}  ${row.name}${row.path ? ` @ ${row.path}${row.line ? `:${row.line}` : ''}` : ''}`);
      console.log(`    证据等级: ${level}${placeholder}`);
    }
  }

  const tstIds = new Set();
  for (const id of accIds) for (const tst of edgesTo(id, 'verifies')) tstIds.add(tst);
  // TST 直接 protects 目标（没有 ACC 时也能召回）
  for (const tst of edgesTo(start.id, 'protects')) if (tst.startsWith('TST:')) tstIds.add(tst);
  if (tstIds.size) {
    section(`测试（${tstIds.size}）`);
    for (const id of tstIds) {
      const row = node(id);
      if (!row) continue;
      console.log(`  ${row.id}  ${row.name}${row.path ? ` @ ${row.path}${row.line ? `:${row.line}` : ''}` : ''}`);
    }
  }

  section('证据命令');
  const commands = new Set();
  for (const id of [...accIds, ...tstIds]) {
    for (const evidenceId of edgesFrom(id, 'evidenced_by')) {
      const row = node(evidenceId);
      if (row) commands.add(row.name);
    }
  }
  for (const command of commands) console.log(`  ${command}`);
  if (!commands.size) console.log('  （无：判据与测试都没有可解析证据命令）');

  section('模块与文件');
  const modules = new Set();
  for (const id of accIds) for (const moduleId of edgesFrom(id, 'implemented_by')) if (moduleId.startsWith('MODULE:')) modules.add(moduleId);
  for (const moduleId of modules) {
    const row = node(moduleId);
    if (!row) continue;
    console.log(`  ${row.id}  ${row.name}`);
    const files = db.prepare("SELECT path FROM edges e JOIN nodes n ON n.id = e.dst WHERE e.src = ? AND e.kind = ? AND n.kind = ? AND (n.path LIKE '%.go' OR n.path LIKE '%.ts' OR n.path LIKE '%.tsx' OR n.path LIKE '%.js' OR n.path LIKE '%.jsx') ORDER BY length(n.path), n.path LIMIT 4").all(moduleId, 'contains', 'FILE');
    for (const file of files) console.log(`    ${file.path}`);
  }

  section('证据文件（exact，来自交付账本）');
  const evidenceFiles = new Set();
  for (const unitId of edgesTo(start.id, 'evidences')) {
    for (const fileId of edgesFrom(unitId, 'evidenced_by_path')) {
      const row = node(fileId);
      if (row && row.path) evidenceFiles.add(row.path);
    }
  }
  if (evidenceFiles.size) {
    let missing = 0;
    for (const file of [...evidenceFiles].slice(0, 8)) {
      const exists = fs.existsSync(path.join(db.prepare('SELECT v FROM meta WHERE k = ?').get('repo')?.v || '.', file));
      if (!exists) missing += 1;
      console.log(`  ${file}${exists ? '' : '  [missing：证据路径已过期]'}`);
    }
    if (evidenceFiles.size > 8) console.log(`  … 另有 ${evidenceFiles.size - 8} 个`);
    if (missing) console.log(`  ⚠ ${missing} 个证据路径在当前工作树不存在（文档落后于实现，不要据此声称现状）`);
  } else {
    console.log('  （无：交付账本未给本对象的路径证据）');
  }

  section('缺口')
  const gaps = [];
  for (const id of accIds) {
    const row = node(id);
    if (!row) continue;
    let attrs = {};
    try {
      attrs = JSON.parse(row.attrs || '{}');
    } catch {
      /* ignore */
    }
    if (attrs.placeholder) gaps.push(`${row.id} 只有引用、没有定义段`);
    if (!edgesTo(id, 'verifies').length) gaps.push(`${row.id} 没有 TST 覆盖`);
    if (!edgesFrom(id, 'evidenced_by').length) gaps.push(`${row.id} 自身无 Evidence 行（证据可能只在 TST）`);
    if (!attrs.evidence_level) gaps.push(`${row.id} 缺 Evidence level 字段`);
  }
  console.log(gaps.length ? gaps.map((gap) => `  - ${gap}`).join('\n') : '  （无）');
}

function cmdTrace(db, ref, { depth = 4, deep = false } = {}) {
  const start = fetchNode(db, ref);
  if (!start) die(`找不到节点：${ref}`);
  const kinds = new Set(['protects', 'derives', 'covered_by', 'verifies', 'evidenced_by', 'evidenced_by_path', 'implemented_by', 'references', 'depends_on', 'routes_to', 'tests']);
  const seen = new Map([[start.id, 0]]);
  let frontier = [start.id];
  for (let level = 1; level <= depth; level += 1) {
    const next = [];
    for (const id of frontier) {
      for (const edge of [...fetchEdges(db, id, 'in', 'strict'), ...fetchEdges(db, id, 'out', 'strict')]) {
        if (!kinds.has(edge.kind)) continue;
        const other = edge.src === id ? edge.dst : edge.src;
        if (!seen.has(other)) {
          seen.set(other, level);
          next.push(other);
        }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  const rows = [];
  for (const [id, level] of seen) {
    if (id === start.id) continue;
    const row = db.prepare('SELECT kind, layer, name, path, line FROM nodes WHERE id = ?').get(id);
    if (row) rows.push({ id, level, ...row });
  }
  console.log(`trace: ${nodeLabel(db, start.id)}`);
  const order = ['REQ', 'CAP', 'ACC', 'TST', 'EVIDENCE', 'DOMAIN', 'MODULE', 'SLICE', 'CONTRACT', 'UNIT', 'FILE'];
  const rank = (kind) => (order.includes(kind) ? order.indexOf(kind) : 99);
  rows.sort((a, b) => rank(a.kind) - rank(b.kind) || a.name.localeCompare(b.name));
  const visible = deep ? rows : rows.filter((row) => row.level <= 2);
  const hidden = rows.length - visible.length;
  for (const row of visible) {
    console.log(`  L${row.level} [${row.kind}] ${row.name}${row.path ? ` @ ${row.path}${row.line ? `:${row.line}` : ''}` : ''}`);
  }
  if (hidden > 0) console.log(`  … 更深层 ${hidden} 个节点未展开（--deep 查看，通常是共享 TST/ACC 的兄弟需求）`);
  // 规范节点顺带展开所属模块的文件（只列数量与前几个，不递归）
  const modules = rows.filter((row) => row.kind === 'MODULE');
  for (const module of modules) {
    const files = db.prepare('SELECT name, path FROM nodes WHERE id IN (SELECT dst FROM edges WHERE src = ? AND kind = ?) AND kind = ? LIMIT 6').all(module.id, 'contains', 'FILE');
    const count = db.prepare('SELECT COUNT(*) AS n FROM edges WHERE src = ? AND kind = ? AND dst LIKE ?').get(module.id, 'contains', 'FILE:%').n;
    if (count) {
      console.log(`\n  ${module.name} 的文件（${count}）：`);
      for (const file of files) console.log(`    ${file.path}`);
    }
  }
}

function cmdNext(db, domainFilter) {
  const scope = domainFilter ? " AND n.path LIKE ?" : '';
  const params = domainFilter ? [`%${domainFilter}%`] : [];
  const accRows = db.prepare(`SELECT id, name, path, attrs FROM nodes n WHERE n.kind='ACC'${scope}`).all(...params);
  const missingTst = [];
  const missingEvidence = [];
  const manualEvidence = [];
  for (const row of accRows) {
    const hasTst = db.prepare("SELECT 1 FROM edges WHERE dst = ? AND kind IN ('verifies','covered_by') LIMIT 1").get(row.id);
    const hasEvidence = db.prepare("SELECT 1 FROM edges WHERE src = ? AND kind = 'evidenced_by' LIMIT 1").get(row.id);
    if (!hasTst) missingTst.push(row);
    if (!hasEvidence) missingEvidence.push(row);
    let attrs = {};
    try {
      attrs = JSON.parse(row.attrs || '{}');
    } catch {
      /* ignore */
    }
    if (attrs.evidence_level && attrs.evidence_level !== 'automated') manualEvidence.push({ ...row, level: attrs.evidence_level });
  }
  const units = db.prepare(`SELECT id, attrs FROM nodes WHERE kind='UNIT'${domainFilter ? " AND path LIKE ?" : ''}`).all(...params);
  const openUnits = units.filter((row) => {
    try {
      const attrs = JSON.parse(row.attrs || '{}');
      if (attrs.stage && attrs.stage !== 'delivery') return true;
      return attrs.closure && !/done|closed/i.test(attrs.closure);
    } catch {
      return false;
    }
  });
  const print = (title, rows) => {
    console.log(`${title}: ${rows.length}`);
    for (const row of rows.slice(0, 10)) console.log(`  ${row.id}${row.name ? `  ${row.name}` : ''}`);
    if (rows.length > 10) console.log(`  … 另有 ${rows.length - 10} 条`);
  };
  console.log(`next（${domainFilter || '全仓'}）`);
  print('ACC 缺 TST 覆盖', missingTst);
  print('ACC 缺证据', missingEvidence);
  print('ACC 证据非 automated（需人工复核）', manualEvidence);
  print('交付单元未关闭', openUnits);
}

function cmdReady(db, ref) {
  const acc = fetchNode(db, ref);
  if (!acc) die(`找不到节点：${ref}`);
  if (!['ACC', 'ORACLE'].includes(acc.kind)) {
    console.log(`${nodeLabel(db, acc.id)} 不是 ACC/ORACLE；ready 只判断验收判据`);
    return;
  }
  const tsts = db.prepare("SELECT n.id, n.name FROM edges e JOIN nodes n ON n.id = e.src WHERE e.dst = ? AND e.kind IN ('verifies','covered_by')").all(acc.id);
  const evidences = db.prepare("SELECT n.id, n.name FROM edges e JOIN nodes n ON n.id = e.dst WHERE e.src = ? AND e.kind = 'evidenced_by'").all(acc.id);
  for (const tst of tsts) {
    const rows = db.prepare("SELECT n.id, n.name FROM edges e JOIN nodes n ON n.id = e.dst WHERE e.src = ? AND e.kind = 'evidenced_by'").all(tst.id);
    evidences.push(...rows);
  }
  let attrs = {};
  try {
    attrs = JSON.parse(acc.attrs || '{}');
  } catch {
    /* ignore */
  }
  const level = attrs.evidence_level || 'unknown';
  const blockers = [];
  if (!tsts.length) blockers.push('没有 TST 覆盖');
  if (!evidences.length) blockers.push('没有证据');
  if (level !== 'automated') blockers.push(`证据等级=${level}（G6 交付要求 automated 或人工复核记录）`);
  console.log(`${nodeLabel(db, acc.id)}`);
  console.log(`  TST: ${tsts.length ? tsts.map((row) => row.id).join(', ') : '无'}`);
  console.log(`  Evidence: ${evidences.length ? evidences.map((row) => row.name).join(' | ') : '无'}`);
  console.log(`  Result: ${blockers.length ? 'NOT READY — ' + blockers.join('；') : 'READY（automated 证据齐全）'}`);
}

function cmdOrphans(db) {
  const checks = [
    {
      name: 'CAP 没有任何 ACC 派生',
      sql: `SELECT n.id, n.name FROM nodes n WHERE n.kind='CAP'
            AND NOT EXISTS (SELECT 1 FROM edges e WHERE e.src=n.id AND e.kind='derives')`,
    },
    {
      name: 'ACC 没有 TST 覆盖',
      sql: `SELECT n.id, n.name FROM nodes n WHERE n.kind='ACC'
            AND NOT EXISTS (SELECT 1 FROM edges e WHERE e.dst=n.id AND e.kind IN ('verifies','covered_by'))`,
    },
    {
      name: 'ACC 没有任何证据',
      sql: `SELECT n.id, n.name FROM nodes n WHERE n.kind='ACC'
            AND NOT EXISTS (SELECT 1 FROM edges e WHERE e.src=n.id AND e.kind='evidenced_by')`,
    },
    {
      name: 'MODULE 不属于任何 DOMAIN',
      sql: `SELECT n.id, n.name FROM nodes n WHERE n.kind='MODULE'
            AND NOT EXISTS (SELECT 1 FROM edges e WHERE e.dst=n.id AND e.kind='contains')`,
    },
    {
      name: '代码文件不属于任何 MODULE',
      sql: `SELECT n.id, n.name FROM nodes n WHERE n.kind='FILE' AND n.layer='code'
            AND NOT EXISTS (SELECT 1 FROM edges e WHERE e.dst=n.id AND e.kind='contains' AND e.src LIKE 'MODULE:%')
            LIMIT 50`,
    },
  ];
  let total = 0;
  for (const check of checks) {
    const rows = db.prepare(check.sql).all();
    total += rows.length;
    console.log(`\n${check.name}: ${rows.length}`);
    for (const row of rows.slice(0, 20)) console.log(`  ${row.id}  ${row.name || ''}`);
    if (rows.length > 20) console.log(`  … 另有 ${rows.length - 20} 条`);
  }
  console.log(`\n合计 ${total} 条`);
}

function cmdSearch(db, text) {
  let rows = [];
  try {
    rows = db.prepare(`SELECT id, kind, layer, name, path FROM nodes_fts f JOIN nodes n ON n.id=f.id WHERE nodes_fts MATCH ? LIMIT 30`).all(text);
  } catch {
    rows = db.prepare(`SELECT id, kind, layer, name, path FROM nodes WHERE name LIKE ? OR path LIKE ? LIMIT 30`).all(`%${text}%`, `%${text}%`);
  }
  for (const row of rows) console.log(`[${row.layer}/${row.kind}] ${row.name}${row.path ? ` @ ${row.path}` : ''}\n  ${row.id}`);
  if (!rows.length) console.log('（无匹配）');
}

function cmdStats(db) {
  const kinds = db.prepare('SELECT kind, layer, COUNT(*) AS n FROM nodes GROUP BY kind, layer ORDER BY n DESC').all();
  const edgeKinds = db.prepare('SELECT kind, COUNT(*) AS n FROM edges GROUP BY kind ORDER BY n DESC').all();
  const meta = Object.fromEntries(db.prepare('SELECT k, v FROM meta').all().map((row) => [row.k, row.v]));
  console.log('nodes:');
  for (const row of kinds) console.log(`  ${row.layer}/${row.kind}: ${row.n}`);
  console.log('edges:');
  for (const row of edgeKinds) console.log(`  ${row.kind}: ${row.n}`);
  console.log(`meta: built_at=${meta.built_at} head=${(meta.head_sha || '').slice(0, 12)} version=${meta.version}`);
}

function cmdStale(db) {
  const meta = Object.fromEntries(db.prepare('SELECT k, v FROM meta').all().map((row) => [row.k, row.v]));
  if (!meta.repo) die('索引缺少 repo 元信息');
  const head = run('git', ['rev-parse', 'HEAD'], meta.repo);
  const current = head.status === 0 ? head.stdout.trim() : '';
  if (!meta.head_sha || !current) {
    console.log('无法判断新鲜度（缺少 HEAD）');
    return;
  }
  const dirty = run('git', ['status', '--porcelain'], meta.repo);
  const changed = dirty.stdout.trim().split('\n').filter(Boolean).length;
  if (meta.head_sha === current && changed === 0) console.log('索引是新的');
  else console.log(`索引可能过期：索引 HEAD=${meta.head_sha.slice(0, 12)}，当前 HEAD=${current.slice(0, 12)}，工作区变更 ${changed} 个文件；重跑 seg index`);
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') flags.json = true;
    else if (arg === '--all') flags.all = true;
    else if (arg === '--no-code') flags.noCode = true;
    else if (arg === '--changed') flags.changed = true;
    else if (arg === '--deep') flags.deep = true;
    else if (arg === '--help' || arg === '-h') flags.help = true;
    else if (arg === '--repo') flags.repo = argv[++index];
    else if (arg === '--sdd') flags.sdd = argv[++index];
    else if (arg === '--db') flags.db = argv[++index];
    else if (arg === '--depth') flags.depth = Number(argv[++index]);
    else positional.push(arg);
  }
  return { flags, positional };
}

function usage() {
  console.log(`ax-seg ${VERSION} — Software Engineering Graph（SDD + 代码）

用法：
  seg index  --repo <path> [--sdd <path>] [--db <path>] [--no-code]
  seg explain <ID|name> [--db <path>] [--json]
  seg dossier <REQ|ACC|TST> [--db <path>]
  seg trace <ID|name> [--db <path>] [--depth 4] [--deep]
  seg impact <path|ID|name> [--db <path>] [--depth 3] [--all]
  seg next [domain] [--db <path>]
  seg ready <ACC-ID> [--db <path>]
  seg orphans [--db <path>]
  seg search <text> [--db <path>]
  seg stats [--db <path>]
  seg stale [--db <path>]

默认 db：<repo>/.seg/seg.sqlite
confidence：exact / resolved / heuristic；impact 默认忽略 heuristic（--all 才看）`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const { flags, positional } = parseFlags(rest);
  if (!command || flags.help) {
    usage();
    return;
  }

  if (command === 'index') {
    const repo = path.resolve(flags.repo || process.cwd());
    if (!fs.existsSync(repo)) die(`repo 不存在：${repo}`);
    const sddDir = flags.sdd ? path.resolve(flags.sdd) : path.join(repo, 'sdd');
    if (!fs.existsSync(sddDir)) die(`找不到 sdd 目录：${sddDir}`);
    const dbPath = path.resolve(flags.db || path.join(repo, '.seg/seg.sqlite'));
    const packageDir = path.resolve(path.dirname(new URL(import.meta.url).pathname));
    if (flags.changed && fs.existsSync(dbPath)) {
      const signature = gitSignature(repo);
      try {
        const db = new DatabaseSync(dbPath);
        const row = db.prepare('SELECT v FROM meta WHERE k = ?').get('git_signature');
        db.close();
        const current = `${signature.head}:${signature.dirty}`;
        if (row && row.v === current) {
          console.log(JSON.stringify({ ok: true, skipped: true, reason: '无代码/sdd 变更，索引已是最新', head: signature.head.slice(0, 12), changedFiles: signature.changedFiles }, null, 2));
          return;
        }
      } catch {
        /* 旧索引缺 meta 时重建 */
      }
    }
    await initParsers(packageDir);
    info(`索引 ${repo}（sdd=${sddDir}, code=${flags.noCode ? 'off' : 'on'}）`);
    const result = buildIndex({ repo, sddDir, dbPath, withCode: !flags.noCode, packageDir });
    console.log(JSON.stringify({ ok: true, ...result }, null, 2));
    return;
  }

  const repoHint = flags.repo ? path.resolve(flags.repo) : process.cwd();
  const dbPath = path.resolve(flags.db || path.join(repoHint, '.seg/seg.sqlite'));
  const db = openExisting(dbPath);
  try {
    switch (command) {
      case 'explain': {
        const ref = positional[0];
        if (!ref) die('explain 需要 ID 或名称');
        cmdExplain(db, ref, { json: flags.json });
        break;
      }
      case 'impact': {
        const ref = positional[0];
        if (!ref) die('impact 需要 path/ID/名称');
        cmdImpact(db, ref, { depth: flags.depth || 3, includeHeuristic: Boolean(flags.all) });
        break;
      }
      case 'dossier': {
        const ref = positional[0];
        if (!ref) die('dossier 需要 REQ/ACC/TST ID');
        cmdDossier(db, ref);
        break;
      }
      case 'trace': {
        const ref = positional[0];
        if (!ref) die('trace 需要 ID 或名称');
        cmdTrace(db, ref, { depth: flags.depth || 4, deep: Boolean(flags.deep) });
        break;
      }
      case 'next':
        cmdNext(db, positional[0] || null);
        break;
      case 'ready': {
        const ref = positional[0];
        if (!ref) die('ready 需要 ACCID');
        cmdReady(db, ref);
        break;
      }
      case 'orphans':
        cmdOrphans(db);
        break;
      case 'search':
        if (!positional[0]) die('search 需要关键词');
        cmdSearch(db, positional[0]);
        break;
      case 'stats':
        cmdStats(db);
        break;
      case 'stale':
        cmdStale(db);
        break;
      default:
        usage();
        process.exitCode = 2;
    }
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(`seg: 未处理错误：${error && error.stack ? error.stack : error}`);
  process.exit(1);
});

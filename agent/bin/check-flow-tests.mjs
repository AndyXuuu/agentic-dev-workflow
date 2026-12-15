#!/usr/bin/env node
/**
 * check-flow-tests.mjs — 基于 FLOW 的黑盒测试增量门禁
 *
 * 目标：
 *   1. 禁止在 internal/ 等内部实现目录下新增测试文件（强制独立黑盒测试目录）。
 *   2. 禁止黑盒测试文件导入 internal/ 内部实现包（Go / TS / JS / Python）。
 *   3. 强制每个新增/受检测试文件声明归属标签：
 *      - SDD 路径：Flow: FLOW-<DOMAIN>-NNN（或 Flow: none + not-required 理由）+ Protects: ACC-<DOMAIN>-NNN
 *      - Fast Path 回归：Bug: <ISSUE-ID 或缺陷说明>
 *   4. 当传入 --sdd <dir> 时，校验声明的 FLOW-* 与 ACC-* ID 真实存在于 sdd/。
 *
 * 设计约束：
 *   - 仅使用 Node 内置模块，零第三方依赖。
 *   - 默认面向增量（--changed）或显式文件（--files），不破坏现役生产仓库历史测试，绝不修改任何源码。
 *   - 退出码：0 通过，1 阻断失败或用法错误。
 *
 * 用法：
 *   check-flow-tests.mjs --changed [--base <ref>] [--repo <dir>] [--sdd <dir>]
 *   check-flow-tests.mjs --files <file...> [--sdd <dir>]
 *   check-flow-tests.mjs --self-test
 *   check-flow-tests.mjs --help
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TEST_FILE_RE =
  /(?:_test\.go|\.(?:test|spec)\.[cm]?[jt]sx?|(?:^|\/)test_[^/]+\.py|_test\.py)$/i;

const INTERNAL_PATH_RE = /(?:^|\/)internal\//i;

const INTERNAL_IMPORT_PATTERNS = [
  // Go: import "module/internal/..." or named import foo "module/internal/..."
  {
    lang: 'go',
    ext: /\.go$/i,
    re: /"[^"\n]*\/internal(?:\/[^"\n]*)?"/,
  },
  // JS / TS: import ... from '.../internal/...' or require('.../internal/...')
  {
    lang: 'js/ts',
    ext: /\.[cm]?[jt]sx?$/i,
    re: /(?:from\s+|require\s*\(\s*)['"`][^'"`\n]*\/internal(?:\/[^'"`\n]*)?['"`]/,
  },
  // Python: from xxx.internal... import ... or import xxx.internal...
  {
    lang: 'python',
    ext: /\.py$/i,
    re: /^\s*(?:from\s+[A-Za-z0-9_.]*\.internal(?:\.[A-Za-z0-9_.]*)?\s+import|import\s+[A-Za-z0-9_.]*\.internal(?:\.[A-Za-z0-9_.]*)?)/,
  },
];

const NEW_TEST_FUNC_PATTERNS = [
  { ext: /\.go$/i, re: /^\s*func\s+Test[A-Za-z0-9_]*\s*\(/ },
  { ext: /\.[cm]?[jt]sx?$/i, re: /^\s*(?:it|test)\s*\(/ },
  { ext: /\.py$/i, re: /^\s*(?:async\s+)?def\s+test_[A-Za-z0-9_]*\s*\(/ },
];

const FLOW_TAG_RE = /\bFlow\s*[:：]\s*(.+)$/i;
const PROTECTS_TAG_RE = /\bProtects\s*[:：]\s*(.+)$/i;
const BUG_TAG_RE = /\bBug\s*[:：]\s*(.+)$/i;
const FLOW_ID_RE = /\bFLOW-[A-Za-z0-9]+-\d+\b/g;
const ACC_ID_RE = /\bACC-[A-Za-z0-9]+-\d+\b/g;

const HELP_TEXT = `用法：
  check-flow-tests.mjs --changed [--base <ref>] [--repo <dir>] [--sdd <dir>]
  check-flow-tests.mjs --files <file...> [--sdd <dir>]
  check-flow-tests.mjs --self-test
  check-flow-tests.mjs --help

说明：
  - --changed        仅检查相对 --base（默认 HEAD）新增或修改的测试文件（含未跟踪新测试文件）；
                     对新增的测试文件做整文件严格校验（禁 internal/ 路径与导入、必带归属声明）；
                     对已存在的历史测试文件仅校验本次 diff 新增行（纯删行/清理旧桩放行，
                     阻断新增 internal/ 导入以及在旧 internal 测试文件中偷加新测试用例）。
  - --files <f...>   直接检查指定测试文件（均按新增黑盒测试口径严格检查）。
  - --sdd <dir>      可选；若提供或仓库根存在 sdd/，校验文件中引用的 FLOW-* / ACC-* 存在于 sdd/。
  - --self-test      运行内置夹具自检（退出码 0 通过，1 失败）。
`;

class UsageError extends Error {}

function normalizeSlashes(p) {
  return String(p).replace(/\\/g, '/');
}

function isTestFile(filePath) {
  return TEST_FILE_RE.test(normalizeSlashes(filePath));
}

function collectSddIds(sddRoot) {
  const flows = new Set();
  const accs = new Set();
  if (!sddRoot || !fs.existsSync(sddRoot)) return { present: false, flows, accs };

  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.(md|json)$/i.test(entry.name)) {
        let text = '';
        try {
          text = fs.readFileSync(full, 'utf8');
        } catch {
          continue;
        }
        for (const m of text.matchAll(FLOW_ID_RE)) flows.add(m[0]);
        for (const m of text.matchAll(ACC_ID_RE)) accs.add(m[0]);
      }
    }
  };
  walk(path.resolve(sddRoot));
  return { present: true, flows, accs };
}

function stripCommentPrefix(line) {
  return line
    .trim()
    .replace(/^(?:\/\/+|#|\*+|\/\*+)\s*/, '')
    .replace(/\*\/$/, '')
    .trim();
}

function isCommentLine(raw) {
  const trimmed = raw.trim();
  return !trimmed || trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*');
}

function getAddedLinesFromDiff(repoRoot, baseRef, relPath) {
  const diff = execFileSync('git', ['-C', repoRoot, 'diff', '-U0', baseRef, '--', relPath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const added = [];
  let currentLine = 0;
  for (const line of diff.split(/\r?\n/)) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      currentLine = Number(hunk[1]);
      continue;
    }
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    if (line.startsWith('+')) {
      added.push({ line: currentLine, text: line.slice(1) });
      currentLine += 1;
    }
  }
  return added;
}

function checkTestFile({ absPath, relPath, isNew, addedLines, sddIds }) {
  const errors = [];
  const normRel = normalizeSlashes(relPath);

  if (isNew && INTERNAL_PATH_RE.test(normRel)) {
    errors.push(
      `${normRel}: 禁止在 internal/ 目录下新增测试文件（黑盒测试必须放在独立黑盒目录，如 tests/flows/ 或 sdd/conformance/）`,
    );
  }

  let text;
  try {
    text = fs.readFileSync(absPath, 'utf8');
  } catch (err) {
    errors.push(`${normRel}: 无法读取文件：${err.message}`);
    return errors;
  }

  const lines = text.split(/\r?\n/);
  const importRule = INTERNAL_IMPORT_PATTERNS.find((p) => p.ext.test(normRel));
  const testFuncRule = NEW_TEST_FUNC_PATTERNS.find((p) => p.ext.test(normRel));

  // 历史已存在文件的增量修改模式（--changed 且 isNew === false）
  if (!isNew && Array.isArray(addedLines)) {
    // 纯删行 / 清理失效桩：0 新增行直接放行
    if (addedLines.length === 0) return errors;

    // 1. 仅拦截本次新增的 internal/ 导入（不翻历史旧账）
    if (importRule) {
      for (const item of addedLines) {
        if (isCommentLine(item.text)) continue;
        if (importRule.re.test(item.text)) {
          errors.push(
            `${normRel}: 禁止测试导入 internal/ 内部实现包（第 ${item.line} 行）— 请通过外部边界契约测试`,
          );
        }
      }
    }

    const fileHasExistingInternalImport = Boolean(
      importRule && lines.some((raw) => !isCommentLine(raw) && importRule.re.test(raw)),
    );
    const isLegacyInternalFile = INTERNAL_PATH_RE.test(normRel) || fileHasExistingInternalImport;

    // 2. 禁止往历史 internal/ 测试或含旧 internal/ 导入的文件中偷加新测试函数
    if (isLegacyInternalFile) {
      if (testFuncRule) {
        for (const item of addedLines) {
          if (isCommentLine(item.text)) continue;
          if (testFuncRule.re.test(item.text)) {
            errors.push(
              `${normRel}: 禁止在历史 internal/ 内部测试文件中新增测试用例（第 ${item.line} 行）— 新测试请写入独立黑盒目录`,
            );
          }
        }
      }
      return errors;
    }
  }

  // 1. 禁止 import internal/ 内部包（新文件 / --files / 干净黑盒测试文件）
  if (importRule) {
    for (let i = 0; i < lines.length; i += 1) {
      const raw = lines[i];
      if (isCommentLine(raw)) continue;
      if (importRule.re.test(raw)) {
        errors.push(
          `${normRel}: 禁止测试导入 internal/ 内部实现包（第 ${i + 1} 行）— 请通过外部边界契约测试`,
        );
      }
    }
  }

  // 2. 检查 Flow / Protects / Bug 归属标签（只扫描注释行）
  const declaredFlows = [];
  let hasFlowNoneWithReason = false;
  let hasBareFlowNone = false;
  const declaredAccs = [];
  let hasBugTag = false;

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (!/^(?:\/\/|#|\/\*|\*)/.test(raw)) continue;
    const clean = stripCommentPrefix(raw);

    const flowMatch = FLOW_TAG_RE.exec(clean);
    if (flowMatch) {
      const val = flowMatch[1].trim();
      const ids = val.match(FLOW_ID_RE);
      if (ids && ids.length) {
        for (const id of ids) declaredFlows.push({ id, line: i + 1 });
      } else if (/^none\b/i.test(val)) {
        if (/not-required/i.test(val) || val.replace(/^none\b/i, '').trim().length >= 4) {
          hasFlowNoneWithReason = true;
        } else {
          hasBareFlowNone = true;
        }
      }
    }

    const protectsMatch = PROTECTS_TAG_RE.exec(clean);
    if (protectsMatch) {
      const ids = protectsMatch[1].match(ACC_ID_RE);
      if (ids && ids.length) {
        for (const id of ids) declaredAccs.push({ id, line: i + 1 });
      }
    }

    const bugMatch = BUG_TAG_RE.exec(clean);
    if (bugMatch && bugMatch[1].trim().length >= 3) {
      hasBugTag = true;
    }
  }

  const hasValidSddAttribution =
    (declaredFlows.length > 0 || hasFlowNoneWithReason) && declaredAccs.length > 0;

  if (!hasValidSddAttribution && !hasBugTag) {
    if (hasBareFlowNone) {
      errors.push(
        `${normRel}: Flow: none 必须附带 not-required 理由（例如 // Flow: none (not-required: 单步查询)）`,
      );
    } else {
      errors.push(
        `${normRel}: 缺少测试归属声明 — 需在注释中声明「Flow: FLOW-<DOMAIN>-NNN（或 none + not-required 理由）」+「Protects: ACC-<DOMAIN>-NNN」，或 Fast Path 回归「Bug: <ISSUE/原因>」`,
      );
    }
  }

  // 3. 若提供了 sdd/，核验声明的 FLOW-* / ACC-* 存在
  if (sddIds && sddIds.present) {
    for (const item of declaredFlows) {
      if (!sddIds.flows.has(item.id)) {
        errors.push(`${normRel}: 声明的 ${item.id} 未在 sdd/ 中定义（第 ${item.line} 行）`);
      }
    }
    for (const item of declaredAccs) {
      if (!sddIds.accs.has(item.id)) {
        errors.push(`${normRel}: 声明的 ${item.id} 未在 sdd/ 中定义（第 ${item.line} 行）`);
      }
    }
  }

  return errors;
}

function discoverChangedTestFiles(repoRoot, baseRef) {
  const results = new Map();
  const git = (args) =>
    execFileSync('git', ['-C', repoRoot, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  // 1. 相对 baseRef 的新增/修改文件
  const diffOut = git(['diff', '--name-status', '--diff-filter=AM', baseRef]);
  for (const line of diffOut.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    const status = parts[0].trim();
    const rel = parts[parts.length - 1].trim();
    if (!rel || !isTestFile(rel)) continue;
    const isNew = status.startsWith('A');
    results.set(rel, {
      absPath: path.resolve(repoRoot, rel),
      relPath: rel,
      isNew,
      addedLines: isNew ? null : getAddedLinesFromDiff(repoRoot, baseRef, rel),
    });
  }

  // 2. 未跟踪的新测试文件
  const untrackedOut = git(['ls-files', '--others', '--exclude-standard']);
  for (const line of untrackedOut.split(/\r?\n/)) {
    const rel = line.trim();
    if (!rel || !isTestFile(rel)) continue;
    results.set(rel, {
      absPath: path.resolve(repoRoot, rel),
      relPath: rel,
      isNew: true,
    });
  }

  return Array.from(results.values()).sort((a, b) => a.relPath.localeCompare(b.relPath));
}

function parseArgs(argv) {
  const opts = {
    mode: null,
    base: 'HEAD',
    repo: process.cwd(),
    sdd: null,
    files: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') return { mode: 'help' };
    if (arg === '--self-test') {
      if (opts.mode) throw new UsageError('一次只能指定一个模式');
      opts.mode = 'self-test';
    } else if (arg === '--changed') {
      if (opts.mode) throw new UsageError('一次只能指定一个模式');
      opts.mode = 'changed';
    } else if (arg === '--files') {
      if (opts.mode) throw new UsageError('一次只能指定一个模式');
      opts.mode = 'files';
      while (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        i += 1;
        opts.files.push(argv[i]);
      }
    } else if (arg === '--base') {
      if (i + 1 >= argv.length) throw new UsageError('--base 缺少参数');
      i += 1;
      opts.base = argv[i];
    } else if (arg === '--repo') {
      if (i + 1 >= argv.length) throw new UsageError('--repo 缺少参数');
      i += 1;
      opts.repo = path.resolve(argv[i]);
    } else if (arg === '--sdd') {
      if (i + 1 >= argv.length) throw new UsageError('--sdd 缺少参数');
      i += 1;
      opts.sdd = path.resolve(argv[i]);
    } else {
      throw new UsageError(`未知参数：${arg}`);
    }
  }
  if (!opts.mode) throw new UsageError('缺少模式参数（--changed / --files / --self-test / --help）');
  if (opts.mode === 'files' && opts.files.length === 0) {
    throw new UsageError('--files 至少需要一个测试文件路径');
  }
  return opts;
}

function runCli(argv, io) {
  const cli = io || {
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
  };

  let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    cli.err(`错误：${error.message}\n`);
    cli.err('提示：运行 `check-flow-tests.mjs --help` 查看用法\n');
    return 1;
  }

  if (opts.mode === 'help') {
    cli.out(HELP_TEXT);
    return 0;
  }

  if (opts.mode === 'self-test') {
    return runSelfTest(cli) ? 0 : 1;
  }

  const sddDir = opts.sdd || (fs.existsSync(path.join(opts.repo, 'sdd')) ? path.join(opts.repo, 'sdd') : null);
  const sddIds = collectSddIds(sddDir);

  let targets = [];
  if (opts.mode === 'changed') {
    try {
      targets = discoverChangedTestFiles(opts.repo, opts.base);
    } catch (error) {
      cli.err(`错误：无法扫描 git 变更：${error.message}\n`);
      return 1;
    }
  } else {
    targets = opts.files
      .filter((f) => isTestFile(f))
      .map((f) => {
        const absPath = path.resolve(f);
        const relPath = path.relative(opts.repo, absPath) || f;
        return { absPath, relPath, isNew: true };
      });
  }

  if (targets.length === 0) {
    cli.out('check-flow-tests: OK（0 个受检测试文件）\n');
    return 0;
  }

  const allErrors = [];
  for (const target of targets) {
    allErrors.push(...checkTestFile({ ...target, sddIds }));
  }

  if (allErrors.length > 0) {
    for (const err of allErrors) cli.err(`${err}\n`);
    cli.err(`check-flow-tests: FAILED（${allErrors.length} 条问题 / ${targets.length} 个测试文件）\n`);
    return 1;
  }

  cli.out(
    `check-flow-tests: OK（${targets.length} 个黑盒测试文件全部通过${sddIds.present ? '，已核对 sdd/ ID' : ''}）\n`,
  );
  return 0;
}

function writeDeep(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function captureRun(argv) {
  const out = [];
  const err = [];
  const code = runCli(argv, {
    out: (s) => out.push(s),
    err: (s) => err.push(s),
  });
  return { code, out: out.join(''), err: err.join('') };
}

function runSelfTest(cli) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-flow-tests-selftest-'));
  let failed = 0;

  const assertCase = (name, actual, wantCode, wantErrSnippet) => {
    const ok =
      actual.code === wantCode && (!wantErrSnippet || actual.err.includes(wantErrSnippet));
    cli.out(`  ${ok ? '✓' : '✗'} ${name}\n`);
    if (!ok) {
      failed += 1;
      cli.out(`      期望 exit=${wantCode}${wantErrSnippet ? `, err 含「${wantErrSnippet}」` : ''}\n`);
      cli.out(`      实际 exit=${actual.code}, out=${actual.out.trim()}, err=${actual.err.trim()}\n`);
    }
  };

  try {
    const sddDir = path.join(tmp, 'sdd');
    writeDeep(
      path.join(sddDir, 'flows/order.md'),
      '# FLOW\n## FLOW-ORDER-001 — Create Order\n',
    );
    writeDeep(
      path.join(sddDir, 'specs/order/oracle.md'),
      '# ORACLE\n### ACC-ORDER-001 — Idempotent create\n### ACC-ORDER-002 — Single step query\n',
    );

    const goodFlow = path.join(tmp, 'tests/flows/order/flow_order_001_test.go');
    writeDeep(
      goodFlow,
      `package order_flows_test
// Flow: FLOW-ORDER-001
// Protects: ACC-ORDER-001
import (
\t"net/http"
\t"testing"
)
func TestFlowOrder001(t *testing.T) { _ = http.StatusOK }
`,
    );

    const goodSingleStep = path.join(tmp, 'tests/flows/order/acc_order_002_test.go');
    writeDeep(
      goodSingleStep,
      `package order_flows_test
// Flow: none (not-required: 单步只读查询)
// Protects: ACC-ORDER-002
import "testing"
func TestAccOrder002(t *testing.T) {}
`,
    );

    const goodBug = path.join(tmp, 'tests/flows/order/bug_regression_test.ts');
    writeDeep(
      goodBug,
      `// Bug: ISSUE-101 并发重复回调扣两次
import { expect } from 'vitest'
`,
    );

    const badInternalPath = path.join(tmp, 'app/internal/order/order_test.go');
    writeDeep(
      badInternalPath,
      `package order
// Flow: FLOW-ORDER-001
// Protects: ACC-ORDER-001
import "testing"
func TestInternal(t *testing.T) {}
`,
    );

    const badInternalImport = path.join(tmp, 'tests/flows/order/bad_import_test.go');
    writeDeep(
      badInternalImport,
      `package order_flows_test
// Flow: FLOW-ORDER-001
// Protects: ACC-ORDER-001
import (
\t"example.com/repo/internal/service"
\t"testing"
)
func TestBadImport(t *testing.T) { _ = service.Run }
`,
    );

    const badMissingTag = path.join(tmp, 'tests/flows/order/no_tag_test.go');
    writeDeep(
      badMissingTag,
      `package order_flows_test
import "testing"
func TestNoTag(t *testing.T) {}
`,
    );

    const badUnknownFlow = path.join(tmp, 'tests/flows/order/bad_flow_id_test.go');
    writeDeep(
      badUnknownFlow,
      `package order_flows_test
// Flow: FLOW-ORDER-999
// Protects: ACC-ORDER-001
import "testing"
func TestUnknownFlow(t *testing.T) {}
`,
    );

    assertCase(
      '合法 FLOW 黑盒测试通过',
      captureRun(['--files', goodFlow, '--repo', tmp, '--sdd', sddDir]),
      0,
    );
    assertCase(
      '合法 not-required 单步黑盒测试通过',
      captureRun(['--files', goodSingleStep, '--repo', tmp, '--sdd', sddDir]),
      0,
    );
    assertCase(
      '合法 Fast Path Bug 回归黑盒测试通过',
      captureRun(['--files', goodBug, '--repo', tmp, '--sdd', sddDir]),
      0,
    );
    assertCase(
      '阻断 internal/ 目录下新增测试',
      captureRun(['--files', badInternalPath, '--repo', tmp, '--sdd', sddDir]),
      1,
      '禁止在 internal/ 目录下新增测试文件',
    );
    assertCase(
      '阻断测试导入 internal/ 内部包',
      captureRun(['--files', badInternalImport, '--repo', tmp, '--sdd', sddDir]),
      1,
      '禁止测试导入 internal/ 内部实现包',
    );
    assertCase(
      '阻断缺少 Flow/Protects/Bug 归属声明',
      captureRun(['--files', badMissingTag, '--repo', tmp, '--sdd', sddDir]),
      1,
      '缺少测试归属声明',
    );
    assertCase(
      '阻断引用 sdd/ 中不存在的 FLOW ID',
      captureRun(['--files', badUnknownFlow, '--repo', tmp, '--sdd', sddDir]),
      1,
      '未在 sdd/ 中定义',
    );

    // --changed 增量历史文件回归场景（独立临时 git 仓）
    const gitRepo = path.join(tmp, 'git-repo');
    const gitExec = (args) =>
      execFileSync('git', ['-C', gitRepo, ...args], { stdio: 'ignore' });
    fs.mkdirSync(gitRepo, { recursive: true });
    gitExec(['init']);
    gitExec(['config', 'user.email', 'selftest@example.com']);
    gitExec(['config', 'user.name', 'SelfTest']);

    const legacyAdapter = path.join(gitRepo, 'tests/legacy/adapters_test.go');
    const legacyOriginal = `package legacy_test
import (
\t"example.com/repo/internal/adapter"
\t"testing"
)
func TestOldStub(t *testing.T) {
\t_ = adapter.Run
\t// stale line 1
\t// stale line 2
}
`;
    writeDeep(legacyAdapter, legacyOriginal);
    gitExec(['add', '.']);
    gitExec(['commit', '-m', 'init legacy test']);

    // 场景 8：历史含 internal/ 导入的测试文件仅删除失效行 -> 放行
    writeDeep(
      legacyAdapter,
      `package legacy_test
import (
\t"example.com/repo/internal/adapter"
\t"testing"
)
func TestOldStub(t *testing.T) {
\t_ = adapter.Run
}
`,
    );
    assertCase(
      '历史测试文件仅删除失效桩行（--changed 放行）',
      captureRun(['--changed', '--repo', gitRepo]),
      0,
    );

    // 场景 9：历史测试文件新增 internal/ 导入 -> 阻断
    writeDeep(
      legacyAdapter,
      `package legacy_test
import (
\t"example.com/repo/internal/adapter"
\t"example.com/repo/internal/service"
\t"testing"
)
func TestOldStub(t *testing.T) {
\t_ = adapter.Run
\t_ = service.Run
}
`,
    );
    assertCase(
      '历史测试文件新增 internal/ 导入（--changed 阻断）',
      captureRun(['--changed', '--repo', gitRepo]),
      1,
      '禁止测试导入 internal/ 内部实现包',
    );

    // 场景 10：历史含 internal/ 导入的测试文件新增 Test 函数 -> 阻断
    writeDeep(
      legacyAdapter,
      `${legacyOriginal}\nfunc TestSmuggledInternal(t *testing.T) {}\n`,
    );
    assertCase(
      '历史含 internal/ 导入的测试文件新增测试用例（--changed 阻断）',
      captureRun(['--changed', '--repo', gitRepo]),
      1,
      '禁止在历史 internal/ 内部测试文件中新增测试用例',
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  cli.out(`check-flow-tests --self-test: ${failed === 0 ? 'ALL PASSED (10/10)' : `FAILED (${failed})`}\n`);
  return failed === 0;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  process.exit(runCli(process.argv.slice(2)));
}

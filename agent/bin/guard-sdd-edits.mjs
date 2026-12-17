#!/usr/bin/env node
/**
 * guard-sdd-edits.mjs — Git pre-commit guard against unapproved edits to accepted SDD specs/oracles.
 *
 * Zero third-party dependencies. Runs only when staged changes touch sdd/(slices|specs|contracts)/,
 * adding 0ms overhead to normal coding turns and working across all agents (Claude/Codex/Antigravity/Cursor).
 *
 * Escape hatch for explicit Owner-approved spec amendments:
 *   ALLOW_SDD_AMEND=1 git commit -m "..."
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROTECTED_PATH_RE = /(^|\/)sdd\/(slices|specs|contracts)\/.+\.md$/i;
const LOCKED_STATUS_RE =
  /^(?:\s*[-*]?\s*(?:status|状态)\s*[:：]\s*[`"']?(accepted|executing|done)[`"']?(?:\s|$))/im;

const HELP_TEXT = `Usage:
  node agent/bin/guard-sdd-edits.mjs --staged [--repo <dir>]
  node agent/bin/guard-sdd-edits.mjs --self-test

Options:
  - --staged       Check staged changes (git diff --cached) for modified/deleted SDD specs/oracles
                   whose HEAD status is already accepted, executing, or done.
  - --repo <dir>   Target Git repository root (defaults to current working directory).
  - --self-test    Run built-in self-test fixture suite (6 cases; exit 0 on pass, 1 on fail).
  - Override       Set ALLOW_SDD_AMEND=1 for explicit Owner-approved spec amendments.
`;

function normalizeSlashes(p) {
  return String(p || '').replace(/\\/g, '/');
}

function isProtectedSddPath(relPath) {
  return PROTECTED_PATH_RE.test(normalizeSlashes(relPath));
}

function detectLockedStatus(markdownText) {
  if (!markdownText) return null;
  const head = String(markdownText).split(/\r?\n/).slice(0, 40).join('\n');
  const m = LOCKED_STATUS_RE.exec(head);
  return m ? m[1].toLowerCase() : null;
}

function getStagedModifiedFiles(repoRoot) {
  const out = execFileSync(
    'git',
    ['-C', repoRoot, 'diff', '--cached', '--name-status', '--diff-filter=MD'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const files = [];
  for (const rawLine of out.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split('\t');
    const rel = parts[parts.length - 1]?.trim();
    if (rel && isProtectedSddPath(rel)) {
      files.push(normalizeSlashes(rel));
    }
  }
  return files;
}

function readHeadFile(repoRoot, relPath) {
  try {
    return execFileSync('git', ['-C', repoRoot, 'show', `HEAD:${relPath}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    return null;
  }
}

function checkStaged(repoRoot, env = process.env) {
  if (env.ALLOW_SDD_AMEND === '1' || env.ALLOW_SDD_AMEND === 'true') {
    return { ok: true, violations: [], bypassed: true };
  }
  const candidates = getStagedModifiedFiles(repoRoot);
  if (candidates.length === 0) {
    return { ok: true, violations: [], bypassed: false };
  }
  const violations = [];
  for (const relPath of candidates) {
    const headContent = readHeadFile(repoRoot, relPath);
    const lockedStatus = detectLockedStatus(headContent);
    if (lockedStatus) {
      violations.push({ relPath, lockedStatus });
    }
  }
  return { ok: violations.length === 0, violations, bypassed: false };
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-sdd-edits-'));
  let failed = 0;

  const git = (args) =>
    execFileSync('git', ['-C', tmp, ...args], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

  const writeRel = (rel, content) => {
    const full = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  };

  const assertCase = (name, actualOk, expectOk) => {
    if (actualOk === expectOk) {
      process.stdout.write(`  PASS ${name}\n`);
    } else {
      failed += 1;
      process.stderr.write(`  FAIL ${name} (expected ok=${expectOk}, got ok=${actualOk})\n`);
    }
  };

  try {
    git(['init']);
    git(['config', 'user.email', 'selftest@example.com']);
    git(['config', 'user.name', 'SelfTest']);

    writeRel('sdd/slices/S1-draft/spec.md', '# Draft\n\n- Status: `draft`\n');
    writeRel('sdd/slices/S1-pay/oracle.md', '# ORACLE\n\n## Identity\n- Status: `accepted`\n');
    writeRel('sdd/contracts/S2-order.md', '# S2\n\n## Identity\n- Status: `executing`\n');
    writeRel('sdd/delivery/pay.md', '# Delivery\n\n- Status: `done`\n');
    git(['add', '.']);
    git(['commit', '-m', 'init']);

    writeRel('sdd/slices/S1-new/spec.md', '# New\n\n- Status: `draft`\n');
    git(['add', 'sdd/slices/S1-new/spec.md']);
    assertCase('allow newly added SDD spec file', checkStaged(tmp, {}).ok, true);
    git(['reset', 'HEAD', '--', 'sdd/slices/S1-new/spec.md']);

    writeRel('sdd/slices/S1-draft/spec.md', '# Draft\n\n- Status: `draft`\n- updated\n');
    git(['add', 'sdd/slices/S1-draft/spec.md']);
    assertCase('allow editing draft spec', checkStaged(tmp, {}).ok, true);
    git(['reset', 'HEAD', '--', 'sdd/slices/S1-draft/spec.md']);

    writeRel('sdd/delivery/pay.md', '# Delivery\n\n- Status: `done`\n- evidence added\n');
    git(['add', 'sdd/delivery/pay.md']);
    assertCase('allow updating sdd/delivery ledger', checkStaged(tmp, {}).ok, true);
    git(['reset', 'HEAD', '--', 'sdd/delivery/pay.md']);

    writeRel('sdd/slices/S1-pay/oracle.md', '# ORACLE\n\n## Identity\n- Status: `accepted`\n- tampered\n');
    git(['add', 'sdd/slices/S1-pay/oracle.md']);
    assertCase('block editing accepted oracle', checkStaged(tmp, {}).ok, false);

    assertCase('allow explicit ALLOW_SDD_AMEND=1 override', checkStaged(tmp, { ALLOW_SDD_AMEND: '1' }).ok, true);
    git(['reset', 'HEAD', '--', 'sdd/slices/S1-pay/oracle.md']);

    writeRel('sdd/contracts/S2-order.md', '# S2\n\n## Identity\n- Status: `executing`\n- tampered\n');
    git(['add', 'sdd/contracts/S2-order.md']);
    assertCase('block editing executing contract', checkStaged(tmp, {}).ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  process.stdout.write(
    `guard-sdd-edits --self-test: ${failed === 0 ? 'ALL PASSED (6/6)' : `FAILED (${failed})`}\n`,
  );
  return failed === 0;
}

function main() {
  const args = process.argv.slice(2);
  let repoRoot = process.cwd();
  let mode = 'staged';

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '-h' || a === '--help') {
      process.stdout.write(HELP_TEXT);
      process.exit(0);
    } else if (a === '--self-test') {
      mode = 'self-test';
    } else if (a === '--staged') {
      mode = 'staged';
    } else if (a === '--repo') {
      repoRoot = path.resolve(args[++i] || '.');
    } else {
      process.stderr.write(`Unknown argument: ${a}\n`);
      process.exit(2);
    }
  }

  if (mode === 'self-test') {
    process.exit(runSelfTest() ? 0 : 1);
  }

  const res = checkStaged(repoRoot, process.env);
  if (!res.ok) {
    process.stderr.write('guard-sdd-edits: commit blocked — unapproved edits to locked SDD spec/oracle:\n');
    for (const v of res.violations) {
      process.stderr.write(`  - ${v.relPath} (HEAD status: ${v.lockedStatus})\n`);
    }
    process.stderr.write(
      'Allowed path: never rewrite accepted specs during implementation. For Owner-approved amendments, run:\n' +
        '  ALLOW_SDD_AMEND=1 git commit ...\n',
    );
    process.exit(1);
  }
  process.exit(0);
}

main();

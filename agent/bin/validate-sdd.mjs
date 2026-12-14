#!/usr/bin/env node
/**
 * validate-sdd.mjs — SDD v2 规范机器校验器（契约 / 索引 / 追溯 / 证据）
 *
 * 依据：agent/docs/SDD_METHOD.md 第 10 节「机器校验与门禁接入」；R6–R9 约定：
 * 按切片分文件（sdd/slices/<S1-id>/）、CAP 可空（cap: none）；
 * R10 约定：切片级 ACC/TST 数字后缀从 100 起（域规范与 S2 契约不受影响）。
 * 模板：SDD_SLICE.md（S1）/ SDD_BOUNDARY.md（S2）/
 * SPEC_DOMAIN.md（领域 spec.md）/ ORACLE.md / TEST_PLAN.md。
 *
 * 设计约束：
 * - 仅使用 Node 内置模块（node:fs / node:path / node:process / node:os /
 *   node:child_process / node:url），无第三方依赖。
 * - 退出码只有 0（全部通过）与 1（存在失败或用法错误）。
 * - 失败逐条输出 `<path>: <reason>`，能带行号时附「（第 N 行）」。
 * - 机器只守结构、状态、追溯与可解析证据；判据语义质量由人评审（见 --help 的“已知限制”）。
 *
 * 用法见文件末尾 HELP_TEXT 或运行 `--help`。
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// ============================================================================
// 常量与枚举
// ============================================================================

/** 规范状态机：draft → accepted → executing → done，异常 blocked，被替代 superseded。 */
const STATUSES = ['draft', 'accepted', 'executing', 'blocked', 'done', 'superseded'];

/** 人工介入类型（SDD_METHOD 8.1）；等待前置/验证/验收/证据一律 none。 */
const INTERVENTION_TYPES = [
  'none',
  'owner_decision',
  'cross_workspace',
  'environment_provision',
  'release_approval',
  'user_choice',
];

/** 领域/模块索引中的角色枚举。 */
const DOMAIN_ROLES = ['business-domain', 'supporting-baseline', 'supporting-capability'];

/** 领域/模块索引中的状态枚举。 */
const INDEX_STATUSES = ['current', 'draft', 'retired'];

/** S1/S2 规范文件名：<tier>-<slug>.md。 */
const CONTRACT_FILE_RE = /^(S[12])-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

/** 领域规范文件名。 */
const SPEC_FILE_RE = /^spec\.md$/;

/** 切片目录（R7）：sdd/slices/<S1-id>/。 */
const SLICE_DIR_RE = /^S1-([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** 切片目录下约定文件；oracle.md / test.md 不是契约，只做结构检查。 */
const SLICE_FILE_NAMES = ['spec.md', 'oracle.md', 'test.md'];

/** 切片 L3 文件身份 ID 前缀与切片追溯 ID。 */
const ORACLE_ID_PREFIX = 'ORACLE-';
const TESTPLAN_ID_PREFIX = 'TESTPLAN-';
const CAP_ID_RE = /^CAP-[A-Za-z0-9]+-\d{2,}$/;
const ACC_ID_INLINE_RE = /\bACC-[A-Za-z0-9]+-\d{2,}\b/;
const TST_ID_INLINE_RE = /\bTST-[A-Za-z0-9]+-\d{2,}\b/;
const CAP_ID_INLINE_RE = /\bCAP-[A-Za-z0-9]+-\d{2,}\b/g;

/** ACC 引用（支持范围与斜杠缩写）：ACC-ADMIN-001、ACC-NEXUS-001..003、ACC-ALERT-002/003。 */
const ACC_REF_RE = /ACC-([A-Za-z0-9]+)-(\d+)(?:\.\.(\d+)|((?:\/\d+)+))?/g;

/** ACC 定义面：判据正文与验收表所在的 spec.md / oracle.md。 */
const ACC_DEFINITION_FILE_NAMES = ['spec.md', 'oracle.md'];

/** 域级 L3：ORACLE 判据必备字段、Evidence level 枚举与标题正则。 */
const ORACLE_ACC_FIELDS = [
  'Passes when',
  'Fails on',
  'Where',
  'Evidence',
  'Evidence level',
  'Protects',
  'Negative proof',
];
const ORACLE_EVIDENCE_LEVELS = ['automated', 'manual', 'unverified'];
const ACC_H3_RE = /^###\s+(ACC-[A-Za-z0-9]+-\d+)\b/;
const TST_H3_RE = /^###\s+(TST-[A-Za-z0-9]+-\d+)\b/;
const TST_ID_TOKEN_RE = /\bTST-[A-Za-z0-9]+-\d+\b/g;

// 身份段字段的正则（按行匹配，允许列表符号）。
const ID_RE = /^\s*[-*+]?\s*ID(?:\s*[/／]\s*编号)?\s*[:：]\s*(.*)$/i;
// 双语模板把字段写成「Tier / 层级: ...」「Status / 状态: ...」，允许两侧互换。
const TIER_RE =
  /^\s*[-*+]?\s*(?:层级(?:\s*[/／]\s*Tier)?|Tier(?:\s*[/／]\s*层级)?)\s*[:：]\s*(.*)$/i;
const STATUS_RE =
  /^\s*[-*+]?\s*(?:状态(?:\s*[/／]\s*Status)?|Status(?:\s*[/／]\s*状态)?)\s*[:：]\s*(.*)$/i;
const OWNER_RE =
  /^\s*[-*+]?\s*(?:可问责\s*Owner(?:\s*[/／]\s*负责人)?|Owner(?:\s*[/／]\s*负责人)?|负责人(?:\s*[/／]\s*Owner)?)\s*[:：]\s*(.*)$/i;
const INTERVENTION_RE =
  /^\s*[-*+]?\s*(?:干预(?:\s*[/／]\s*Intervention)?|Intervention(?:\s*[/／]\s*干预)?)\s*[:：]\s*(.*)$/i;

/** 所有层级都必需的基础章节；标题允许中英两种写法，括号内容忽略。 */
const BASE_SECTIONS = [
  { key: 'identity', label: '身份（Identity）', match: (h) => /^(身份|identity)$/.test(h) },
  {
    key: 'goal',
    label: '业务目标与背景（Goal / Background）',
    match: (h) => /业务目标|目标与背景|^goal\b|^background\b/.test(h),
  },
  { key: 'terms', label: '业务术语（Terms）', match: (h) => /术语|^terms?\b|^glossary\b/.test(h) },
  { key: 'rules', label: '业务规则（Rules）', match: (h) => /规则|^rules?\b/.test(h) },
  {
    key: 'io',
    label: '输入与输出（Inputs / Outputs）',
    match: (h) => /输入.*输出|^inputs?\b|^outputs?\b|^i\/o$/.test(h),
  },
  { key: 'invariants', label: '不变量（Invariants）', match: (h) => /不变量|^invariants?\b/.test(h) },
  { key: 'scope', label: '范围（Scope）', match: (h) => /^(范围|scope)$/.test(h) },
  { key: 'acceptance', label: '验收（Acceptance）', match: (h) => /验收|^acceptance\b|^oracle/.test(h) },
  {
    key: 'verification',
    label: '验证（Verification）',
    match: (h) => /^验证|^verification\b|^evidence\b/.test(h),
  },
  {
    key: 'assumptions',
    label: '假设（Assumptions）',
    match: (h) => /假设|^assumptions?\b|^open questions?\b|未决/.test(h),
  },
];

/** S2 边界规范追加章节。 */
const S2_EXTRA_SECTIONS = [
  {
    key: 'changeBoundary',
    label: '变更的边界（Change Boundary）',
    match: (h) => /变更的边界|边界与责任|^change boundary\b|^boundary\b/.test(h),
  },
  { key: 'decisions', label: '决策（Decisions）', match: (h) => /^(决策|decisions?)$/.test(h) },
  {
    key: 'dataSecurity',
    label: '数据、安全与外部效应（Data / Security / External Effects）',
    match: (h) => /数据.*安全|安全.*外部|外部效应|^data\b.*(security|external)|external effects?/.test(h),
  },
  {
    key: 'concurrency',
    label: '并发与恢复（Concurrency / Recovery）',
    match: (h) => /并发|^concurrency\b|^recovery\b/.test(h),
  },
  {
    key: 'migration',
    label: '迁移、发布与回滚（Migration / Release / Rollback）',
    match: (h) => /迁移|^migration\b|^release\b|rollback/.test(h),
  },
];

// ============================================================================
// 通用工具
// ============================================================================

class UsageError extends Error {}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function truncate(text, max) {
  const t = String(text).trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function cleanValue(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/^[\s`'"*]+/, '')
    .replace(/[\s`'"*]+$/, '')
    .trim();
}

function cleanId(raw) {
  const value = cleanValue(raw);
  const matched = /^[A-Za-z0-9][A-Za-z0-9_.:-]*/.exec(value);
  return matched ? matched[0] : '';
}

function displayPath(file) {
  const abs = path.resolve(file);
  const rel = path.relative(process.cwd(), abs);
  if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return rel;
  return abs;
}

function pushError(errors, file, reason, line) {
  errors.push({ file: path.resolve(file), reason, line: line || null });
}

function sortErrors(errors) {
  return errors.slice().sort((a, b) => {
    const pa = displayPath(a.file);
    const pb = displayPath(b.file);
    if (pa !== pb) return pa.localeCompare(pb);
    if ((a.line || 0) !== (b.line || 0)) return (a.line || 0) - (b.line || 0);
    return a.reason.localeCompare(b.reason);
  });
}

function formatErrors(errors) {
  return sortErrors(errors).map((err) => {
    const suffix = err.line ? `（第 ${err.line} 行）` : '';
    return `${displayPath(err.file)}: ${err.reason}${suffix}`;
  });
}

function readTextFile(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    return { error };
  }
}

/**
 * 章节内字段：返回第一个匹配行。
 * @returns {{value: string, line: number, raw: string}|null}
 */
function fieldLine(section, regex) {
  if (!section) return null;
  for (const item of section.lines) {
    const matched = regex.exec(item.text);
    if (matched) {
      return { value: matched[1] !== undefined ? matched[1] : '', line: item.line, raw: item.text };
    }
  }
  return null;
}

// ============================================================================
// Markdown 章节解析（围栏代码块内的 ## 不算标题）
// ============================================================================

function normalizeHeading(raw) {
  return String(raw)
    .replace(/[*_`]/g, ' ')
    .replace(/[（(][^（）()]*[）)]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseSections(text) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  let current = null;
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!fence && (trimmed.startsWith('```') || trimmed.startsWith('~~~'))) {
      fence = trimmed.slice(0, 3);
    } else if (fence && trimmed === fence) {
      fence = null;
    }
    if (!fence) {
      const matched = /^##(?!##)[ \t]+(.+?)[ \t]*$/.exec(raw);
      if (matched) {
        if (current) sections.push(current);
        const heading = matched[1].replace(/[ \t]+#+[ \t]*$/, '').trim();
        current = { heading, normalized: normalizeHeading(heading), line: i + 1, lines: [] };
        continue;
      }
    }
    if (current) current.lines.push({ text: raw, line: i + 1 });
  }
  if (current) sections.push(current);
  return sections;
}

function parseAllLines(text) {
  return text.split(/\r?\n/).map((line, index) => ({ text: line, line: index + 1 }));
}

function findSection(sections, def) {
  return sections.find((section) => def.match(section.normalized)) || null;
}

function sectionText(section) {
  return section ? section.lines.map((item) => item.text).join('\n') : '';
}

function isTableSeparator(trimmed) {
  return /^\|?[\s:|-]*---[\s:|-]*\|?$/.test(trimmed);
}

function isEmptyTableRow(trimmed) {
  return /^\|(?:\s*\|)+\s*$/.test(trimmed);
}

function isListItemMarkerOnly(trimmed) {
  return /^(?:[-*+]|\d+[.)])\s*$/.test(trimmed);
}

function isItalicPlaceholderLine(trimmed) {
  return /^(?<![A-Za-z0-9])_[^_\n]{2,}_(?![A-Za-z0-9])$/.test(trimmed);
}

function isFieldLabelOnly(trimmed) {
  return /^[-*]\s*[^:：\n]{1,40}[:：]\s*$/.test(trimmed);
}

/** 章节是否包含实质内容（忽略空表格行、空列表项、模板斜体提示与空字段标签）。 */
function hasMeaningfulContent(section) {
  if (!section) return false;
  let fence = null;
  for (const item of section.lines) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    if (fence) {
      if (trimmed === fence) {
        fence = null;
        continue;
      }
      if (/[\p{L}\p{N}]/u.test(trimmed)) return true;
      continue;
    }
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      fence = trimmed.slice(0, 3);
      continue;
    }
    if (isTableSeparator(trimmed) || isEmptyTableRow(trimmed)) continue;
    if (isListItemMarkerOnly(trimmed)) continue;
    if (isItalicPlaceholderLine(trimmed) || isFieldLabelOnly(trimmed)) continue;
    if (/[\p{L}\p{N}]/u.test(trimmed)) return true;
  }
  return false;
}

/** 占位符/空槽位原因；返回 null 表示该行不是占位符。 */
function placeholderReason(trimmed) {
  const italic = /(?<![A-Za-z0-9])_[^_\n]{2,}_(?![A-Za-z0-9])/.exec(trimmed);
  if (italic) return truncate(italic[0], 40);
  if (/\b(?:TBD|TODO|FIXME|TBC)\b/i.test(trimmed)) return truncate(trimmed, 60);
  const angle = /<[A-Z][A-Z0-9_-]*>/.exec(trimmed);
  if (angle) return truncate(angle[0], 40);
  if (/待定|待补充|待确认|待填写|待决策|未定/.test(trimmed)) return truncate(trimmed, 60);
  if (/^[-*+]\s*$/.test(trimmed)) return '空列表项';
  if (/^\d+[.)]\s*$/.test(trimmed)) return '空编号项';
  if (isEmptyTableRow(trimmed)) return '空表格行';
  if (/^[-*]\s*[^:：\n]{1,40}[:：]\s*$/.test(trimmed)) return truncate(trimmed, 60);
  return null;
}

function isPlaceholderText(text) {
  return placeholderReason(text) !== null;
}

/** 提取列表/表格/段落条目，用于判断“至少一条可判定验收”。 */
function listItems(section) {
  const items = [];
  if (!section) return items;
  let fence = null;
  for (const item of section.lines) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    if (fence) {
      if (trimmed === fence) fence = null;
      continue;
    }
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      fence = trimmed.slice(0, 3);
      continue;
    }
    if (isTableSeparator(trimmed) || isEmptyTableRow(trimmed) || isListItemMarkerOnly(trimmed)) continue;
    const bullet = /^(?:[-*+]|\d+[.)])\s+(.+)$/.exec(trimmed);
    if (bullet) {
      const body = bullet[1].trim();
      if (body && !isPlaceholderText(body)) items.push({ text: body, line: item.line });
      continue;
    }
    if (trimmed.startsWith('|')) {
      const cells = trimmed
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
        .filter(Boolean);
      if (cells.length) {
        const body = cells.join(' ');
        if (body && !isPlaceholderText(body)) items.push({ text: body, line: item.line });
      }
      continue;
    }
    if (!isPlaceholderText(trimmed) && !isFieldLabelOnly(trimmed)) {
      items.push({ text: trimmed, line: item.line });
    }
  }
  return items;
}

/** 验证段/证据里是否出现可执行命令或可指认证据指针。 */
function hasCommandOrEvidenceMarker(text) {
  const markers = [
    /`[^`\n]+`/,
    /(?:\b(?:npm|pnpm|yarn|npx|node|go|bash|sh|zsh|make|pytest|curl|wget|git|docker|psql|mysql|redis-cli|python3?|cargo|mvn|gradle)\b)/i,
    /(?:^|\n)\s*\$\s+\S/,
    /(?:命令|Command)\s*[:：]/,
    /(?:exit\s*code|退出码|返回码)\s*[:：=]?\s*\d/i,
    /https?:\/\/\S+/i,
    /(?:测试\s*ID|oracle|证据指针|artifact)\s*[:：]/i,
    /TST-[A-Z0-9-]+/,
  ];
  return markers.some((marker) => marker.test(text));
}

// ============================================================================
// 契约校验（S1 / S2 / 领域 SPEC）
// ============================================================================

function kindOf(basename) {
  const contract = CONTRACT_FILE_RE.exec(basename);
  // stem 为文件名主干（含层前缀），与规范身份段的 ID 约定一致：S1-<slug> / S2-<slug>。
  if (contract) return { kind: contract[1], slug: contract[2], stem: `${contract[1]}-${contract[2]}` };
  if (SPEC_FILE_RE.test(basename)) return { kind: 'SPEC', slug: 'spec', stem: 'spec' };
  return null;
}

/** 若文件位于 <...>/slices/<S1-id>/ 下，返回切片目录名；否则返回 null。 */
function sliceIdForPath(file) {
  const abs = path.resolve(file);
  const sliceDir = path.dirname(abs);
  if (path.basename(path.dirname(sliceDir)) !== 'slices') return null;
  const sliceId = path.basename(sliceDir);
  return /^S[12]-/.test(sliceId) ? sliceId : null;
}

/**
 * 按路径推断规范类型（R7）：切片目录下 spec.md 的 ID 必须等于目录名，
 * 因此 kindInfo.stem 用 `<S1-id>` 而不是 `spec`。
 */
function kindInfoForFile(file) {
  const abs = path.resolve(file);
  const basename = path.basename(abs);
  const sliceId = sliceIdForPath(abs);
  if (basename === 'spec.md' && sliceId) {
    const tier = /^S2-/.test(sliceId) ? 'S2' : 'S1';
    return { kind: tier, slug: sliceId.replace(/^S[12]-/, ''), stem: sliceId, sliceId };
  }
  return kindOf(basename);
}

function requiredSectionDefs(kind) {
  return kind === 'S2' ? BASE_SECTIONS.concat(S2_EXTRA_SECTIONS) : BASE_SECTIONS;
}

function defByKey(key) {
  return BASE_SECTIONS.concat(S2_EXTRA_SECTIONS).find((def) => def.key === key);
}

function parseStatus(raw) {
  const cleaned = cleanValue(raw).replace(/[*`]/g, '').trim();
  if (!cleaned) return { error: '状态为空' };
  const head = cleaned.split(/[（(]/)[0].trim();
  const tokens = head
    .split('|')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 1 && STATUSES.includes(tokens[0])) return { status: tokens[0] };
  // 模板保留的枚举菜单（未填单一状态）按 draft 处理。
  if (tokens.length > 1 && tokens.every((token) => STATUSES.includes(token))) {
    return { status: 'draft', templateMenu: true };
  }
  const fallback = new RegExp(`\\b(${STATUSES.join('|')})\\b`, 'i').exec(cleaned);
  if (fallback) return { status: fallback[1].toLowerCase() };
  return { error: `状态非法：${cleaned}（允许 ${STATUSES.join('|')}）` };
}

function parseIntervention(raw) {
  const cleaned = cleanValue(raw).trim();
  if (!cleaned) {
    return { error: '干预字段为空（需结构化 JSON，如 {"type":"none","status":"not-needed"}）' };
  }
  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch (error) {
    return { error: `干预不是合法 JSON：${error.message}` };
  }
  if (!isPlainObject(parsed) || typeof parsed.type !== 'string' || !parsed.type.trim()) {
    return { error: '干预必须是含 type 字段的 JSON 对象，如 {"type":"none","status":"not-needed"}' };
  }
  if (!INTERVENTION_TYPES.includes(parsed.type)) {
    return { error: `干预 type 非法：${parsed.type}（允许 ${INTERVENTION_TYPES.join('|')}）` };
  }
  return { value: parsed };
}

function parseContract(text, file, kindInfo) {
  const sections = parseSections(text);
  const identitySection = findSection(sections, BASE_SECTIONS[0]);
  const identity = { section: identitySection, fields: {} };
  if (identitySection) {
    identity.fields = {
      id: fieldLine(identitySection, ID_RE),
      tier: fieldLine(identitySection, TIER_RE),
      status: fieldLine(identitySection, STATUS_RE),
      owner: fieldLine(identitySection, OWNER_RE),
      intervention: fieldLine(identitySection, INTERVENTION_RE),
    };
  }
  return {
    file,
    kindInfo,
    kind: kindInfo.kind,
    stem: kindInfo.stem,
    sliceId: kindInfo.sliceId || null,
    sections,
    identity,
    allLines: parseAllLines(text),
    supersedeRefs: collectSupersedeRefs(text),
    id: null,
    status: null,
    tier: null,
    owner: null,
  };
}

function validateIdentity(contract, errors) {
  const { section, fields } = contract.identity;
  if (!section) return; // 缺章节已由章节检查报出

  // ID
  if (!fields.id) {
    pushError(errors, contract.file, '身份段缺少 ID 字段', section.line);
  } else {
    const id = cleanId(fields.id.value);
    if (!id) {
      pushError(errors, contract.file, '身份段 ID 为空', fields.id.line);
    } else {
      contract.id = id;
      if (contract.kind !== 'SPEC' && id !== contract.stem) {
        if (contract.sliceId) {
          pushError(
            errors,
            contract.file,
            `切片目录规范 ID 必须与目录名一致：目录名为 ${contract.sliceId}，身份段为 ${id}`,
            fields.id.line,
          );
        } else {
          pushError(
            errors,
            contract.file,
            `ID 与文件名不一致：文件名为 ${contract.stem}，身份段为 ${id}`,
            fields.id.line,
          );
        }
      }
    }
  }

  // 层级
  if (!fields.tier) {
    pushError(errors, contract.file, '身份段缺少层级字段（Tier）', section.line);
  } else {
    const tier = cleanValue(fields.tier.value);
    if (!tier) {
      pushError(errors, contract.file, '身份段层级为空', fields.tier.line);
    } else {
      contract.tier = tier;
      if (contract.kind !== 'SPEC') {
        const matched = /\bS([12])\b/i.exec(tier);
        if (!matched || `S${matched[1]}` !== contract.kind) {
          pushError(
            errors,
            contract.file,
            `层级应为 ${contract.kind}，实际为 ${tier}`,
            fields.tier.line,
          );
        }
      }
    }
  }

  // 状态
  if (!fields.status) {
    pushError(errors, contract.file, '身份段缺少状态字段（Status）', section.line);
  } else {
    const parsed = parseStatus(fields.status.value);
    if (parsed.error) {
      pushError(errors, contract.file, parsed.error, fields.status.line);
    } else {
      contract.status = parsed.status;
    }
  }

  // Owner
  if (!fields.owner) {
    pushError(errors, contract.file, '身份段缺少 Owner 字段', section.line);
  } else {
    const owner = cleanValue(fields.owner.value);
    if (!owner) {
      pushError(errors, contract.file, '身份段 Owner 为空', fields.owner.line);
    } else {
      contract.owner = owner;
    }
  }

  // 干预
  if (!fields.intervention) {
    pushError(errors, contract.file, '身份段缺少干预字段（Intervention）', section.line);
  } else {
    const parsed = parseIntervention(fields.intervention.value);
    if (parsed.error) {
      pushError(errors, contract.file, parsed.error, fields.intervention.line);
    }
  }
}

function validateRequiredSections(contract, errors) {
  for (const def of requiredSectionDefs(contract.kind)) {
    if (!findSection(contract.sections, def)) {
      pushError(errors, contract.file, `缺少必备章节「${def.label}」`, 1);
    }
  }
}

function validateContentPresence(contract, errors) {
  const rules = findSection(contract.sections, defByKey('rules'));
  if (rules && !hasMeaningfulContent(rules)) {
    pushError(errors, contract.file, '业务规则段为空，至少需要一条业务规则', rules.line);
  }

  const acceptance = findSection(contract.sections, defByKey('acceptance'));
  if (acceptance) {
    const items = listItems(acceptance);
    if (!items.length) {
      pushError(errors, contract.file, '验收段为空，至少需要一条可判定通过/失败的条目', acceptance.line);
    } else if (!items.some((item) => item.text.replace(/\s/g, '').length >= 5)) {
      pushError(errors, contract.file, '验收条目过短：需要写明可观察的通过/失败结果', items[0].line);
    }
  }

  const verification = findSection(contract.sections, defByKey('verification'));
  if (verification && !hasMeaningfulContent(verification)) {
    pushError(errors, contract.file, '验证段为空：需要命令、退出码或可指认证据', verification.line);
  }
}

function scanPlaceholders(contract, errors) {
  let fence = null;
  for (const item of contract.allLines) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    if (!fence) {
      if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
        fence = trimmed.slice(0, 3);
        continue;
      }
    } else {
      if (trimmed === fence) fence = null;
      continue;
    }
    const reason = placeholderReason(trimmed);
    if (reason) {
      pushError(errors, contract.file, `accepted 规范不得包含占位符：${reason}`, item.line);
    }
  }
}


/** SDD 只记录当前事实：规范不得包含变更/修订/迁移历史叙述。 */
function scanChangeLog(contract, errors) {
  const markers = ['变更记录', '修订记录', '修订历史', '迁移自', '历史来源', '本次修订', '已修订'];
  for (const item of contract.allLines) {
    const text = item.text;
    for (const marker of markers) {
      if (text.includes(marker)) {
        pushError(errors, contract.file, `SDD 只记录当前事实，不得包含变更/历史叙述：${marker}`, item.line);
        break;
      }
    }
  }
}

function validateAccepted(contract, errors) {
  scanPlaceholders(contract, errors);

  for (const def of requiredSectionDefs(contract.kind)) {
    const section = findSection(contract.sections, def);
    if (section && !hasMeaningfulContent(section)) {
      pushError(errors, contract.file, `accepted 规范的「${def.label}」为空`, section.line);
    }
  }

  const verification = findSection(contract.sections, defByKey('verification'));
  if (verification && !hasCommandOrEvidenceMarker(sectionText(verification))) {
    pushError(
      errors,
      contract.file,
      'accepted 规范的验证段缺少可执行命令或可指认证据（只有散文不算验证）',
      verification.line,
    );
  }
}

function validateVerificationProse(contract, errors) {
  const verification = findSection(contract.sections, defByKey('verification'));
  if (!verification) return;
  const text = sectionText(verification);
  const banned = /(已验证|手工跑过|手工验证|测过了|口头确认)/;
  if (banned.test(text) && !hasCommandOrEvidenceMarker(text)) {
    pushError(
      errors,
      contract.file,
      '验证段不得只写“已验证/手工跑过”，需给出命令、退出码或证据指针',
      verification.line,
    );
  }
}

function validateContractFile(file, opts = {}) {
  const errors = [];
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) {
    pushError(errors, abs, '文件不存在');
    return { errors, contract: null };
  }
  if (!fs.statSync(abs).isFile()) {
    pushError(errors, abs, '不是普通文件（--contract 只接受规范文件）');
    return { errors, contract: null };
  }
  const basename = path.basename(abs);
  if (basename === 'oracle.md' || basename === 'test.md') {
    pushError(
      errors,
      abs,
      `${basename} 是切片 L3 文件，不是契约（不套 10 章节规则）；请用 --all 校验切片目录结构`,
    );
    return { errors, contract: null };
  }
  const kindInfo = opts.kindInfo || kindInfoForFile(abs);
  if (!kindInfo) {
    pushError(
      errors,
      abs,
      `文件名必须为 S1-<slug>.md、S2-<slug>.md 或 spec.md，实际为 ${basename}`,
    );
    return { errors, contract: null };
  }
  const text = readTextFile(abs);
  if (text.error) {
    pushError(errors, abs, `无法读取文件：${text.error.message}`);
    return { errors, contract: null };
  }
  if (kindInfo.sliceId) validateSliceIdNumbering(abs, text, errors);
  const contract = parseContract(text, abs, kindInfo);
  validateIdentity(contract, errors);
  validateRequiredSections(contract, errors);
  validateContentPresence(contract, errors);
  validateDomainRuleAccConsistency(contract, errors);
  scanChangeLog(contract, errors);
  if (contract.status === 'accepted') validateAccepted(contract, errors);
  if (contract.sliceId && contract.status === 'done') {
    pushError(
      errors,
      contract.file,
      `切片 ${contract.sliceId} 状态为 done 却仍滞留在 sdd/slices/：按 G7 收口规则必须将稳定行为/ACC/TST/DATA/FLOW 合并回域级 current 并删除该切片目录（历史留 Git）`,
      contract.identity.fields.status ? contract.identity.fields.status.line : 1,
    );
  }
  validateVerificationProse(contract, errors);
  return { errors, contract };
}

// ============================================================================
// supersede 关系校验（同一目录内唯一，旧规范不得仍为 accepted）
// ============================================================================

/** 在围栏代码块之外扫描「替代 / 被替代」声明。 */
function collectSupersedeRefs(text) {
  const refs = [];
  let fence = null;
  for (const item of parseAllLines(text)) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    if (!fence) {
      if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
        fence = trimmed.slice(0, 3);
        continue;
      }
    } else {
      if (trimmed === fence) fence = null;
      continue;
    }
    const replaced = /(?:^|[\s|;-])(?:替代|supersedes?|replaces?)\s*[:：]\s*([A-Za-z0-9_.:-]+)/i.exec(
      item.text,
    );
    if (replaced) {
      if (!/^none$/i.test(replaced[1])) {
        refs.push({ direction: 'replaces', target: replaced[1], line: item.line });
      }
      continue;
    }
    const supersededBy =
      /(?:^|[\s|;-])(?:被替代|superseded\s+by|replaced\s+by)\s*[:：]\s*([A-Za-z0-9_.:-]+)/i.exec(
        item.text,
      );
    if (supersededBy && !/^none$/i.test(supersededBy[1])) {
      refs.push({ direction: 'supersededBy', target: supersededBy[1], line: item.line });
    }
  }
  return refs;
}

function resolveSupersedeEdges(contract) {
  const edges = [];
  for (const ref of contract.supersedeRefs || []) {
    if (ref.direction === 'replaces') {
      edges.push({ newId: contract.id, oldId: ref.target, line: ref.line });
    } else {
      edges.push({ newId: ref.target, oldId: contract.id, line: ref.line });
    }
  }
  return edges;
}

function contractIndexForDir(dir, cache) {
  if (cache.has(dir)) return cache.get(dir);
  const byId = new Map();
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    entries = [];
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isFile()) continue;
    const kindInfo = kindOf(entry.name);
    if (!kindInfo) continue;
    const full = path.join(dir, entry.name);
    const text = readTextFile(full);
    if (text.error) continue;
    const parsed = parseContract(text, full, kindInfo);
    const section = parsed.identity.section;
    if (!section) continue;
    const idField = parsed.identity.fields.id ? cleanId(parsed.identity.fields.id.value) : '';
    if (!idField) continue;
    const statusField = parsed.identity.fields.status;
    const parsedStatus = statusField ? parseStatus(statusField.value) : {};
    byId.set(idField, { id: idField, status: parsedStatus.status || null, file: full });
  }
  cache.set(dir, byId);
  return byId;
}

function validateSupersedeGroup(dir, group, opts) {
  const errors = [];
  const byId = new Map();
  for (const contract of group) {
    if (!contract.id) continue;
    if (byId.has(contract.id)) {
      pushError(errors, contract.file, `同一目录内规范 ID 重复：${contract.id}`);
    } else {
      byId.set(contract.id, contract);
    }
  }

  const claimers = new Map(); // oldId -> Map(newId -> contract)
  const edgePairs = [];

  for (const contract of group) {
    for (const edge of resolveSupersedeEdges(contract)) {
      if (!edge.newId || !edge.oldId) continue;
      edgePairs.push(edge);
      if (edge.newId === edge.oldId) {
        pushError(errors, contract.file, `supersede 关系不能指向自身：${edge.newId}`, edge.line);
        continue;
      }
      if (edge.newId === contract.id) {
        if (!claimers.has(edge.oldId)) claimers.set(edge.oldId, new Map());
        claimers.get(edge.oldId).set(edge.newId, contract);
      }
      let oldContract = byId.get(edge.oldId);
      if (!oldContract) oldContract = contractIndexForDir(dir, opts.cache).get(edge.oldId) || null;
      if (!oldContract) {
        pushError(
          errors,
          contract.file,
          `supersede 目标 ${edge.oldId} 不存在于同一目录`,
          edge.line,
        );
        continue;
      }
      if (!oldContract.status) {
        pushError(
          errors,
          contract.file,
          `supersede 目标 ${edge.oldId} 的状态无法读取（需为 superseded）`,
          edge.line,
        );
        continue;
      }
      if (oldContract.status !== 'superseded') {
        pushError(
          errors,
          contract.file,
          `被替代的旧规范 ${edge.oldId} 状态应为 superseded，实际为 ${oldContract.status}`,
          edge.line,
        );
      }
    }
  }

  for (const [oldId, newIds] of claimers) {
    if (newIds.size > 1) {
      const firstContract = newIds.values().next().value;
      pushError(
        errors,
        firstContract.file,
        `同一旧规范 ${oldId} 被多份规范声明替代（supersede 关系必须唯一：${[...newIds.keys()].join(', ')}）`,
      );
    }
  }
  if (opts.fullScan) {
    for (const contract of group) {
      if (contract.status !== 'superseded') continue;
      const supersededByAny = edgePairs.some(
        (edge) => edge.oldId === contract.id && edge.newId !== contract.id,
      );
      if (!supersededByAny) {
        pushError(
          errors,
          contract.file,
          `状态为 superseded 但没有规范声明替代它（缺少「替代 / Supersedes」）`,
        );
      }
    }
  }

  return errors;
}

function validateSupersedeGroups(contracts, opts) {
  const errors = [];
  const cache = new Map();
  const groups = new Map();
  for (const contract of contracts) {
    const dir = path.dirname(contract.file);
    if (!groups.has(dir)) groups.set(dir, []);
    groups.get(dir).push(contract);
  }
  for (const [dir, group] of groups) {
    errors.push(...validateSupersedeGroup(dir, group, { ...opts, cache }));
  }
  return errors;
}

// ============================================================================
// 索引校验（domains.json / modules.json）
// ============================================================================

function rootBases(root) {
  const abs = path.resolve(root);
  const bases = [abs];
  if (path.basename(abs) === 'sdd') bases.push(path.dirname(abs));
  return bases;
}

function resolveExistingPath(candidate, bases) {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;
  const value = candidate.trim();
  if (path.isAbsolute(value)) return fs.existsSync(value) ? value : null;
  for (const base of bases) {
    const full = path.resolve(base, value);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function loadJsonFile(file, errors) {
  const text = readTextFile(file);
  if (text.error) {
    pushError(errors, file, `无法读取 JSON：${text.error.message}`);
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    pushError(errors, file, `JSON 解析失败：${error.message}`);
    return undefined;
  }
}

function loadIndexList(file, key, errors) {
  if (!fs.existsSync(file)) {
    pushError(errors, file, `缺少索引文件（--all 要求 ${key === 'domains' ? 'sdd/index/domains.json' : 'sdd/index/modules.json'}）`);
    return null;
  }
  const data = loadJsonFile(file, errors);
  if (data === undefined) return null;
  if (Array.isArray(data)) return data;
  if (isPlainObject(data) && Array.isArray(data[key])) return data[key];
  pushError(errors, file, `根节点必须是数组或含 "${key}" 数组的对象`);
  return null;
}

function entryId(entry, fallback) {
  return entry && typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : fallback;
}

function validateIndexEntryCommon(entry, where, file, errors, { roleEnum, statusEnum }) {
  if (!isPlainObject(entry)) {
    pushError(errors, file, `${where} 必须是对象`);
    return;
  }
  for (const field of ['id', 'label', 'owner', 'purpose']) {
    if (typeof entry[field] !== 'string' || !entry[field].trim()) {
      pushError(errors, file, `${where} 缺少字段或字段为空：${field}`);
    }
  }
  if (!roleEnum.includes(entry.role)) {
    pushError(
      errors,
      file,
      `${where} role 非法：${JSON.stringify(entry.role)}（允许 ${roleEnum.join('|')}）`,
    );
  }
  if (!statusEnum.includes(entry.status)) {
    pushError(
      errors,
      file,
      `${where} status 非法：${JSON.stringify(entry.status)}（允许 ${statusEnum.join('|')}）`,
    );
  }
}

function validateDomainEntries(list, file, errors) {
  const ids = new Set();
  if (!list) return ids;
  list.forEach((entry, index) => {
    const where = `[domains[${index}]${isPlainObject(entry) && entry.id ? ` id=${entry.id}` : ''}]`;
    validateIndexEntryCommon(entry, where, file, errors, {
      roleEnum: DOMAIN_ROLES,
      statusEnum: INDEX_STATUSES,
    });
    if (!isPlainObject(entry)) return;
    const id = entryId(entry, null);
    if (!id) return;
    if (ids.has(id)) pushError(errors, file, `${where} id 重复：${id}`);
    else ids.add(id);
  });
  return ids;
}

function findDependencyCycles(dependencies) {
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const state = new Map();
  const stack = [];
  const cycles = [];
  const seenCycleKeys = new Set();

  const visit = (id) => {
    state.set(id, GRAY);
    stack.push(id);
    for (const dep of dependencies.get(id) || []) {
      const depState = state.has(dep) ? state.get(dep) : WHITE;
      if (depState === WHITE) {
        visit(dep);
      } else if (depState === GRAY) {
        const start = stack.indexOf(dep);
        const cycle = stack.slice(start).concat(dep);
        const key = cycle.slice(0, -1).slice().sort().join('|');
        if (!seenCycleKeys.has(key)) {
          seenCycleKeys.add(key);
          cycles.push(cycle);
        }
      }
    }
    stack.pop();
    state.set(id, BLACK);
  };

  for (const id of dependencies.keys()) {
    if (!state.has(id) || state.get(id) === WHITE) visit(id);
  }
  return cycles;
}

function validateModuleEntries(list, file, errors, context) {
  const result = { ids: new Set(), count: 0 };
  if (!list) return result;
  result.count = list.length;
  const pathOwners = new Map();
  const dependencies = new Map();

  list.forEach((entry, index) => {
    const where = `[modules[${index}]${isPlainObject(entry) && entry.id ? ` id=${entry.id}` : ''}]`;
    validateIndexEntryCommon(entry, where, file, errors, {
      roleEnum: DOMAIN_ROLES,
      statusEnum: INDEX_STATUSES,
    });
    if (!isPlainObject(entry)) return;

    const id = entryId(entry, null);
    if (!id) return;
    if (result.ids.has(id)) pushError(errors, file, `${where} id 重复：${id}`);
    else result.ids.add(id);

    if (entry.domain !== undefined) {
      if (typeof entry.domain !== 'string' || !entry.domain.trim()) {
        pushError(errors, file, `${where} domain 必须是非空字符串（领域 id）`);
      } else if (context.domainIds && context.domainIds.size && !context.domainIds.has(entry.domain)) {
        pushError(errors, file, `${where} domain 不可解析：${entry.domain} 不在 domains[].id 中`);
      }
    }

    // paths
    if (!Array.isArray(entry.paths) || entry.paths.length === 0) {
      pushError(errors, file, `${where} paths 必须是非空数组（模块路径）`);
    } else {
      const seen = new Set();
      for (const p of entry.paths) {
        if (typeof p !== 'string' || !p.trim()) {
          pushError(errors, file, `${where} paths 含空路径`);
          continue;
        }
        const value = p.trim();
        if (seen.has(value)) {
          pushError(errors, file, `${where} paths 重复：${value}`);
          continue;
        }
        seen.add(value);
        if (value.split(/[\\/]/).includes('..')) {
          pushError(errors, file, `${where} 路径不得包含 ..：${value}`);
          continue;
        }
        // retired 模块的代码可能已被删除；仍保留登记用于追溯，不要求路径存在，也不参与路径归属。
        if (entry.status === 'retired') continue;
        if (!resolveExistingPath(value, context.pathBases)) {
          pushError(errors, file, `${where} 路径不存在：${value}`);
        }
        if (pathOwners.has(value) && pathOwners.get(value) !== id) {
          pushError(
            errors,
            file,
            `路径 ${value} 同时属于模块 ${pathOwners.get(value)} 与 ${id}（一个路径只能属于一个模块）`,
          );
        } else {
          pathOwners.set(value, id);
        }
      }
    }

    // 源契约 / 投影契约分离
    const contractFields = ['source_contracts', 'projection_contracts'];
    for (const field of contractFields) {
      if (!Array.isArray(entry[field])) {
        pushError(errors, file, `${where} 缺少数组字段 ${field}`);
        continue;
      }
      for (const item of entry[field]) {
        if (typeof item !== 'string' || !item.trim()) {
          pushError(errors, file, `${where} ${field} 含空条目`);
        }
      }
    }
    if (Array.isArray(entry.source_contracts) && Array.isArray(entry.projection_contracts)) {
      const sources = new Set(entry.source_contracts.filter((item) => typeof item === 'string').map((item) => item.trim()));
      for (const projection of entry.projection_contracts) {
        if (typeof projection === 'string' && sources.has(projection.trim())) {
          pushError(
            errors,
            file,
            `${where} ${projection.trim()} 同时出现在 source_contracts 与 projection_contracts（源/投影契约必须分离）`,
          );
        }
      }
    }

    // 依赖声明
    const deps = [];
    if (entry.depends_on !== undefined) {
      if (!Array.isArray(entry.depends_on)) {
        pushError(errors, file, `${where} depends_on 必须是模块 id 数组`);
      } else {
        for (const dep of entry.depends_on) {
          if (typeof dep !== 'string' || !dep.trim()) {
            pushError(errors, file, `${where} depends_on 含空条目`);
            continue;
          }
          deps.push(dep.trim());
        }
      }
    }
    dependencies.set(id, deps);
  });

  // depends_on 可解析 + 自依赖 + 环
  for (const [id, deps] of dependencies) {
    for (const dep of deps) {
      if (dep === id) {
        pushError(errors, file, `模块 ${id} 依赖自身`);
        continue;
      }
      if (!result.ids.has(dep)) {
        pushError(errors, file, `依赖不可解析：${id} depends_on ${dep} 不在 modules[].id 中`);
      }
    }
  }
  const resolvable = new Map();
  for (const [id, deps] of dependencies) {
    resolvable.set(id, deps.filter((dep) => result.ids.has(dep)));
  }
  for (const cycle of findDependencyCycles(resolvable)) {
    pushError(errors, file, `模块依赖存在循环：${cycle.join(' -> ')}`);
  }

  return result;
}

function validateIndex(root) {
  const errors = [];
  const indexDir = path.join(path.resolve(root), 'index');
  const domainsFile = path.join(indexDir, 'domains.json');
  const modulesFile = path.join(indexDir, 'modules.json');
  const stats = { domains: 0, modules: 0 };
  const pathBases = rootBases(root);

  const domains = loadIndexList(domainsFile, 'domains', errors);
  const domainIds = validateDomainEntries(domains, domainsFile, errors);
  if (domains) stats.domains = domains.length;

  const modules = loadIndexList(modulesFile, 'modules', errors);
  const moduleResult = validateModuleEntries(modules, modulesFile, errors, {
    domainIds,
    pathBases,
  });
  stats.modules = moduleResult.count;

  return { errors, stats };
}

// ============================================================================
// 追溯校验（traceability.json）与证据校验
// ============================================================================

function isGitWorkTree(dir, cache) {
  if (!dir) return false;
  if (cache.has(dir)) return cache.get(dir);
  let ok = false;
  try {
    const result = spawnSync('git', ['-C', dir, 'rev-parse', '--is-inside-work-tree'], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    ok = result.status === 0 && String(result.stdout || '').trim() === 'true';
  } catch {
    ok = false;
  }
  cache.set(dir, ok);
  return ok;
}

function makeCommitResolver(opts) {
  const cache = new Map();
  return (commit) => {
    if (!opts.checkCommits) return null;
    const base = opts.commitBase || opts.root || process.cwd();
    if (!isGitWorkTree(base, cache)) return null; // 非 git 目录无法解析，只校验格式
    try {
      const result = spawnSync('git', ['-C', base, 'rev-parse', '--verify', `${commit}^{commit}`], {
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      if (result.error) return null;
      return result.status === 0;
    } catch {
      return null;
    }
  };
}

function commitProblems(commit, opts) {
  if (typeof commit !== 'string' || !commit.trim()) return ['commit 为空'];
  const value = commit.trim();
  if (!/^[0-9a-f]{7,40}$/i.test(value)) return [`commit 格式非法：${value}（需 7-40 位十六进制 sha）`];
  const resolvable = opts.resolveCommit ? opts.resolveCommit(value) : null;
  if (resolvable === false) return [`commit ${value} 无法在版本库中解析`];
  return [];
}

function stringEvidenceProblems(evidence, opts) {
  const text = evidence.trim();
  if (!text) return ['证据为空'];
  if (/(已验证|手工跑过|手工验证|测过了|口头确认)/.test(text) && !hasCommandOrEvidenceMarker(text)) {
    return ['证据只有“已验证/手工跑过”这类散文，缺少 command/result'];
  }
  const commitMatch = /commit\s*[:：]\s*([0-9a-f]{7,40})/i.exec(text);
  if (commitMatch) {
    const rest = text.replace(commitMatch[0], '');
    if (!/(channel|命令|result|结果|exit)/i.test(rest)) {
      return commitProblems(commitMatch[1], opts);
    }
  }
  const hasCommand = /(?:command\s*[:：]|命令\s*[:：]|(?:^|\n)\s*\$\s+\S|\b(?:npm|pnpm|yarn|npx|node|go|bash|sh|make|pytest|curl|git|docker)\b)/i.test(text);
  const hasResult = /(?:result\s*[:：]|结果\s*[:：]|exit(?:\s*code)?\s*[:：=]?\s*\d+|退出码\s*[:：]?\s*\d+|\bPASS\b|\bOK\b|通过\s*\d|✓|✔)/i.test(text);
  if (!hasCommand && !hasResult) return ['证据只有散文，缺少 command 与 result'];
  if (!hasCommand) return ['证据缺少 command（可复制命令）'];
  if (!hasResult) return ['证据缺少 result 或退出码'];
  return [];
}

function evidenceProblems(evidence, opts) {
  if (evidence === null || evidence === undefined) return ['证据为空'];
  if (Array.isArray(evidence)) {
    if (!evidence.length) return ['证据为空'];
    const problems = [];
    evidence.forEach((item, index) => {
      for (const problem of evidenceProblems(item, opts)) problems.push(`evidence[${index}]: ${problem}`);
    });
    return problems;
  }
  if (typeof evidence === 'string') return stringEvidenceProblems(evidence, opts);
  if (!isPlainObject(evidence)) return ['证据类型非法（应为字符串、对象或数组）'];

  // R11：实现前的设计阶段允许可指认的“计划证据”（level=unverified/planned），
  // 但必须写清预期命令/证据与原因/责任人；不得冒充 automated/manual 证据。
  const evidenceLevel = typeof evidence.level === 'string' ? evidence.level.trim().toLowerCase() : '';
  if (evidenceLevel === 'unverified' || evidenceLevel === 'planned' || evidence.planned === true) {
    const expected = typeof evidence.expected === 'string' ? evidence.expected.trim() : '';
    const reason = typeof evidence.reason === 'string' ? evidence.reason.trim() : '';
    const owner = typeof evidence.owner === 'string' ? evidence.owner.trim() : '';
    const problems = [];
    if (!expected) problems.push('unverified/planned 证据缺少 expected（预期命令或证据）');
    if (!reason) problems.push('unverified/planned 证据缺少 reason（为什么尚无证据）');
    if (!owner) problems.push('unverified/planned 证据缺少 owner（谁负责补证据）');
    return problems;
  }

  const problems = [];
  const hasCommit = typeof evidence.commit === 'string' && evidence.commit.trim();
  if (hasCommit) {
    problems.push(...commitProblems(evidence.commit, opts));
  }
  if (evidence.command !== null && evidence.command !== undefined) {
    if (typeof evidence.command !== 'string' || !evidence.command.trim()) {
      problems.push('command 为空（需要可复制命令）');
    }
    const exitCode = evidence.exit_code !== undefined ? evidence.exit_code : evidence.exitCode;
    const hasResult =
      typeof evidence.result === 'string'
        ? Boolean(evidence.result.trim())
        : Number.isInteger(evidence.result) || Number.isInteger(exitCode);
    if (!hasResult) problems.push('证据缺少 result/exit_code（只写 command 不足以证明结果）');
  } else if (!hasCommit) {
    problems.push('证据缺少 command（或 commit）');
  }
  return problems;
}

function isPathLikeArtifact(value) {
  return /[\\/]/.test(value) || /\.(md|json|ya?ml|txt|sh|mjs|js|ts|go|py)$/i.test(value);
}

function validateTraceability(root, opts = {}) {
  const errors = [];
  const absRoot = path.resolve(root);
  const file = path.join(absRoot, 'traceability.json');
  if (!fs.existsSync(file)) return { errors, present: false };

  const data = loadJsonFile(file, errors);
  if (data === undefined) return { errors, present: true };
  if (!isPlainObject(data)) {
    pushError(errors, file, '根节点必须是 JSON 对象');
    return { errors, present: true };
  }

  const resolveCommit = makeCommitResolver({
    checkCommits: opts.checkCommits !== false,
    commitBase: rootBases(absRoot)[rootBases(absRoot).length - 1],
  });
  const evidenceOpts = { resolveCommit };

  const requirements = [];
  const oracles = [];
  const tests = [];

  const readArray = (value, key) => {
    if (!Array.isArray(value)) {
      pushError(errors, file, `字段 ${key} 必须是数组`);
      return null;
    }
    return value;
  };

  const requirementList = readArray(data.requirements, 'requirements');
  if (requirementList) {
    requirementList.forEach((entry, index) => {
      const where = `[requirements[${index}]${isPlainObject(entry) && entry.id ? ` ${entry.id}` : ''}]`;
      if (!isPlainObject(entry)) {
        pushError(errors, file, `${where} 必须是对象`);
        return;
      }
      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      if (!id) pushError(errors, file, `${where} 缺少 id`);
      else if (!/^REQ-[A-Za-z0-9-]+$/.test(id)) pushError(errors, file, `${where} id 格式非法：${id}（应为 REQ-<DOMAIN>-NNN）`);
      if (typeof entry.owner !== 'string' || !entry.owner.trim()) {
        pushError(errors, file, `${where} 缺少 owner`);
      }
      const oracleIds = readArray(entry.oracles, `${where}.oracles`) || [];
      const testIds = readArray(entry.tests, `${where}.tests`) || [];
      // R6：cap 可省略或写 none（无 PRD/能力拆分时追溯链降级为 REQ→ACC→TST）。
      // 支持 cap 为单值或数组（一个 REQ 覆盖多个能力时逐个登记）。
      const rawCaps =
        entry.cap === undefined || entry.cap === null
          ? []
          : Array.isArray(entry.cap)
            ? entry.cap
            : [entry.cap];
      const caps = [];
      for (const rawCap of rawCaps) {
        const capValue = typeof rawCap === 'string' ? rawCap.trim() : String(rawCap ?? '').trim();
        if (!capValue || /^none$/i.test(capValue)) continue;
        if (!CAP_ID_RE.test(capValue)) {
          pushError(
            errors,
            file,
            `${where} cap 格式非法：${capValue}（应为 CAP-<DOMAIN>-NNN，或没有 CAP 时写 cap: none / 省略）`,
          );
          continue;
        }
        caps.push(capValue);
      }
      requirements.push({ id, owner: entry.owner, oracleIds, testIds, caps });
    });
  }

  const oracleList = readArray(data.oracles, 'oracles');
  if (oracleList) {
    oracleList.forEach((entry, index) => {
      const where = `[oracles[${index}]${isPlainObject(entry) && entry.id ? ` ${entry.id}` : ''}]`;
      if (!isPlainObject(entry)) {
        pushError(errors, file, `${where} 必须是对象`);
        return;
      }
      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      if (!id) pushError(errors, file, `${where} 缺少 id`);
      else if (!/^ACC-[A-Za-z0-9-]+$/.test(id)) pushError(errors, file, `${where} id 格式非法：${id}（应为 ACC-<DOMAIN>-NNN）`);
      const artifact = typeof entry.artifact === 'string' ? entry.artifact.trim() : '';
      if (!artifact) {
        pushError(errors, file, `${where} 缺少 artifact（判据文件与锚点）`);
      } else if (isPathLikeArtifact(artifact)) {
        const filePart = artifact.split('#')[0].trim();
        if (filePart && !resolveExistingPath(filePart, rootBases(absRoot))) {
          pushError(errors, file, `${where} artifact 指向的文件不存在：${filePart}`);
        }
      }
      oracles.push({ id, artifact });
    });
  }

  const testList = readArray(data.tests, 'tests');
  if (testList) {
    testList.forEach((entry, index) => {
      const where = `[tests[${index}]${isPlainObject(entry) && entry.id ? ` ${entry.id}` : ''}]`;
      if (!isPlainObject(entry)) {
        pushError(errors, file, `${where} 必须是对象`);
        return;
      }
      const id = typeof entry.id === 'string' ? entry.id.trim() : '';
      if (!id) pushError(errors, file, `${where} 缺少 id`);
      else if (!/^TST-[A-Za-z0-9-]+$/.test(id)) pushError(errors, file, `${where} id 格式非法：${id}（应为 TST-<DOMAIN>-NNN）`);
      const acc = typeof entry.acc === 'string' ? entry.acc.trim() : '';
      if (!acc) pushError(errors, file, `${where} 缺少 acc（应指向 ACC-*）`);
      if (entry.evidence === undefined) {
        pushError(errors, file, `${where} 缺少 evidence（command/result 或 commit）`);
      } else {
        for (const problem of evidenceProblems(entry.evidence, evidenceOpts)) {
          pushError(errors, file, `${where} ${problem}`);
        }
      }
      const rawEvidence = entry.evidence;
      const unverified =
        (isPlainObject(rawEvidence) &&
          (String(rawEvidence.level || '').toLowerCase() === 'unverified' ||
            String(rawEvidence.level || '').toLowerCase() === 'planned' ||
            rawEvidence.planned === true)) ||
        (Array.isArray(rawEvidence) &&
          rawEvidence.length > 0 &&
          rawEvidence.every(
            (item) =>
              isPlainObject(item) &&
              (String(item.level || '').toLowerCase() === 'unverified' ||
                String(item.level || '').toLowerCase() === 'planned' ||
                item.planned === true),
          ));
      tests.push({ id, acc, unverified });
    });
  }

  const unverifiedCount = tests.reduce(
    (count, test) => count + (test.unverified ? 1 : 0),
    0,
  );
  if (unverifiedCount > 0) {
    console.warn(`[validate-sdd] traceability 有 ${unverifiedCount} 条 unverified/planned 证据：允许存在，但不得在 G6/交付时当作已验证`);
  }

  // 唯一性
  const uniqueById = (list, label) => {
    const seen = new Set();
    const result = new Set();
    for (const item of list) {
      if (!item.id) continue;
      if (seen.has(item.id)) {
        pushError(errors, file, `${label} id 重复：${item.id}`);
        continue;
      }
      seen.add(item.id);
      result.add(item.id);
    }
    return result;
  };
  uniqueById(requirements, 'requirements');
  const oracleIds = uniqueById(oracles, 'oracles');
  const testIds = uniqueById(tests, 'tests');

  if (!requirements.length && !oracles.length && !tests.length) {
    pushError(errors, file, 'traceability.json 为空：至少需要一条 requirements[] / oracles[] / tests[] 记录');
  }

  // CAP 可解析性（R6）：只有显式写了 CAP-* 时才解析；none/省略不做 CAP 链检查
  for (const requirement of requirements) {
    for (const cap of requirement.caps ?? []) {
      if (opts.capRegistry && !opts.capRegistry.has(cap)) {
        pushError(
          errors,
          file,
          `断链：${requirement.id} 的 cap ${cap} 未在 sdd 内任何规范/能力清单中登记（无 CAP 时请写 cap: none 或省略 cap）`,
        );
      }
    }
  }

  // REQ → ACC / TST 引用解析
  for (const requirement of requirements) {
    if (!requirement.id) continue;
    if (!requirement.oracleIds.length) {
      pushError(errors, file, `覆盖缺失：${requirement.id} 没有任何 ACC（每个 REQ 至少一个 ACC）`);
    }
    for (const oracleId of requirement.oracleIds) {
      if (!oracleIds.has(oracleId)) {
        pushError(errors, file, `断链：${requirement.id} 引用的 oracle ${oracleId} 未在 oracles[] 定义`);
      }
    }
    for (const testId of requirement.testIds) {
      if (!testIds.has(testId)) {
        pushError(errors, file, `断链：${requirement.id} 引用的 test ${testId} 未在 tests[] 定义`);
      }
    }
  }

  // TST → ACC 引用解析
  for (const test of tests) {
    if (!test.id || !test.acc) continue;
    if (!oracleIds.has(test.acc)) {
      pushError(errors, file, `断链：${test.id} 指向的 oracle ${test.acc} 不存在`);
    }
  }

  // ACC → TST 覆盖 + 孤儿检测
  for (const oracle of oracles) {
    if (!oracle.id) continue;
    const boundByRequirements = requirements.filter((req) => req.oracleIds.includes(oracle.id));
    if (!boundByRequirements.length) {
      pushError(errors, file, `孤儿 oracle：${oracle.id} 没有被任何 REQ 引用`);
    }
    const coveredByTests = tests.filter((test) => test.acc === oracle.id);
    if (!coveredByTests.length) {
      pushError(errors, file, `覆盖缺失：${oracle.id} 没有任何 TST（每个 ACC 至少一个 TST）`);
    }
  }
  for (const test of tests) {
    if (!test.id) continue;
    const bound = requirements.some((req) => req.testIds.includes(test.id));
    if (!bound) pushError(errors, file, `孤儿 test：${test.id} 没有被任何 REQ 引用`);
  }

  // 需求 id / oracle / test 命名空间内交叉：REQ 的 oracles 列表里不应混入 TST，反之亦然。
  for (const requirement of requirements) {
    for (const oracleId of requirement.oracleIds) {
      if (/^TST-/.test(oracleId)) {
        pushError(errors, file, `断链：${requirement.id} 的 oracles[] 含测试 ID ${oracleId}（应为 ACC-*）`);
      }
    }
    for (const testId of requirement.testIds) {
      if (/^ACC-/.test(testId)) {
        pushError(errors, file, `断链：${requirement.id} 的 tests[] 含判据 ID ${testId}（应为 TST-*）`);
      }
    }
  }

  if (requirements.length && !oracles.length) {
    pushError(errors, file, '追溯链为空：oracles[] 为空，REQ 无法满足至少一个 ACC');
  }

  return { errors, present: true };
}

// ============================================================================
// 切片目录结构校验（v0.5 R7：sdd/slices/<S1-id>/{spec.md,oracle.md,test.md}）
// ============================================================================

/** 归一化 ID 片段：忽略大小写与 -/_/空格差异，便于比较 slice 后缀。 */
function normalizeIdToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** 切片目录名去掉层前缀：S1-chat-recall-window → chat-recall-window。 */
function sliceSlugOf(sliceId) {
  return String(sliceId || '').replace(/^S[12]-/, '');
}

/** ORACLE/TESTPLAN ID 是否带当前切片的 slice 后缀（容忍 <DOMAIN> 大小写与分隔符）。 */
function idHasSliceSuffix(id, sliceId) {
  const normalized = normalizeIdToken(id);
  const suffix = normalizeIdToken(sliceSlugOf(sliceId));
  const full = normalizeIdToken(sliceId);
  if (!normalized || !suffix) return false;
  return normalized.endsWith(suffix) || normalized.endsWith(full);
}

/** 切片级 ACC/TST 编号（R10）：数字后缀必须从 100 起。 */
const SLICE_ID_NUMBER_RE = /\b(ACC|TST)-[A-Za-z0-9]+-(\d+)\b/g;
const SLICE_ID_MIN_NUMBER = 100;

/** 切片 L3 文件（oracle.md / test.md）的核心字段；只有这些空标签才按占位符处理。 */
const L3_CORE_FIELD_RE =
  /^[-*]\s*(?:Passes when|Fails on|Where|Evidence|Evidence level|Protects|Negative proof|Spec|ID|Status|Owner|Oracle|Preconditions|Observable checks|Boundary cases|Evidence layer|Assertion source|Verification)\s*[:：]\s*$/i;

/**
 * 扫描文本中的占位符（围栏代码块除外），逐条报错。
 * @param {{coreFieldsOnly?: boolean}} [options] 切片 L3 文件只把核心字段的空标签当占位符，
 *   避免把 Usage Rules 等提示行误判为占位符。
 */
function reportPlaceholders(file, text, errors, messagePrefix, options = {}) {
  let fence = null;
  for (const item of parseAllLines(text)) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    if (!fence) {
      if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
        fence = trimmed.slice(0, 3);
        continue;
      }
    } else {
      if (trimmed === fence) fence = null;
      continue;
    }
    let reason = placeholderReason(trimmed);
    if (reason && options.coreFieldsOnly && isFieldLabelOnly(trimmed) && !L3_CORE_FIELD_RE.test(trimmed)) {
      reason = null; // 非核心字段的提示行（如 Usage Rules）不算占位符
    }
    if (reason) pushError(errors, file, `${messagePrefix}：${reason}`, item.line);
  }
}

/**
 * 切片编号约定（R10）：sdd/slices/ 下 spec.md / oracle.md / test.md 内的
 * ACC-/TST- 数字后缀必须 ≥ 100（如 ACC-ADMIN-101）；域规范与 S2 契约不受影响。
 */
function validateSliceIdNumbering(file, text, errors) {
  const reported = new Set();
  for (const matched of String(text).matchAll(SLICE_ID_NUMBER_RE)) {
    const id = matched[0];
    const number = Number(matched[2]);
    const kind = matched[1]; // ACC / TST
    if (number >= SLICE_ID_MIN_NUMBER || reported.has(id)) continue;
    reported.add(id);
    pushError(errors, file, `切片级 ${kind} 编号应从 100 起（R10）：${id}`);
  }
}

/**
 * 切片 L3 文件（oracle.md / test.md）的基本结构检查：
 * 非空、含 ACC-/TST- ID、带 slice 后缀的 ORACLE-/TESTPLAN- 身份 ID、无占位符。
 * 不套 10 章节契约规则。
 */
function validateSliceSupportFile(file, role, sliceId, errors) {
  const label = role === 'oracle' ? 'oracle.md' : 'test.md';
  const idPrefix = role === 'oracle' ? ORACLE_ID_PREFIX : TESTPLAN_ID_PREFIX;
  const expectedFormat = `${idPrefix}<DOMAIN>-<slice>`;
  const text = readTextFile(file);
  if (text.error) {
    pushError(errors, file, `无法读取文件：${text.error.message}`);
    return;
  }
  const content = String(text);
  if (!content.trim()) {
    pushError(errors, file, `${label} 为空（至少需要身份 ID 与 ${role === 'oracle' ? 'ACC-*' : 'TST-*'} 记录）`);
    return;
  }

  reportPlaceholders(file, content, errors, `${label} 不得包含占位符`, { coreFieldsOnly: true });
  validateSliceIdNumbering(file, content, errors);

  const lines = parseAllLines(content);
  const idLine = lines.find((item) => ID_RE.test(item.text));
  const idMatch = idLine ? ID_RE.exec(idLine.text) : null;
  const id = idMatch ? cleanId(idMatch[1]) : '';
  if (!id) {
    pushError(errors, file, `${label} 缺少身份 ID（应为 ${expectedFormat}）`, idLine ? idLine.line : 1);
  } else if (!id.startsWith(idPrefix)) {
    pushError(
      errors,
      file,
      `${label} 的身份 ID 前缀应为 ${idPrefix}，实际为 ${id}`,
      idLine.line,
    );
  } else if (!idHasSliceSuffix(id, sliceId)) {
    pushError(
      errors,
      file,
      `${label} 的身份 ID 必须带同一 slice 后缀（slice=${sliceId}）：实际为 ${id}（应为 ${expectedFormat}）`,
      idLine.line,
    );
  }

  if (role === 'oracle' && !ACC_ID_INLINE_RE.test(content)) {
    pushError(errors, file, 'oracle.md 未包含任何 ACC-<DOMAIN>-NNN 判据 ID', 1);
  }
  if (role === 'test' && !TST_ID_INLINE_RE.test(content)) {
    pushError(errors, file, 'test.md 未包含任何 TST-<DOMAIN>-NNN 测试 ID', 1);
  }
}

/**
 * 校验 sdd/slices/ 目录结构（存在时）：
 * - 目录名必须为 S1-<slug>；
 * - 必须有 spec.md（按切片契约校验，ID = 目录名）；
 * - oracle.md / test.md 若存在则做基本结构检查；
 * - DELIVERY 必须领域级，不得放切片目录。
 */
function validateSddLayout(root, errors) {
  const slicesDir = path.join(path.resolve(root), 'slices');
  if (!fs.existsSync(slicesDir)) return;
  if (!fs.statSync(slicesDir).isDirectory()) {
    pushError(errors, slicesDir, 'slices 必须是目录');
    return;
  }
  let entries = [];
  try {
    entries = fs.readdirSync(slicesDir, { withFileTypes: true });
  } catch (error) {
    pushError(errors, slicesDir, `无法读取 slices 目录：${error.message}`);
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const sliceDir = path.join(slicesDir, entry.name);
    if (!entry.isDirectory()) {
      pushError(errors, sliceDir, 'slices/ 下只允许 <S1-id>/ 目录');
      continue;
    }
    const sliceId = entry.name;
    if (!SLICE_DIR_RE.test(sliceId)) {
      pushError(errors, sliceDir, `切片目录名应为 S1-<slug>（小写连字符），实际为 ${sliceId}`);
    }

    const specFile = path.join(sliceDir, 'spec.md');
    if (!fs.existsSync(specFile)) {
      pushError(errors, sliceDir, '切片目录缺少 spec.md');
    }

    const oracleFile = path.join(sliceDir, 'oracle.md');
    const testFile = path.join(sliceDir, 'test.md');
    const hasOracle = fs.existsSync(oracleFile);
    const hasTest = fs.existsSync(testFile);
    if (hasOracle) validateSliceSupportFile(oracleFile, 'oracle', sliceId, errors);
    if (hasTest) validateSliceSupportFile(testFile, 'test', sliceId, errors);
    if (!hasOracle || !hasTest) {
      pushError(errors, sliceDir, '切片缺少 oracle.md/test.md：S1 最小集要求 REQ+SPEC+ORACLE+TEST+DELIVERY 五件');
    }

    const deliveryFile = path.join(sliceDir, 'delivery.md');
    if (fs.existsSync(deliveryFile)) {
      pushError(
        errors,
        deliveryFile,
        'DELIVERY 必须领域级（sdd/delivery/<domain>.md），不得放在切片目录',
      );
    }
  }
}

/** 收集 sdd 内所有 .md 中登记的 CAP ID，用作 traceability requirement.cap 的解析源。 */
function collectCapIds(root) {
  const ids = new Set();
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const text = readTextFile(full);
        if (text.error) continue;
        for (const matched of String(text).matchAll(CAP_ID_INLINE_RE)) ids.add(matched[0]);
      }
    }
  };
  walk(path.resolve(root));
  return ids;
}

/**
 * 抽取文本中的 ACC-ID，展开范围/斜杠缩写：
 * ACC-NEXUS-001..003 → 001/002/003；ACC-ALERT-002/003 → 002/003。
 */
function extractAccIds(text) {
  const ids = new Set();
  for (const matched of String(text || '').matchAll(ACC_REF_RE)) {
    const domain = matched[1];
    const startRaw = matched[2];
    const width = startRaw.length;
    const pad = (value) => String(value).padStart(width, '0');
    if (matched[3]) {
      const start = Number(startRaw);
      const end = Number(matched[3]);
      for (let number = start; number <= end; number += 1) {
        ids.add(`ACC-${domain}-${pad(number)}`);
      }
    } else if (matched[4]) {
      ids.add(`ACC-${domain}-${pad(Number(startRaw))}`);
      for (const part of matched[4].split('/').filter(Boolean)) {
        ids.add(`ACC-${domain}-${pad(Number(part))}`);
      }
    } else {
      ids.add(`ACC-${domain}-${startRaw}`);
    }
  }
  return ids;
}

/** 提取章节内的 markdown 表格数据行（跳过表头与分隔行）。 */
function sectionDataTables(section) {
  const tables = [];
  let block = [];
  const flush = () => {
    if (block.length >= 3) {
      const separatorIndex = block.findIndex((line) => isTableSeparator(line));
      if (separatorIndex >= 0) {
        const rows = block.slice(separatorIndex + 1).map((line) =>
          line
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim()),
        );
        if (rows.length) tables.push(rows);
      }
    }
    block = [];
  };
  for (const item of section.lines) {
    const trimmed = item.text.trim();
    if (trimmed.startsWith('|')) {
      block.push(trimmed);
    } else {
      flush();
    }
  }
  flush();
  return tables;
}

/** 收集 sdd 内所有 spec.md / oracle.md 中定义的 ACC-ID（用于 S2 引用解析）。 */
function collectAccIds(root) {
  const ids = new Set();
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && ACC_DEFINITION_FILE_NAMES.includes(entry.name)) {
        const text = readTextFile(full);
        if (text.error) continue;
        for (const acc of extractAccIds(String(text))) ids.add(acc);
      }
    }
  };
  walk(path.resolve(root));
  return ids;
}

/**
 * 域规范 Rule ↔ ACC 一致性：
 * Rules 表中出现的 ACC 必须在同文件 Acceptance 表出现；Acceptance 表中的 ACC 必须至少被一条 Rule 引用。
 * 仅当两段都使用表格时检查（避免误伤列表式旧规范）。
 */
function validateDomainRuleAccConsistency(contract, errors) {
  if (contract.kind !== 'SPEC') return;
  const rulesSection = findSection(contract.sections, defByKey('rules'));
  const acceptanceSection = findSection(contract.sections, defByKey('acceptance'));
  if (!rulesSection || !acceptanceSection) return;

  const ruleTables = sectionDataTables(rulesSection);
  const acceptanceTables = sectionDataTables(acceptanceSection);
  if (!ruleTables.length || !acceptanceTables.length) return;

  const ruleAccs = new Set();
  for (const table of ruleTables) {
    for (const row of table) {
      for (const acc of extractAccIds(row.join(' '))) ruleAccs.add(acc);
    }
  }
  const acceptanceAccs = new Set();
  for (const table of acceptanceTables) {
    for (const row of table) {
      for (const acc of extractAccIds(row.join(' '))) acceptanceAccs.add(acc);
    }
  }

  for (const acc of ruleAccs) {
    if (!acceptanceAccs.has(acc)) {
      pushError(
        errors,
        contract.file,
        `域规范 Rule 表引用的 ACC 未在 Acceptance 表中定义：${acc}`,
        rulesSection.line,
      );
    }
  }
  for (const acc of acceptanceAccs) {
    if (!ruleAccs.has(acc)) {
      pushError(
        errors,
        contract.file,
        `域规范 Acceptance 表的 ACC 未被任何 Rule 引用：${acc}`,
        acceptanceSection.line,
      );
    }
  }
}

/**
 * S2 契约 ACC 引用解析：sdd/contracts/S2-*.md 中出现的 ACC
 * 必须能在 sdd 内某个 spec.md / oracle.md 中找到定义。
 */
function validateS2AccReferences(contracts, root, errors) {
  const absRoot = path.resolve(root);
  const s2Contracts = contracts.filter((contract) => {
    const relative = path.relative(absRoot, contract.file).split(path.sep);
    return relative[0] === 'contracts' && /^S2-.*\.md$/.test(path.basename(contract.file));
  });
  if (!s2Contracts.length) return;

  const defined = collectAccIds(absRoot);
  for (const contract of s2Contracts) {
    const text = contract.allLines.map((item) => item.text).join('\n');
    for (const acc of extractAccIds(text)) {
      if (!defined.has(acc)) {
        pushError(errors, contract.file, `S2 契约引用的 ACC 未能在 sdd 内找到定义：${acc}`, 1);
      }
    }
  }
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 在章节内按三级标题切块（### ACC-* / ### TST-*）。 */
function h3Blocks(section, headingRe) {
  const blocks = [];
  let current = null;
  for (const item of section.lines) {
    const matched = headingRe.exec(item.text.trim());
    if (matched) {
      if (current) blocks.push(current);
      current = { id: matched[1], line: item.line, lines: [] };
    } else if (current) {
      current.lines.push({ text: item.text, line: item.line });
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

function findNormalizedSection(sections, regex) {
  return sections.find((section) => regex.test(section.normalized)) || null;
}

/** 读取域规范 spec.md Acceptance 表中的 ACC 集合；spec 不存在时返回 null。 */
function readSpecAcceptanceAccs(root, domain) {
  const file = path.join(path.resolve(root), 'specs', domain, 'spec.md');
  if (!fs.existsSync(file)) return null;
  const text = readTextFile(file);
  if (text.error) return null;
  const sections = parseSections(String(text));
  const acceptance = findSection(sections, defByKey('acceptance'));
  if (!acceptance) return new Set();
  const accs = new Set();
  for (const table of sectionDataTables(acceptance)) {
    for (const row of table) {
      for (const acc of extractAccIds(row.join(' '))) accs.add(acc);
    }
  }
  return accs;
}

/**
 * 域级 ORACLE 结构校验（仅 sdd/specs/<domain>/oracle.md）：
 * Identity ORACLE-<DOMAIN>、Criteria 内每条 ACC 的七字段、Evidence level 枚举、
 * Coverage Matrix，且 ACC 集合必须与 spec.md Acceptance 表一致（多/少都报错）。
 * 返回 { accs, coverageTsts } 供 test.md 校验复用。
 */
function validateDomainOracle(domain, file, errors, root) {
  const context = { accs: new Set(), coverageTsts: new Set() };
  const text = readTextFile(file);
  if (text.error) {
    pushError(errors, file, `无法读取域级 ORACLE：${text.error.message}`);
    return context;
  }
  const sections = parseSections(String(text));

  const identity = findNormalizedSection(sections, /^identity$/);
  if (!identity) {
    pushError(errors, file, '域级 ORACLE 缺少 Identity 章节', 1);
  } else {
    const expected = `ORACLE-${domain.toUpperCase()}`;
    const idField = fieldLine(identity, ID_RE);
    const actual = idField ? cleanId(idField.value) : '';
    if (actual !== expected) {
      pushError(
        errors,
        file,
        `域级 ORACLE 身份 ID 应为 ${expected}，实际为 ${actual || '（空）'}`,
        idField ? idField.line : identity.line,
      );
    }
  }

  const criteria = findNormalizedSection(sections, /^criteria$/);
  if (!criteria) {
    pushError(errors, file, '域级 ORACLE 缺少 Criteria 章节', 1);
  } else {
    const blocks = h3Blocks(criteria, ACC_H3_RE);
    if (!blocks.length) {
      pushError(errors, file, '域级 ORACLE 的 Criteria 至少需要一条 ### ACC-... 判据', criteria.line);
    }
    for (const block of blocks) {
      context.accs.add(block.id);
      for (const field of ORACLE_ACC_FIELDS) {
        const pattern = new RegExp(`^[-*]\\s*${escapeRegExp(field)}\\s*[:：]`, 'i');
        if (!block.lines.some((item) => pattern.test(item.text.trim()))) {
          pushError(errors, file, `判据 ${block.id} 缺少字段「${field}」`, block.line);
        }
      }
      const levelLine = fieldLine(
        { lines: block.lines },
        /^[-*]\s*Evidence level\s*[:：]\s*(.*)$/i,
      );
      if (levelLine) {
        const level = cleanValue(levelLine.value).toLowerCase();
        if (!ORACLE_EVIDENCE_LEVELS.includes(level)) {
          pushError(
            errors,
            file,
            `判据 ${block.id} 的 Evidence level 非法：${level || '（空）'}（允许 ${ORACLE_EVIDENCE_LEVELS.join('|')}）`,
            levelLine.line,
          );
        } else if (level === 'automated') {
          const evLine = fieldLine({ lines: block.lines }, /^[-*]\s*Evidence\s*[:：]\s*(.*)$/i);
          if (evLine && /(?:标(?:记为?)?|仍为)\s*`?unverified`?/i.test(evLine.value)) {
            pushError(
              errors,
              file,
              `判据 ${block.id} 的 Evidence 正文标注为 unverified，但 Evidence level 却写为 automated（自相矛盾）`,
              levelLine.line,
            );
          }
        }
      }
    }
  }

  const coverage = findNormalizedSection(sections, /^coverage/);
  if (!coverage) {
    pushError(errors, file, '域级 ORACLE 缺少 Coverage Matrix 章节', 1);
  } else {
    for (const table of sectionDataTables(coverage)) {
      for (const row of table) {
        for (const tst of row.join(' ').match(TST_ID_TOKEN_RE) || []) {
          context.coverageTsts.add(tst);
        }
      }
    }
  }

  const specAccs = readSpecAcceptanceAccs(root, domain);
  if (specAccs) {
    for (const acc of specAccs) {
      if (!context.accs.has(acc)) {
        pushError(errors, file, `域级 ORACLE 缺少 spec Acceptance 表中的 ACC：${acc}`);
      }
    }
    for (const acc of context.accs) {
      if (!specAccs.has(acc)) {
        pushError(errors, file, `域级 ORACLE 的 ACC 不在 spec Acceptance 表中：${acc}`);
      }
    }
  }

  return context;
}

/**
 * 域级 TEST 结构校验（仅 sdd/specs/<domain>/test.md）：
 * Identity TESTPLAN-<DOMAIN>、Cases 内至少一条 TST、Protects 指向存在的 ACC、Coverage；
 * oracle Coverage 引用的 TST 必须在 test.md 中存在（允许 test 多报 gap）。
 */
function validateDomainTest(domain, file, errors, context) {
  const text = readTextFile(file);
  if (text.error) {
    pushError(errors, file, `无法读取域级 TEST：${text.error.message}`);
    return;
  }
  const sections = parseSections(String(text));

  const identity = findNormalizedSection(sections, /^identity$/);
  if (!identity) {
    pushError(errors, file, '域级 TEST 缺少 Identity 章节', 1);
  } else {
    const expected = `TESTPLAN-${domain.toUpperCase()}`;
    const idField = fieldLine(identity, ID_RE);
    const actual = idField ? cleanId(idField.value) : '';
    if (actual !== expected) {
      pushError(
        errors,
        file,
        `域级 TEST 身份 ID 应为 ${expected}，实际为 ${actual || '（空）'}`,
        idField ? idField.line : identity.line,
      );
    }
  }

  const cases = findNormalizedSection(sections, /^cases$/);
  const testTsts = new Set();
  if (!cases) {
    pushError(errors, file, '域级 TEST 缺少 Cases 章节', 1);
  } else {
    const blocks = h3Blocks(cases, TST_H3_RE);
    if (!blocks.length) {
      pushError(errors, file, '域级 TEST 的 Cases 至少需要一条 ### TST-... 用例', cases.line);
    }
    for (const block of blocks) {
      testTsts.add(block.id);
      const protects = fieldLine({ lines: block.lines }, /^[-*]\s*Protects\s*[:：]\s*(.*)$/i);
      const accMatch = protects ? /(ACC-[A-Za-z0-9]+-\d+)/.exec(protects.value) : null;
      if (!protects) {
        pushError(errors, file, `TST ${block.id} 缺少 Protects 字段`, block.line);
      } else if (!accMatch) {
        pushError(errors, file, `TST ${block.id} 的 Protects 未指向合法 ACC`, protects.line);
      } else if (!context.knownAccs.has(accMatch[1])) {
        pushError(
          errors,
          file,
          `TST ${block.id} 的 Protects 指向不存在的 ACC：${accMatch[1]}`,
          protects.line,
        );
      }

      const flowField = fieldLine({ lines: block.lines }, /^[-*]\s*Flow\s*[:：]\s*(.*)$/i);
      if (flowField) {
        const flowVal = cleanValue(flowField.value);
        const validFlow = /\bFLOW-[A-Za-z0-9]+-\d+\b/.test(flowVal) || /^none\b/i.test(flowVal);
        if (!validFlow) {
          pushError(
            errors,
            file,
            `TST ${block.id} 的 Flow 字段非法：${flowVal || '（空）'}（应为 FLOW-<DOMAIN>-NNN 或 none + not-required 理由）`,
            flowField.line,
          );
        }
      }

      const layerField = fieldLine(
        { lines: block.lines },
        /^[-*]\s*Evidence layer\s*[:：]\s*(.*)$/i,
      );
      if (layerField && /^unit$/i.test(cleanValue(layerField.value))) {
        console.warn(
          `[validate-sdd] ${displayPath(file)}（第 ${layerField.line} 行）: TST ${block.id} 使用了已淘汰的 Evidence layer: Unit，新增测试须改为基于 FLOW 的 BlackBox 黑盒测试`,
        );
      }
    }
  }

  if (!findNormalizedSection(sections, /^coverage/)) {
    pushError(errors, file, '域级 TEST 缺少 Coverage 章节', 1);
  }

  for (const tst of context.oracleCoverageTsts) {
    if (!testTsts.has(tst)) {
      pushError(errors, file, `oracle Coverage 引用的 TST 不存在于 test.md：${tst}`);
    }
  }
}

/** 遍历 sdd/specs/<domain>/，对存在的域级 oracle.md / test.md 做 L3 结构与覆盖校验。 */
function validateDomainL3Artifacts(root, errors) {
  const specsDir = path.join(path.resolve(root), 'specs');
  if (!fs.existsSync(specsDir) || !fs.statSync(specsDir).isDirectory()) return;
  let entries = [];
  try {
    entries = fs.readdirSync(specsDir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const domain = entry.name;
    const domainDir = path.join(specsDir, domain);
    const oracleFile = path.join(domainDir, 'oracle.md');
    const testFile = path.join(domainDir, 'test.md');
    const specAccs = readSpecAcceptanceAccs(root, domain);

    let oracleContext = null;
    if (fs.existsSync(oracleFile)) {
      oracleContext = validateDomainOracle(domain, oracleFile, errors, root);
    }
    if (fs.existsSync(testFile)) {
      const knownAccs = new Set(specAccs || []);
      if (oracleContext) {
        for (const acc of oracleContext.accs) knownAccs.add(acc);
      }
      validateDomainTest(domain, testFile, errors, {
        knownAccs,
        oracleCoverageTsts: oracleContext ? oracleContext.coverageTsts : new Set(),
      });
    }
  }
}

// ============================================================================
// 模式：--all / --contract / --help / --self-test
// ============================================================================

function findContractFiles(root) {
  const files = [];
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && (CONTRACT_FILE_RE.test(entry.name) || SPEC_FILE_RE.test(entry.name))) {
        files.push(full);
      }
    }
  };
  walk(path.resolve(root));
  return files;
}

const LEDGER_STAGES = ['prd', 'sdd', 'code', 'delivery'];
const LEDGER_CLOSURES = ['open', 'done', 'blocked', 'deferred', 'out-of-scope'];

function hasHeading(text, names) {
  return names.some((name) => new RegExp(`^##\\s+${name}\\s*$`, 'm').test(text));
}

function validateDeliveryLedgers(root, errors) {
  const dir = path.join(path.resolve(root), 'delivery');
  if (!fs.existsSync(dir)) return { count: 0 };
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    pushError(errors, dir, `无法读取 delivery 目录：${error.message}`);
    return { count: 0 };
  }
  let count = 0;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.md') || entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    const text = fs.readFileSync(file, 'utf8');
    count += 1;
    const sections = [
      [['Identity', '身份'], '身份'],
      [['Ledger', '账本'], 'Ledger'],
      [['Stage and Evidence Rules', '阶段与证据规则'], 'Stage and Evidence Rules'],
      [['Closure Rules', '收口规则'], 'Closure Rules'],
    ];
    for (const [names, label] of sections) {
      if (!hasHeading(text, names)) pushError(errors, file, `交付账本缺少章节 ## ${label}`);
    }
    if (!/DELIVERY-[A-Za-z0-9-]+/.test(text)) pushError(errors, file, '交付账本缺少 DELIVERY-<DOMAIN> ID');
    if (!/REQ-[A-Za-z0-9-]+/.test(text)) pushError(errors, file, '交付账本缺少 REQ 引用');
    const rows = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^\|\s*`?UNIT-[A-Za-z0-9-]+/.test(line));
    if (!rows.length) pushError(errors, file, '交付账本 Ledger 没有 UNIT 行');
    rows.forEach((line) => {
      const cells = line
        .split('|')
        .map((cell) => cell.trim().replace(/^`|`$/g, ''))
        .filter((cell, index, all) => !(index === 0 && cell === '') && !(index === all.length - 1 && cell === ''));
      if (cells.length < 6) {
        pushError(errors, file, `UNIT 行字段不足（需要 6 列）：${line.slice(0, 60)}`);
        return;
      }
      const stage = cells[2].replace(/`/g, '');
      const closure = cells[5].replace(/`/g, '');
      if (!LEDGER_STAGES.includes(stage)) pushError(errors, file, `UNIT ${cells[0]} stage 非法：${stage}`);
      if (!LEDGER_CLOSURES.includes(closure)) pushError(errors, file, `UNIT ${cells[0]} closure 非法：${closure}`);
      if (closure === 'done' && stage !== 'delivery') {
        pushError(errors, file, `UNIT ${cells[0]} 低于 delivery 阶段不得标 done（当前 stage=${stage}）`);
      }
    });
  }
  return { count };
}

function validateAll(root, opts = {}) {
  const errors = [];
  const absRoot = path.resolve(root);
  const kinds = { S1: 0, S2: 0, SPEC: 0 };

  if (!fs.existsSync(absRoot)) {
    pushError(errors, absRoot, '目录不存在');
    return { errors, summary: '0 个规范文件' };
  }
  if (!fs.statSync(absRoot).isDirectory()) {
    pushError(errors, absRoot, '--all 需要一个项目 sdd/ 根目录');
    return { errors, summary: '0 个规范文件' };
  }

  const files = findContractFiles(absRoot);
  if (!files.length) {
    console.warn('[validate-sdd] 骨架阶段：尚未有规范文件（S1/S2/spec.md），仅校验索引');
  }

  validateSddLayout(absRoot, errors);

  const contracts = [];
  for (const file of files) {
    const result = validateContractFile(file, { kindInfo: kindInfoForFile(file) });
    errors.push(...result.errors);
    if (result.contract) {
      contracts.push(result.contract);
      if (result.contract.kind) kinds[result.contract.kind] += 1;
    }
  }

  errors.push(...validateSupersedeGroups(contracts, { fullScan: true }));
  validateS2AccReferences(contracts, absRoot, errors);
  validateDomainL3Artifacts(absRoot, errors);

  const indexResult = validateIndex(absRoot);
  errors.push(...indexResult.errors);

  const capRegistry = collectCapIds(absRoot);
  const traceabilityResult = validateTraceability(absRoot, { ...opts, capRegistry });
  errors.push(...traceabilityResult.errors);

  const ledgerResult = validateDeliveryLedgers(absRoot, errors);

  const summary =
    `规范文件 ${files.length} 个（S1 ${kinds.S1} / S2 ${kinds.S2} / 领域 SPEC ${kinds.SPEC}），` +
    `索引域 ${indexResult.stats.domains} / 模块 ${indexResult.stats.modules}，` +
    `追溯 ${traceabilityResult.present ? '已校验' : '未提供（跳过）'}` +
    (ledgerResult.count > 0 ? `，交付账本 ${ledgerResult.count} 份（已校验）` : '');
  return { errors, summary };
}

function validateContracts(files, opts = {}) {
  const errors = [];
  const contracts = [];
  for (const file of files) {
    const result = validateContractFile(file);
    errors.push(...result.errors);
    if (result.contract) contracts.push(result.contract);
  }
  errors.push(...validateSupersedeGroups(contracts, { fullScan: false }));
  const summary = `已校验 ${files.length} 个规范文件`;
  return { errors, summary };
}

// ============================================================================
// 命令行
// ============================================================================

/** 默认输出通道：stdout 放通过摘要，stderr 放逐条失败与用法错误。 */
const DEFAULT_IO = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
};

function parseArgs(argv) {
  let mode = null;
  let checkCommits = true;
  const positional = [];
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') return { mode: 'help' };
    if (arg === '--self-test') {
      if (mode) throw new UsageError('一次只能指定一个模式');
      mode = 'self-test';
    } else if (arg === '--all') {
      if (mode) throw new UsageError('一次只能指定一个模式');
      mode = 'all';
    } else if (arg === '--contract') {
      if (mode) throw new UsageError('一次只能指定一个模式');
      mode = 'contract';
    } else if (arg === '--no-commit-check') {
      checkCommits = false;
    } else if (arg.startsWith('-')) {
      throw new UsageError(`未知参数：${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (!mode) throw new UsageError('缺少模式参数（--all / --contract / --self-test / --help）');
  if (mode === 'all') {
    if (positional.length !== 1) throw new UsageError('--all 需要且仅需要一个 <project-sdd-root> 参数');
    return { mode, root: positional[0], checkCommits };
  }
  if (mode === 'contract') {
    if (!positional.length) throw new UsageError('--contract 至少需要一个规范文件路径');
    return { mode, files: positional, checkCommits };
  }
  if (positional.length) throw new UsageError('--self-test 不接受额外参数');
  return { mode };
}

function runCli(argv, io) {
  const cli = io || DEFAULT_IO;
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      cli.err(`错误：${error.message}\n`);
      cli.err('提示：运行 `validate-sdd.mjs --help` 查看用法\n');
      return 1;
    }
    cli.err(`内部错误：${error && error.message ? error.message : error}\n`);
    return 1;
  }

  if (parsed.mode === 'help') {
    cli.out(`${HELP_TEXT}\n`);
    return 0;
  }

  if (parsed.mode === 'self-test') {
    const ok = runSelfTest(cli);
    return ok ? 0 : 1;
  }

  try {
    const result =
      parsed.mode === 'all'
        ? validateAll(parsed.root, { checkCommits: parsed.checkCommits, root: parsed.root })
        : validateContracts(parsed.files, { checkCommits: parsed.checkCommits });
    const lines = formatErrors(result.errors);
    if (lines.length) {
      for (const line of lines) cli.err(`${line}\n`);
      cli.err(`失败：共 ${lines.length} 条问题\n`);
      return 1;
    }
    cli.out(`通过：${result.summary}\n`);
    return 0;
  } catch (error) {
    cli.err(`内部错误：${error && error.stack ? error.stack : error}\n`);
    return 1;
  }
}

// ============================================================================
// 自测（临时目录夹具；≥3 失败 + ≥2 通过）
// ============================================================================

function writeFileDeep(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function readJsonMaybe(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function captureRun(argv) {
  const out = [];
  const err = [];
  const code = runCli(argv, { out: (text) => out.push(text), err: (text) => err.push(text) });
  return { code, out: out.join(''), err: err.join('') };
}

function removeSection(text, heading) {
  const lines = text.split('\n');
  const result = [];
  let skipping = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^##\s+/.test(trimmed)) {
      skipping = trimmed.startsWith(`## ${heading}`);
    }
    if (!skipping) result.push(line);
  }
  return result.join('\n');
}

function evaluateCase(actual, want) {
  const problems = [];
  if (want.exit !== undefined && actual.code !== want.exit) {
    problems.push(`退出码期望 ${want.exit}，实际 ${actual.code}`);
  }
  for (const snippet of want.errIncludes || []) {
    if (!actual.err.includes(snippet)) problems.push(`stderr 缺少「${snippet}」`);
  }
  for (const snippet of want.errExcludes || []) {
    if (actual.err.includes(snippet)) problems.push(`stderr 不应包含「${snippet}」`);
  }
  for (const snippet of want.outIncludes || []) {
    if (!actual.out.includes(snippet)) problems.push(`stdout 缺少「${snippet}」`);
  }
  return problems;
}

function runSelfTest(cli) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'validate-sdd-selftest-'));
  const results = [];

  const record = (kind, name, problems, actual) => {
    const ok = problems.length === 0;
    results.push({ kind, name, ok, problems });
    cli.out(`  ${ok ? '✓' : '✗'} [${kind === 'pass' ? 'PASS' : 'FAIL'}] ${name}\n`);
    if (!ok) {
      for (const problem of problems) cli.out(`      期望问题：${problem}\n`);
      const excerpt = (actual.err || actual.out || '').split('\n').slice(0, 8).join('\n      实际输出：');
      cli.out(`      实际输出：${excerpt}\n`);
    }
    return ok;
  };

  try {
    cli.out(`[self-test] 临时夹具目录：${tmpRoot}\n`);
    cli.out('[self-test] 生成夹具（通过/失败各一组）……\n');

    // ------------------------------------------------------------------
    // 通过夹具：完整 sdd 树（规范 + 索引 + 追溯）
    // ------------------------------------------------------------------
    const repo = path.join(tmpRoot, 'repo');
    const sdd = path.join(repo, 'sdd');
    writeFileDeep(path.join(sdd, 'domains/payment/S1-payment-callback.md'), FIXTURE_S1_GOOD);
    writeFileDeep(path.join(sdd, 'domains/payment/S2-payment-idempotency.md'), FIXTURE_S2_GOOD);
    writeFileDeep(path.join(sdd, 'domains/payment/spec.md'), FIXTURE_SPEC_GOOD);
    writeFileDeep(path.join(sdd, 'index/domains.json'), FIXTURE_DOMAINS_JSON);
    writeFileDeep(path.join(sdd, 'index/modules.json'), FIXTURE_MODULES_JSON);
    writeFileDeep(path.join(sdd, 'traceability.json'), FIXTURE_TRACEABILITY_JSON);
    writeFileDeep(path.join(repo, 'src/payment/.keep'), '');
    writeFileDeep(path.join(repo, 'src/payment/data/.keep'), '');

    // ------------------------------------------------------------------
    // 失败夹具：每个只破坏一个维度
    // ------------------------------------------------------------------
    const fixtures = path.join(tmpRoot, 'fixtures');
    const missingRules = path.join(fixtures, 'missing-section/S1-payment-callback.md');
    writeFileDeep(missingRules, removeSection(FIXTURE_S1_GOOD, '业务规则'));

    const placeholderAccepted = path.join(fixtures, 'placeholder/S1-payment-callback.md');
    writeFileDeep(
      placeholderAccepted,
      FIXTURE_S1_GOOD.replace('npm test -- payment-callback', 'TBD'),
    );

    const missingS2Extra = path.join(fixtures, 's2-missing/S2-payment-idempotency.md');
    writeFileDeep(missingS2Extra, removeSection(FIXTURE_S2_GOOD, '变更的边界'));

    const brokenTraceRoot = path.join(tmpRoot, 'broken-trace');
    fs.cpSync(repo, brokenTraceRoot, { recursive: true });
    const brokenTraceFile = path.join(brokenTraceRoot, 'sdd/traceability.json');
    const brokenTrace = readJsonMaybe(brokenTraceFile);
    brokenTrace.tests[0].acc = 'ACC-PAY-999';
    writeFileDeep(brokenTraceFile, JSON.stringify(brokenTrace, null, 2));

    const brokenIndexCycleRoot = path.join(tmpRoot, 'broken-index-cycle');
    fs.cpSync(repo, brokenIndexCycleRoot, { recursive: true });
    const cycleModulesFile = path.join(brokenIndexCycleRoot, 'sdd/index/modules.json');
    const cycleModules = readJsonMaybe(cycleModulesFile);
    cycleModules[1].depends_on = ['payment-core'];
    writeFileDeep(cycleModulesFile, JSON.stringify(cycleModules, null, 2));

    const brokenIndexPathRoot = path.join(tmpRoot, 'broken-index-path');
    fs.cpSync(repo, brokenIndexPathRoot, { recursive: true });
    const dupPathModulesFile = path.join(brokenIndexPathRoot, 'sdd/index/modules.json');
    const dupPathModules = readJsonMaybe(dupPathModulesFile);
    dupPathModules.push({
      id: 'payment-extra',
      label: '支付冗余模块',
      owner: 'payment-domain',
      role: 'supporting-capability',
      status: 'current',
      purpose: '重复路径测试夹具',
      paths: ['src/payment'],
      source_contracts: [],
      projection_contracts: [],
      depends_on: [],
    });
    writeFileDeep(dupPathModulesFile, JSON.stringify(dupPathModules, null, 2));

    const supersedeDir = path.join(fixtures, 'supersede');
    const supersedeOld = path.join(supersedeDir, 'S1-payment-callback.md');
    const supersedeNew = path.join(supersedeDir, 'S1-payment-callback-v2.md');
    writeFileDeep(supersedeOld, FIXTURE_S1_GOOD);
    writeFileDeep(
      supersedeNew,
      FIXTURE_S1_GOOD.replace('S1-payment-callback', 'S1-payment-callback-v2')
        .replace('- 状态：accepted', '- 状态：draft')
        .replace(
          '- 干预：{"type":"none","status":"not-needed"}',
          '- 干预：{"type":"none","status":"not-needed"}\n- 替代：S1-payment-callback',
        ),
    );

    const brokenEvidenceRoot = path.join(tmpRoot, 'broken-evidence');
    fs.cpSync(repo, brokenEvidenceRoot, { recursive: true });
    const brokenEvidenceFile = path.join(brokenEvidenceRoot, 'sdd/traceability.json');
    const brokenEvidence = readJsonMaybe(brokenEvidenceFile);
    brokenEvidence.tests[0].evidence = '已验证，手工跑过';
    writeFileDeep(brokenEvidenceFile, JSON.stringify(brokenEvidence, null, 2));

    // ------------------------------------------------------------------
    // v0.5 切片目录夹具（R7：sdd/slices/<S1-id>/{spec.md,oracle.md,test.md}）
    // ------------------------------------------------------------------
    const sliceRepo = path.join(tmpRoot, 'slice-repo');
    const sliceSdd = path.join(sliceRepo, 'sdd');
    const sliceDir = path.join(sliceSdd, 'slices/S1-chat-recall-window');
    writeFileDeep(path.join(sliceDir, 'spec.md'), FIXTURE_SLICE_SPEC);
    writeFileDeep(path.join(sliceDir, 'oracle.md'), FIXTURE_SLICE_ORACLE);
    writeFileDeep(path.join(sliceDir, 'test.md'), FIXTURE_SLICE_TEST);
    writeFileDeep(path.join(sliceSdd, 'specs/chat/spec.md'), FIXTURE_SLICE_DOMAIN_SPEC);
    writeFileDeep(path.join(sliceSdd, 'index/domains.json'), FIXTURE_SLICE_DOMAINS_JSON);
    writeFileDeep(path.join(sliceSdd, 'index/modules.json'), FIXTURE_SLICE_MODULES_JSON);
    writeFileDeep(path.join(sliceSdd, 'traceability.json'), FIXTURE_SLICE_TRACEABILITY_JSON);
    writeFileDeep(path.join(sliceRepo, 'src/chat/.keep'), '');

    const sliceIdMismatchRoot = path.join(tmpRoot, 'slice-id-mismatch');
    fs.cpSync(sliceRepo, sliceIdMismatchRoot, { recursive: true });
    const mismatchSpecFile = path.join(
      sliceIdMismatchRoot,
      'sdd/slices/S1-chat-recall-window/spec.md',
    );
    writeFileDeep(
      mismatchSpecFile,
      FIXTURE_SLICE_SPEC.replace('- ID: S1-chat-recall-window', '- ID: S1-other-slice'),
    );

    const capNoneRoot = path.join(tmpRoot, 'cap-none');
    fs.cpSync(sliceRepo, capNoneRoot, { recursive: true });
    const capNoneTraceFile = path.join(capNoneRoot, 'sdd/traceability.json');
    const capNoneTrace = readJsonMaybe(capNoneTraceFile);
    capNoneTrace.requirements[0].cap = 'none';
    writeFileDeep(capNoneTraceFile, JSON.stringify(capNoneTrace, null, 2));

    const capUnresolvedRoot = path.join(tmpRoot, 'cap-unresolved');
    fs.cpSync(sliceRepo, capUnresolvedRoot, { recursive: true });
    const capUnresolvedFile = path.join(capUnresolvedRoot, 'sdd/traceability.json');
    const capUnresolved = readJsonMaybe(capUnresolvedFile);
    capUnresolved.requirements[0].cap = 'CAP-CHAT-999';
    writeFileDeep(capUnresolvedFile, JSON.stringify(capUnresolved, null, 2));

    const sliceStructureRoot = path.join(tmpRoot, 'slice-structure');
    fs.cpSync(sliceRepo, sliceStructureRoot, { recursive: true });
    writeFileDeep(
      path.join(sliceStructureRoot, 'sdd/slices/S1-chat-recall-window/oracle.md'),
      FIXTURE_SLICE_ORACLE_BROKEN,
    );
    writeFileDeep(
      path.join(sliceStructureRoot, 'sdd/slices/S1-chat-recall-window/test.md'),
      FIXTURE_SLICE_TEST_BROKEN,
    );

    const sliceNumberingRoot = path.join(tmpRoot, 'slice-numbering');
    fs.cpSync(sliceRepo, sliceNumberingRoot, { recursive: true });
    const numberingSliceDir = path.join(sliceNumberingRoot, 'sdd/slices/S1-chat-recall-window');
    for (const name of ['spec.md', 'oracle.md', 'test.md']) {
      const target = path.join(numberingSliceDir, name);
      writeFileDeep(
        target,
        fs
          .readFileSync(target, 'utf8')
          .split('ACC-CHAT-901')
          .join('ACC-CHAT-001')
          .split('TST-CHAT-901')
          .join('TST-CHAT-001'),
      );
    }
    const numberingTraceFile = path.join(sliceNumberingRoot, 'sdd/traceability.json');
    const numberingTrace = readJsonMaybe(numberingTraceFile);
    numberingTrace.requirements[0].oracles = ['ACC-CHAT-001'];
    numberingTrace.requirements[0].tests = ['TST-CHAT-001'];
    numberingTrace.oracles[0].id = 'ACC-CHAT-001';
    numberingTrace.oracles[0].artifact = 'slices/S1-chat-recall-window/oracle.md#ACC-CHAT-001';
    numberingTrace.tests[0].id = 'TST-CHAT-001';
    numberingTrace.tests[0].acc = 'ACC-CHAT-001';
    writeFileDeep(numberingTraceFile, JSON.stringify(numberingTrace, null, 2));

    // 域规范 Rule 表引用不存在的 ACC（Rule↔ACC 一致性）
    const domainAccRoot = path.join(tmpRoot, 'domain-acc');
    fs.cpSync(sliceRepo, domainAccRoot, { recursive: true });
    writeFileDeep(
      path.join(domainAccRoot, 'sdd/specs/chat/spec.md'),
      FIXTURE_DOMAIN_SPEC_ACC_BROKEN,
    );

    // S2 契约引用 sdd 内未定义的 ACC
    const s2AccRoot = path.join(tmpRoot, 's2-acc');
    fs.cpSync(sliceRepo, s2AccRoot, { recursive: true });
    writeFileDeep(
      path.join(s2AccRoot, 'sdd/contracts/S2-chat-recall.md'),
      FIXTURE_S2_ACC_BROKEN,
    );

    // 域级 ORACLE：ACC 与 spec Acceptance 表不一致
    const domainOracleRoot = path.join(tmpRoot, 'domain-oracle');
    fs.cpSync(sliceRepo, domainOracleRoot, { recursive: true });
    writeFileDeep(path.join(domainOracleRoot, 'sdd/specs/chat/spec.md'), FIXTURE_DOMAIN_SPEC_TABLE);
    writeFileDeep(
      path.join(domainOracleRoot, 'sdd/specs/chat/oracle.md'),
      FIXTURE_DOMAIN_ORACLE_MISMATCH,
    );

    // 域级 TEST：Protects 指向不存在的 ACC
    const domainTestRoot = path.join(tmpRoot, 'domain-test');
    fs.cpSync(sliceRepo, domainTestRoot, { recursive: true });
    writeFileDeep(path.join(domainTestRoot, 'sdd/specs/chat/spec.md'), FIXTURE_DOMAIN_SPEC_TABLE);
    writeFileDeep(
      path.join(domainTestRoot, 'sdd/specs/chat/test.md'),
      FIXTURE_DOMAIN_TEST_BAD_PROTECTS,
    );

    const ledgerRoot = path.join(tmpRoot, 'ledger');
    fs.cpSync(sliceRepo, ledgerRoot, { recursive: true });
    writeFileDeep(
      path.join(ledgerRoot, 'sdd/delivery/chat.md'),
      [
        '# DELIVERY — chat',
        '',
        '## Identity',
        '',
        '- ID: `DELIVERY-CHAT`',
        '- Requirements: `REQ-CHAT-001`',
        '',
        '## Ledger',
        '',
        '| Unit ID | Kind | Stage | Source | Evidence | Closure |',
        '| --- | --- | --- | --- | --- | --- |',
        '| `UNIT-CHAT-001` | feature | sdd | `S1-chat-recall-window` | planned | `open` |',
        '',
        '## Stage and Evidence Rules',
        '',
        '- 低于 delivery 的阶段不得标 done。',
        '',
        '## Closure Rules',
        '',
        '- open 表示证据不足。',
        '',
      ].join('\n'),
    );

    const ledgerBadRoot = path.join(tmpRoot, 'ledger-bad');
    fs.cpSync(ledgerRoot, ledgerBadRoot, { recursive: true });
    writeFileDeep(
      path.join(ledgerBadRoot, 'sdd/delivery/chat.md'),
      [
        '# DELIVERY — chat',
        '',
        '## Identity',
        '',
        '- ID: `DELIVERY-CHAT`',
        '- Requirements: `REQ-CHAT-001`',
        '',
        '## Ledger',
        '',
        '| Unit ID | Kind | Stage | Source | Evidence | Closure |',
        '| --- | --- | --- | --- | --- | --- |',
        '| `UNIT-CHAT-001` | feature | sdd | `S1-chat-recall-window` | planned | `done` |',
        '',
        '## Stage and Evidence Rules',
        '',
        '- 低于 delivery 的阶段不得标 done。',
        '',
        '## Closure Rules',
        '',
        '- open 表示证据不足。',
        '',
      ].join('\n'),
    );

    const plannedRoot = path.join(tmpRoot, 'planned-evidence');
    fs.cpSync(sliceRepo, plannedRoot, { recursive: true });
    const plannedTraceFile = path.join(plannedRoot, 'sdd/traceability.json');
    const plannedTrace = readJsonMaybe(plannedTraceFile);
    plannedTrace.tests[0].evidence = {
      level: 'unverified',
      expected: 'cd app && go test ./api/chat/... -run TestSlice',
      reason: '实现未开始（G4 测试先行设计）',
      owner: 'chat',
    };
    writeFileDeep(plannedTraceFile, JSON.stringify(plannedTrace, null, 2));

    const changeLogRoot = path.join(tmpRoot, 'change-log');
    fs.cpSync(sliceRepo, changeLogRoot, { recursive: true });
    writeFileDeep(
      path.join(changeLogRoot, 'sdd/specs/chat/spec.md'),
      FIXTURE_SLICE_DOMAIN_SPEC + '\n## 变更记录\n\n- 2026-01-01：调整规则。\n',
    );

    // 五件最小集：只有 spec.md、缺 oracle.md/test.md 必须失败
    const missingSupportRoot = path.join(tmpRoot, 'missing-support');
    fs.cpSync(sliceRepo, missingSupportRoot, { recursive: true });
    fs.rmSync(path.join(missingSupportRoot, 'sdd/slices/S1-chat-recall-window/oracle.md'), { force: true });
    fs.rmSync(path.join(missingSupportRoot, 'sdd/slices/S1-chat-recall-window/test.md'), { force: true });

    // retired 模块：代码已删除但登记保留，不得因路径不存在报错
    const retiredRoot = path.join(tmpRoot, 'retired-module');
    fs.cpSync(sliceRepo, retiredRoot, { recursive: true });
    const retiredModulesFile = path.join(retiredRoot, 'sdd/index/modules.json');
    const retiredModules = readJsonMaybe(retiredModulesFile);
    retiredModules[0].status = 'retired';
    retiredModules[0].paths = ['src/retired-gone'];
    writeFileDeep(retiredModulesFile, JSON.stringify(retiredModules, null, 2));

    // S2 章节别名：边界与责任 等价于 变更的边界
    const aliasS2 = path.join(tmpRoot, 'S2-payment-idempotency.md');
    writeFileDeep(aliasS2, FIXTURE_S2_GOOD.replace('变更的边界', '边界与责任'));

    // ORACLE 正文标 unverified 但 Evidence level 写 automated（自相矛盾）
    const oracleContradictRoot = path.join(tmpRoot, 'oracle-contradict');
    fs.cpSync(sliceRepo, oracleContradictRoot, { recursive: true });
    writeFileDeep(
      path.join(oracleContradictRoot, 'sdd/specs/chat/spec.md'),
      FIXTURE_DOMAIN_SPEC_TABLE,
    );
    writeFileDeep(
      path.join(oracleContradictRoot, 'sdd/specs/chat/oracle.md'),
      [
        '# ORACLE — chat 域验收判据',
        '',
        '## Identity',
        '- ID: ORACLE-CHAT',
        '- Spec: sdd/specs/chat/spec.md',
        '- Status: accepted',
        '- Owner: chat',
        '',
        '## Criteria',
        '### ACC-CHAT-101 — 窗口内可撤回',
        '- Passes when: 窗口内撤回成功。',
        '- Fails on: 窗口内被拒绝。',
        '- Where: 撤回接口响应。',
        '- Evidence: 本域用例未覆盖，标 `unverified`。',
        '- Evidence level: automated',
        '- Protects: CAP-CHAT-901',
        '- Negative proof: must — 改错实现必须失败。',
        '',
        '## Coverage Matrix',
        '| CAP ID | ACC ID | TST ID | Evidence | Status |',
        '| --- | --- | --- | --- | --- |',
        '| CAP-CHAT-901 | ACC-CHAT-101 | TST-CHAT-101 | 待补 | gap |',
      ].join('\n'),
    );

    // 域级 TEST 的 Flow 字段非法
    const badFlowFieldRoot = path.join(tmpRoot, 'bad-flow-field');
    fs.cpSync(sliceRepo, badFlowFieldRoot, { recursive: true });
    writeFileDeep(
      path.join(badFlowFieldRoot, 'sdd/specs/chat/spec.md'),
      FIXTURE_DOMAIN_SPEC_TABLE,
    );
    writeFileDeep(
      path.join(badFlowFieldRoot, 'sdd/specs/chat/test.md'),
      FIXTURE_DOMAIN_TEST_BAD_PROTECTS
        .replace(/ACC-CHAT-999/g, 'ACC-CHAT-101')
        .replace('- Protects: ACC-CHAT-101', '- Protects: ACC-CHAT-101\n- Flow: invalid-flow-name'),
    );

    // 已交付（status: done）的 S1 切片仍滞留在 sdd/slices/ 未回流域级并删除
    const doneSliceRoot = path.join(tmpRoot, 'done-slice-lingering');
    fs.cpSync(sliceRepo, doneSliceRoot, { recursive: true });
    writeFileDeep(
      path.join(doneSliceRoot, 'sdd/slices/S1-chat-recall-window/spec.md'),
      FIXTURE_SLICE_SPEC.replace('- 状态：accepted', '- 状态：done'),
    );

    // ------------------------------------------------------------------
    // 用例：10 通过 + 22 失败
    // ------------------------------------------------------------------
    const cases = [
      {
        kind: 'pass',
        name: '通过用例 1：填妥的 S1/S2/领域 SPEC（--contract）全部通过',
        argv: ['--contract', path.join(sdd, 'domains/payment/S1-payment-callback.md'), path.join(sdd, 'domains/payment/S2-payment-idempotency.md'), path.join(sdd, 'domains/payment/spec.md')],
        want: { exit: 0, outIncludes: ['通过：'], errExcludes: ['失败：'] },
      },
      {
        kind: 'pass',
        name: '通过用例 2：完整 sdd 树（规范 + 索引 + 追溯）全部通过（--all）',
        argv: ['--all', sdd],
        want: { exit: 0, outIncludes: ['通过：', '规范文件 3 个', '索引域 1 / 模块 2', '追溯 已校验'] },
      },
      {
        kind: 'pass',
        name: '通过用例 3：--help 输出用法与退出码 0',
        argv: ['--help'],
        want: { exit: 0, outIncludes: ['用法：', '--self-test', '--all <project-sdd-root>'] },
      },
      {
        kind: 'fail',
        name: '失败用例 1：缺必备章节「业务规则」',
        argv: ['--contract', missingRules],
        want: { exit: 1, errIncludes: ['缺少必备章节', '业务规则'] },
      },
      {
        kind: 'fail',
        name: '失败用例 2：accepted 规范带占位符（TBD）',
        argv: ['--contract', placeholderAccepted],
        want: { exit: 1, errIncludes: ['占位符', 'TBD'] },
      },
      {
        kind: 'fail',
        name: '失败用例 3：追溯断链（TST 指向不存在的 ACC）',
        argv: ['--all', path.join(brokenTraceRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['断链', 'ACC-PAY-999'] },
      },
      {
        kind: 'fail',
        name: '失败用例 4：S2 缺追加章节「变更的边界」',
        argv: ['--contract', missingS2Extra],
        want: { exit: 1, errIncludes: ['缺少必备章节', '变更的边界'] },
      },
      {
        kind: 'fail',
        name: '失败用例 5：模块依赖存在循环',
        argv: ['--all', path.join(brokenIndexCycleRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['存在循环', 'payment-core', 'payment-data'] },
      },
      {
        kind: 'fail',
        name: '失败用例 6：证据只有散文（“已验证，手工跑过”）',
        argv: ['--all', path.join(brokenEvidenceRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['证据'] },
      },
      {
        kind: 'fail',
        name: '失败用例 7：同一路径属于两个模块',
        argv: ['--all', path.join(brokenIndexPathRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['只能属于一个模块', 'src/payment'] },
      },
      {
        kind: 'fail',
        name: '失败用例 8：被替代的旧规范仍为 accepted',
        argv: ['--contract', supersedeNew, supersedeOld],
        want: { exit: 1, errIncludes: ['被替代的旧规范', 'S1-payment-callback', 'superseded'] },
      },
      {
        kind: 'pass',
        name: '通过用例 4：v0.5 切片目录（slices/ spec+oracle+test + specs/ 领域规范）全部通过（--all）',
        argv: ['--all', sliceSdd],
        want: { exit: 0, outIncludes: ['通过：'], errExcludes: ['失败：', '切片目录规范 ID'] },
      },
      {
        kind: 'pass',
        name: '通过用例 5：traceability requirement cap: none（R6 降级 REQ→ACC→TST）通过（--all）',
        argv: ['--all', path.join(capNoneRoot, 'sdd')],
        want: { exit: 0, outIncludes: ['通过：'], errExcludes: ['失败：', 'cap'] },
      },
      {
        kind: 'fail',
        name: '失败用例 9：slice spec ID 与目录名不一致',
        argv: ['--all', path.join(sliceIdMismatchRoot, 'sdd')],
        want: {
          exit: 1,
          errIncludes: ['切片目录规范 ID 必须与目录名一致', 'S1-chat-recall-window', 'S1-other-slice'],
        },
      },
      {
        kind: 'fail',
        name: '失败用例 10：oracle.md / test.md 结构缺失（无 ACC-/TST- ID、ID 无 slice 后缀）',
        argv: ['--all', path.join(sliceStructureRoot, 'sdd')],
        want: {
          exit: 1,
          errIncludes: ['oracle.md', 'ACC-', 'test.md', 'TST-', 'slice 后缀'],
        },
      },
      {
        kind: 'fail',
        name: '失败用例 11：traceability 写了不可解析的 cap（CAP-CHAT-999）',
        argv: ['--all', path.join(capUnresolvedRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['断链', 'CAP-CHAT-999', '未在 sdd 内任何规范'] },
      },
      {
        kind: 'pass',
        name: '通过用例 6：交付账本（UNIT 行 stage=sdd/closure=open）通过（--all）',
        argv: ['--all', path.join(ledgerRoot, 'sdd')],
        want: { exit: 0, outIncludes: ['通过：', '交付账本 1 份（已校验）'], errExcludes: ['失败：', '低于 delivery'] },
      },
      {
        kind: 'pass',
        name: '通过用例 7：planned/unverified 证据通过（--all，带告警）',
        argv: ['--all', path.join(plannedRoot, 'sdd')],
        want: { exit: 0, outIncludes: ['通过：'], errExcludes: ['失败：', 'unverified/planned 证据缺少'] },
      },
      {
        kind: 'fail',
        name: '失败用例 12：交付账本在 sdd 阶段标 done',
        argv: ['--all', path.join(ledgerBadRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['低于 delivery 阶段不得标 done', 'UNIT-CHAT-001'] },
      },
      {
        kind: 'fail',
        name: '失败用例 13：切片级 ACC/TST 编号 < 100（R10）',
        argv: ['--all', path.join(sliceNumberingRoot, 'sdd')],
        want: {
          exit: 1,
          errIncludes: ['R10', '编号应从 100 起', 'ACC-CHAT-001', 'TST-CHAT-001'],
        },
      },
      {
        kind: 'fail',
        name: '失败用例 14：域规范 Rule 表引用的 ACC 未在 Acceptance 表定义',
        argv: ['--all', path.join(domainAccRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['Rule 表引用的 ACC', 'ACC-CHAT-999'] },
      },
      {
        kind: 'fail',
        name: '失败用例 15：S2 契约引用的 ACC 在 sdd 内未定义',
        argv: ['--all', path.join(s2AccRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['S2 契约引用的 ACC', 'ACC-CHAT-999', '未能在 sdd 内找到定义'] },
      },
      {
        kind: 'fail',
        name: '失败用例 16：域级 ORACLE 的 ACC 与 spec Acceptance 表不一致',
        argv: ['--all', path.join(domainOracleRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['域级 ORACLE', 'ACC-CHAT-999', '不在 spec Acceptance 表中'] },
      },
      {
        kind: 'fail',
        name: '失败用例 17：域级 TEST 的 Protects 指向不存在的 ACC',
        argv: ['--all', path.join(domainTestRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['Protects', 'ACC-CHAT-999'] },
      },
      {
        kind: 'fail',
        name: '失败用例 18：规范包含变更记录/历史叙述',
        argv: ['--all', path.join(changeLogRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['只记录当前事实', '变更记录'] },
      },
      {
        kind: 'fail',
        name: '失败用例 19：切片只有 spec.md、缺 oracle.md/test.md（五件最小集）',
        argv: ['--all', path.join(missingSupportRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['oracle.md/test.md'] },
      },
      {
        kind: 'pass',
        name: '通过用例 8：模块状态 retired 且路径已删除时通过（--all）',
        argv: ['--all', path.join(retiredRoot, 'sdd')],
        want: { exit: 0, outIncludes: ['通过：'], errExcludes: ['失败：'] },
      },
      {
        kind: 'pass',
        name: '通过用例 9：S2 章节别名「边界与责任」被接受（--contract）',
        argv: ['--contract', aliasS2],
        want: { exit: 0, outIncludes: ['通过：'], errExcludes: ['失败：'] },
      },
      {
        kind: 'fail',
        name: '失败用例 20：ORACLE 正文标 unverified 但 Evidence level 写 automated',
        argv: ['--all', path.join(oracleContradictRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['ACC-CHAT-101', '自相矛盾'] },
      },
      {
        kind: 'fail',
        name: '失败用例 21：域级 TEST 的 Flow 字段非法',
        argv: ['--all', path.join(badFlowFieldRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['TST-CHAT-101', 'Flow 字段非法'] },
      },
      {
        kind: 'fail',
        name: '失败用例 22：已交付（status: done）的 S1 切片滞留在 sdd/slices/ 未回流清理',
        argv: ['--all', path.join(doneSliceRoot, 'sdd')],
        want: { exit: 1, errIncludes: ['S1-chat-recall-window', '状态为 done 却仍滞留在 sdd/slices/'] },
      },
    ];

    // 软链安装（~/.dsh/bin/validate-sdd.mjs）必须真正执行，而不是静默退出
    const symlinkPath = path.join(tmpRoot, 'validate-sdd-link.mjs');
    try {
      fs.symlinkSync(fileURLToPath(import.meta.url), symlinkPath);
      const linked = spawnSync(process.execPath, [symlinkPath, '--help'], { encoding: 'utf8' });
      const actual = { code: linked.status, out: linked.stdout || '', err: linked.stderr || '' };
      record(
        'pass',
        '通过用例 10：通过软链调用时真正执行（--help）',
        evaluateCase(actual, { exit: 0, outIncludes: ['--all'], errExcludes: ['失败：'] }),
        actual,
      );
    } catch (error) {
      record('fail', '通过用例 10：通过软链调用时真正执行（--help）', [error.message], { code: 1, out: '', err: error.message });
    }

    cli.out('\n[self-test] 执行用例：\n');
    for (const testCase of cases) {
      const actual = captureRun(testCase.argv);
      record(testCase.kind, testCase.name, evaluateCase(actual, testCase.want), actual);
    }
  } finally {
    try {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      /* 清理失败不影响自测结论 */
    }
  }

  const passCases = results.filter((item) => item.kind === 'pass');
  const failCases = results.filter((item) => item.kind === 'fail');
  const failed = results.filter((item) => !item.ok);
  const countsOk = passCases.length >= 2 && failCases.length >= 3;
  const allOk = failed.length === 0 && countsOk;

  cli.out(
    `\n[self-test] 用例 ${results.length} 个（通过用例 ${passCases.length} 个 / 失败用例 ${failCases.length} 个），` +
      `${allOk ? '全部符合预期' : failed.length ? `${failed.length} 个不符合预期` : '覆盖数量不足（需 ≥2 通过 + ≥3 失败）'}\n`,
  );
  return allOk;
}

// ============================================================================
// 帮助信息
// ============================================================================

const HELP_TEXT = String.raw`validate-sdd.mjs — SDD v2 规范机器校验器（SDD_METHOD.md §10；v0.5 切片目录约定）

用法：
  node validate-sdd.mjs --all <project-sdd-root>
  node validate-sdd.mjs --contract <file...>
  node validate-sdd.mjs --self-test
  node validate-sdd.mjs --help

模式：
  --all <root>       校验 <root> 下全部规范文件，并校验 <root>/index/domains.json、
                     <root>/index/modules.json 与 <root>/traceability.json（存在时）。
  --contract <f...>  只校验给定规范文件；同目录内 supersede 关系目标会被读取用于关系校验。
  --self-test        在系统临时目录生成通过/失败夹具，验证校验器自身；全部符合预期退出 0。
  --help             打印本帮助。
  --no-commit-check  关闭 commit 解析（默认在 git 工作树内用 git rev-parse 校验 commit 可解析）。

--all 扫描范围（v0.5 切片目录约定，R7）：
  sdd/slices/<S1-id>/spec.md       切片规范：完整契约校验；身份 ID 必须等于目录名 <S1-id>
  sdd/slices/<S1-id>/oracle.md     判据（非契约）：非空、含 ACC-* 判据 ID、身份 ID 为
                                   ORACLE-<DOMAIN>-<slice>、无占位符
  sdd/slices/<S1-id>/test.md       测试（非契约）：非空、含 TST-* 测试 ID、身份 ID 为
                                   TESTPLAN-<DOMAIN>-<slice>、无占位符
  sdd/specs/<domain>/spec.md       领域规范：完整契约校验
  sdd/contracts/*.md               S1/S2 契约：完整契约校验
  sdd/delivery/<domain>.md         领域级交付账本：校验章节/UNIT 行/stage/closure；不得放进切片目录
  其他位置递归发现的 S1-<slug>.md / S2-<slug>.md / spec.md 仍按契约校验（兼容旧布局）。
  <slice> = 切片目录名去掉 S1- 前缀；ORACLE/TESTPLAN ID 与目录名比较容忍大小写与 -/_ 差异。
  R10 切片编号：slices/ 下 spec.md / oracle.md / test.md 内的 ACC-/TST- 数字后缀必须 ≥ 100
  （如 ACC-ADMIN-101）；域规范 sdd/specs/<domain>/spec.md 与 S2 契约不受此规则影响。
  一致性检查：域规范 sdd/specs/<domain>/spec.md 的 Rules 表 ACC 必须与 Acceptance 表双向一致
  （Rule 引用的 ACC 必须在 Acceptance 定义；Acceptance 的 ACC 至少被一条 Rule 引用）；
  S2 契约（sdd/contracts/S2-*.md）中出现的 ACC 必须在 sdd 内 spec.md / oracle.md 中有定义。
  域级 L3 检查：sdd/specs/<domain>/oracle.md 存在时校验 Identity（ORACLE-<DOMAIN>）、
  Criteria 每条 ### ACC-* 的七字段、Evidence level ∈ automated|manual|unverified、
  Coverage Matrix，且 ACC 集合必须与 spec.md Acceptance 表一致（多/少都报错）；
  test.md 存在时校验 Identity（TESTPLAN-<DOMAIN>）、Cases（### TST-*）与 Protects 指向
  存在的 ACC、Coverage，且 oracle Coverage 引用的 TST 必须在 test.md 中存在。

退出码：
  0  全部通过
  1  存在校验失败或用法错误
失败逐条输出 <path>: <reason>，可带行号时附「（第 N 行）」。

规范文件（S1/S2/领域 SPEC）章节：
  必备（标题中英均可，括号内容忽略）：
    身份 Identity / 业务目标与背景 Goal, Background / 业务术语 Terms /
    业务规则 Rules / 输入与输出 Inputs, Outputs / 不变量 Invariants /
    范围 Scope / 验收 Acceptance / 验证 Verification / 假设 Assumptions
  S2 追加：
    变更的边界 Change Boundary / 决策 Decisions /
    数据、安全与外部效应 Data, Security and External Effects /
    并发与恢复 Concurrency and Recovery /
    迁移、发布与回滚 Migration, Release and Rollback
  身份段字段：ID、层级（Tier）、状态（Status）、Owner、干预（Intervention，JSON 对象，
    如 {"type":"none","status":"not-needed"}）；状态 ∈ draft|accepted|executing|blocked|done|superseded。
  其他规则：文件名必须为 S1-<slug>.md / S2-<slug>.md / spec.md；S1/S2 的 ID 必须等于文件名主干；
    规则、验收、验证段非空；accepted 时禁止占位符（_提示文字_、<DOMAIN> 尖括号占位、
    TBD、TODO、待定、空列表项/空表格行）
    且每个必备章节须有实质内容；同一目录内 supersede 关系唯一，被替代旧规范必须为 superseded。

索引 schema（sdd/index/domains.json、sdd/index/modules.json）：
  domains.json: [{ "id","label","owner","role","status","purpose" }]
    role ∈ business-domain|supporting-baseline|supporting-capability；status ∈ current|draft|retired
  modules.json: [{ "id","label","owner","role","status","purpose",
                   "paths":[...], "source_contracts":[...], "projection_contracts":[...],
                   "depends_on":[模块 id...], "domain":"可选领域 id" }]
    paths 相对仓库根（<root>；当 <root> 名为 sdd 时也尝试其上一级）必须存在；
    source_contracts / projection_contracts 必须分离且不得重叠；
    depends_on 必须可解析且无环；同一路径只能属于一个模块。

追溯 schema（sdd/traceability.json，可选）：
  { "requirements":[{"id":"REQ-...","owner":"...","cap":"CAP-... 或 none（可省略）",
                     "oracles":["ACC-..."],"tests":["TST-..."]}],
    "oracles":[{"id":"ACC-...","artifact":"<判据文件>#<锚点>"}],
    "tests":[{"id":"TST-...","acc":"ACC-...",
              "evidence":{"command":"...","result":"...","exit_code":0}}] }
  双向校验：每个 REQ ≥1 ACC、每个 ACC ≥1 TST、每个 TST 指回存在的 ACC；孤儿与断链均失败。
  cap 可省略或写 none（R6：无 PRD/能力拆分时只校验 REQ→ACC→TST）；写了真实 CAP-* 时，
  必须能在 sdd 内任意 .md（切片规范/PRD 的 CAP 登记表等）中检索到该 ID，否则判断链。
  证据可以是 {command,result|exit_code}、{commit:"<7-40 位 sha>"} 或等价的命令行字符串；
  “已验证/手工跑过”这类纯散文证据判失败；commit 在 git 工作树内会解析，非 git 目录只校验格式。

示例：
  node bin/validate-sdd.mjs --all sdd
  node bin/validate-sdd.mjs --contract docs/contracts/S1-wallet-freeze.md
  node bin/validate-sdd.mjs --self-test

已知限制：
  - 只校验结构与可解析证据，不判断验收判据的语义质量、accepted 的真实性。
  - 账本校验只守结构/阶段/closure（低于 delivery 不得 done）；证据语义仍需人审；
    v0.5 仅检查 DELIVERY 不得放进切片目录。
  - oracle.md / test.md 只做基本结构检查（非空、ID/ACC/TST、无占位符），
    不校验 ACC/TST 字段完整性与 ACC↔TST 一一映射。
  - CAP 可解析性用文本检索（sdd 内任意 .md 中出现该 CAP ID 即视为已登记），
    不校验登记表语义与 CAP 唯一归属。
  - 空表格行只能识别字面空行；仅保留表头、没有数据行的表格不会被判为占位符。
  - 章节标题匹配容忍中英写法与括号注释，但要求二级标题（##），不支持 ### 或其它层级。
`;

// ============================================================================
// 自测夹具（通过/失败）
// ============================================================================

const FIXTURE_S1_GOOD = `# S1 支付回调幂等

## 身份

- ID: S1-payment-callback
- 层级：S1
- Domain: payment
- Owner: payment-domain
- 状态：accepted
- 干预：{"type":"none","status":"not-needed"}

## 业务目标与背景

重复回调只入账一次，避免重复扣款。

## 业务术语

| 术语 ID | 名称 | 定义 | Owner |
| --- | --- | --- | --- |
| TERM-PAY-001 | 支付回调 | 渠道通知支付结果 | payment-domain |

## 业务规则

1. 同一渠道流水号的回调只处理一次，重复回调返回成功但不重复入账。

## 输入与输出

| 场景 | 输入 | 期望输出 | 错误输出 |
| --- | --- | --- | --- |
| 首次回调 | trade_no=T1 | 200 OK 并新增一条入账 | 无 |
| 重复回调 | trade_no=T1 | 200 OK 且不重复入账 | 无 |

样例（至少一个，用具体值）：

~~~text
输入：trade_no=T1
输出：200 OK
~~~

## 不变量

- 同一 trade_no 只产生一条入账记录。

## 范围

- 覆盖：支付回调幂等。
- 不覆盖：退款回调，由 REQ-PAY-002 决定。

## 验收（可判定通过/失败，来自业务规则与输入输出）

1. 同一 trade_no 连续回调两次，入账记录数必须为 1。

## 验证

- 命令或证据来源：npm test -- payment-callback
- 期望结果：exit code 0，2 个用例通过。

## 假设与检查点

| 假设 / 暂缓的决定 | 为什么本切片可以继续 | 检查点或升级触发 |
| --- | --- | --- |
| 渠道回调不会乱序 | 已按乱序设计幂等 | 渠道协议变更时复核 |

## 直接读取的证据

- 项目规则 / Domain 元数据：AGENTS.md
- 契约、数据、行为或验收材料：docs/contracts
`;

const FIXTURE_S2_GOOD = `# S2 支付回调幂等边界规范

## 身份

- ID: S2-payment-idempotency
- 层级：S2
- 状态：accepted
- 可问责 Owner: payment-domain
- 主 Domain: payment
- 受影响 Domain / Owner: order-domain（只读消费方）
- 干预：{"type":"none","status":"not-needed"}

## 业务目标与背景

跨支付与订单两个 Owner 保证重复回调只入账一次。

## 业务术语

| 术语 ID | 名称 | 定义 | Owner |
| --- | --- | --- | --- |
| TERM-PAY-001 | 支付回调 | 渠道通知支付结果 | payment-domain |
| TERM-PAY-002 | 幂等键 | 渠道流水号与业务订单号 | payment-domain |

## 业务规则

1. 同一幂等键的回调只处理一次，跨 Owner 视角入账记录唯一。

## 输入与输出

| 场景 | 输入 | 期望输出 | 错误输出 |
| --- | --- | --- | --- |
| 首次回调 | trade_no=T1 | 200 OK 并写入入账 | 无 |
| 重复回调 | trade_no=T1 | 200 OK 且不重复入账 | 无 |

样例（至少一个，用具体值）：

~~~text
输入：trade_no=T1
输出：200 OK
~~~

## 不变量

- 同一幂等键在任意并发下只产生一条入账记录。

## 范围

- 覆盖：支付回调跨 Domain 幂等与入账。
- 不覆盖：退款链路，由 REQ-PAY-003 决定。

## 变更的边界

| 边界 / Owner | 当前行为或契约 | 接受的变化 | 兼容或回退影响 |
| --- | --- | --- | --- |
| payment / payment-domain | 回调无幂等键 | 增加幂等键并建唯一索引 | 旧渠道仍只处理一次 |
| order / order-domain | 只按订单号去重 | 增加幂等键关联 | 回退时保留订单号去重 |

## 决策

- 采用渠道流水号与业务订单号联合幂等键；理由是单一流水号在渠道重发时不可靠。

## 数据、安全与外部效应

- 新增唯一索引 uk_trade_no；回调签名校验失败返回 403，且不落库。

## 并发与恢复

- 并发回调由唯一索引冲突退化为重复处理；失败重试上限 3 次后进入人工队列。

## 迁移、发布与回滚

- 迁移：在线新增唯一索引；发布：先发 payment 再发 order；回滚：删除索引并恢复旧逻辑。

## 验收（可判定通过/失败，来自业务规则与输入输出）

1. 并发两次同一 trade_no 回调，入账记录数必须为 1。

## 验证证据

- 命令、oracle、运行时或发布证据：npm test -- payment-idempotency
- 期望结果：exit code 0，集成用例全部通过。

## 假设与未决决策

| 事项 | Owner / 权威 | 检查点或升级触发 |
| --- | --- | --- |
| 渠道乱序重发 | payment-domain | 渠道协议变更时复核 |
`;

const FIXTURE_SPEC_GOOD = `# 领域规范：payment

## 身份

- ID: SPEC-payment
- 层级：L2 SPEC
- 状态：accepted
- Owner: payment-domain
- 干预：{"type":"none","status":"not-needed"}

## 业务目标与背景

支付领域当前必须成立的行为：回调幂等、入账唯一。

## 业务术语

| 术语 ID | 名称 | 定义 | Owner |
| --- | --- | --- | --- |
| TERM-PAY-001 | 支付回调 | 渠道通知支付结果 | payment-domain |

## 业务规则

1. 同一幂等键的回调只处理一次。

## 输入与输出

| 场景 | 输入 | 期望输出 | 错误输出 |
| --- | --- | --- | --- |
| 首次回调 | trade_no=T1 | 200 OK 并写入入账 | 无 |

样例（至少一个，用具体值）：

~~~text
输入：trade_no=T1
输出：200 OK
~~~

## 不变量

- 同一幂等键只产生一条入账记录。

## 范围

- 覆盖：支付回调幂等。
- 不覆盖：退款。

## 验收（可判定通过/失败）

1. 同一 trade_no 连续回调两次，入账记录数必须为 1。

## 验证

- 命令或证据来源：npm test -- payment
- 期望结果：exit code 0。

## 假设

- 渠道回调允许重复但不允许乱序重放。
`;

const FIXTURE_DOMAINS_JSON = `${JSON.stringify(
  [
    {
      id: 'payment',
      label: '支付',
      owner: 'payment-domain',
      role: 'business-domain',
      status: 'current',
      purpose: '支付业务不变量与对外契约',
    },
  ],
  null,
  2,
)}
`;

const FIXTURE_MODULES_JSON = `${JSON.stringify(
  [
    {
      id: 'payment-core',
      label: '支付核心',
      owner: 'payment-domain',
      role: 'supporting-capability',
      status: 'current',
      purpose: '承载支付回调与幂等逻辑',
      domain: 'payment',
      paths: ['src/payment'],
      source_contracts: ['sdd/domains/payment/spec.md'],
      projection_contracts: ['generated/payment_api.ts'],
      depends_on: ['payment-data'],
    },
    {
      id: 'payment-data',
      label: '支付数据',
      owner: 'payment-domain',
      role: 'supporting-capability',
      status: 'current',
      purpose: '支付数据访问与唯一索引',
      domain: 'payment',
      paths: ['src/payment/data'],
      source_contracts: [],
      projection_contracts: [],
      depends_on: [],
    },
  ],
  null,
  2,
)}
`;

const FIXTURE_TRACEABILITY_JSON = `${JSON.stringify(
  {
    requirements: [
      {
        id: 'REQ-PAY-001',
        owner: 'payment-domain',
        oracles: ['ACC-PAY-001'],
        tests: ['TST-PAY-001'],
      },
    ],
    oracles: [
      {
        id: 'ACC-PAY-001',
        artifact: 'domains/payment/S1-payment-callback.md#验收',
      },
    ],
    tests: [
      {
        id: 'TST-PAY-001',
        acc: 'ACC-PAY-001',
        evidence: {
          command: 'npm test -- payment-callback',
          result: 'PASS 2/2',
          exit_code: 0,
        },
      },
    ],
  },
  null,
  2,
)}
`;

// ----------------------------------------------------------------------------
// v0.5 切片目录夹具（R7：sdd/slices/<S1-id>/{spec.md,oracle.md,test.md}）
// ----------------------------------------------------------------------------

/** 由完整 S1 夹具改写：ID=目录名、Domain=chat、登记 CAP-CHAT-901。 */
const FIXTURE_SLICE_SPEC = FIXTURE_S1_GOOD.split('S1-payment-callback')
  .join('S1-chat-recall-window')
  .split('payment-domain')
  .join('chat')
  .split('payment')
  .join('chat')
  .replace(
    '1. 同一渠道流水号的回调只处理一次，重复回调返回成功但不重复入账。',
    '1. CAP 登记：CAP-CHAT-901（撤回窗口）；同一渠道流水号的回调只处理一次，重复回调返回成功但不重复入账。',
  );

/** 领域规范夹具（sdd/specs/chat/spec.md）。 */
const FIXTURE_SLICE_DOMAIN_SPEC = FIXTURE_SPEC_GOOD.split('SPEC-payment')
  .join('SPEC-chat')
  .split('payment-domain')
  .join('chat')
  .split('payment')
  .join('chat');

const FIXTURE_SLICE_ORACLE = `# ORACLE — chat 撤回时限

## Identity

- ID: ORACLE-CHAT-RECALL-WINDOW
- Spec: S1-chat-recall-window
- Status / 状态: draft
- Owner: chat

## Criteria

### ACC-CHAT-901 — 窗口内可撤回

- Passes when: sentAt=10:00:00Z 且 10:04:59Z 撤回，消息状态变为 recalled。
- Fails on: 窗口内被拒绝；非发送者可撤回。
- Where: 撤回接口响应与消息状态查询。
- Evidence: npm test -- chat-recall 退出码 0；TST-CHAT-901。
- Evidence level: automated
- Protects: REQ-INBOX-902
- Negative proof: should — 把时限常量改回 2 分钟，该判据必须失败。

## Coverage Matrix

| REQ ID | CAP ID | ACC ID | TST ID | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| REQ-INBOX-902 | none | ACC-CHAT-901 | TST-CHAT-901 | npm test 退出码 0 | covered |
`;

const FIXTURE_SLICE_TEST = `# TEST_PLAN — chat 撤回时限

## Identity

- ID: TESTPLAN-CHAT-RECALL-WINDOW
- Oracle: ORACLE-CHAT-RECALL-WINDOW
- Status / 状态: draft
- Owner: chat

## Cases

### TST-CHAT-901 — 4:59 可撤回

- Protects: ACC-CHAT-901
- Preconditions: sentAt=10:00:00Z，发送者 U-1。
- Observable checks: 撤回成功且消息状态为 recalled。
- Boundary cases: 5:00 边界拒绝。
- Evidence layer: Unit
- Evidence level: automated
- Assertion source: spec
- Verification: npm test -- chat-recall 退出码 0
`;

/** 结构缺失夹具：有 ID 但没有 slice 后缀、也没有 ACC/TST。 */
const FIXTURE_SLICE_ORACLE_BROKEN = `# ORACLE

## Identity

- ID: ORACLE-CHAT

## Criteria

无判据。
`;

const FIXTURE_SLICE_TEST_BROKEN = `# TEST_PLAN

## Identity

- ID: TESTPLAN-CHAT

## Cases

无测试。
`;

const FIXTURE_SLICE_DOMAINS_JSON = `${JSON.stringify(
  [
    {
      id: 'chat',
      label: '聊天',
      owner: 'chat',
      role: 'business-domain',
      status: 'current',
      purpose: '聊天消息撤回窗口与消息状态',
    },
  ],
  null,
  2,
)}
`;

const FIXTURE_SLICE_MODULES_JSON = `${JSON.stringify(
  [
    {
      id: 'chat-core',
      label: '聊天核心',
      owner: 'chat',
      role: 'supporting-capability',
      status: 'current',
      purpose: '承载消息撤回与状态变更',
      domain: 'chat',
      paths: ['src/chat'],
      source_contracts: ['sdd/specs/chat/spec.md'],
      projection_contracts: ['generated/chat_api.ts'],
      depends_on: [],
    },
  ],
  null,
  2,
)}
`;

const FIXTURE_SLICE_TRACEABILITY_JSON = `${JSON.stringify(
  {
    requirements: [
      {
        id: 'REQ-INBOX-902',
        owner: 'chat',
        cap: 'CAP-CHAT-901',
        oracles: ['ACC-CHAT-901'],
        tests: ['TST-CHAT-901'],
      },
    ],
    oracles: [
      {
        id: 'ACC-CHAT-901',
        artifact: 'slices/S1-chat-recall-window/oracle.md#ACC-CHAT-901',
      },
    ],
    tests: [
      {
        id: 'TST-CHAT-901',
        acc: 'ACC-CHAT-901',
        evidence: {
          command: 'npm test -- chat-recall',
          result: 'PASS 1/1',
          exit_code: 0,
        },
      },
    ],
  },
  null,
  2,
)}
`;

/** 域规范夹具：Rules 表引用 ACC-CHAT-999（Acceptance 只有 ACC-CHAT-101）。 */
const FIXTURE_DOMAIN_SPEC_ACC_BROKEN = FIXTURE_SLICE_DOMAIN_SPEC.replace(
  '## 业务规则\n\n1. 同一幂等键的回调只处理一次。',
  [
    '## 业务规则',
    '',
    '| Rule ID | CAP | Rule | 例外 / 优先级 | ACC |',
    '| --- | --- | --- | --- | --- |',
    '| R-1 | `CAP-CHAT-901` | 同一幂等键的回调只处理一次 | 无 | `ACC-CHAT-999` |',
  ].join('\n'),
).replace(
  '## 验收（可判定通过/失败）\n\n1. 同一 trade_no 连续回调两次，入账记录数必须为 1。',
  [
    '## 验收（可判定通过/失败）',
    '',
    '| Rule ID | ACC ID | 可判定结论 |',
    '| --- | --- | --- |',
    '| R-1 | `ACC-CHAT-101` | 同一 trade_no 连续回调两次，入账记录数必须为 1 |',
  ].join('\n'),
);

/** S2 契约夹具：引用 sdd 内未定义的 ACC-CHAT-999。 */
const FIXTURE_S2_ACC_BROKEN = FIXTURE_S2_GOOD.split('S2-payment-idempotency')
  .join('S2-chat-recall')
  .split('payment-domain')
  .join('chat')
  .split('order-domain')
  .join('chat')
  .split('payment')
  .join('chat')
  .replace(
    '1. 并发两次同一 trade_no 回调，入账记录数必须为 1。',
    '1. 并发两次同一 trade_no 回调，入账记录数必须为 1。\n2. 跨域判据引用 ACC-CHAT-999。',
  );

/** 域规范夹具：Rules/Acceptance 均为表格，ACC 集合一致（ACC-CHAT-101）。 */
const FIXTURE_DOMAIN_SPEC_TABLE = FIXTURE_SLICE_DOMAIN_SPEC.replace(
  '## 业务规则\n\n1. 同一幂等键的回调只处理一次。',
  [
    '## 业务规则',
    '',
    '| Rule ID | CAP | Rule | 例外 / 优先级 | ACC |',
    '| --- | --- | --- | --- | --- |',
    '| R-1 | CAP-CHAT-901 | 同一幂等键的回调只处理一次 | 无 | ACC-CHAT-101 |',
  ].join('\n'),
).replace(
  '## 验收（可判定通过/失败）\n\n1. 同一 trade_no 连续回调两次，入账记录数必须为 1。',
  [
    '## 验收（可判定通过/失败）',
    '',
    '| Rule ID | ACC ID | 可判定结论 |',
    '| --- | --- | --- |',
    '| R-1 | ACC-CHAT-101 | 同一 trade_no 连续回调两次，入账记录数必须为 1 |',
  ].join('\n'),
);

/** 域级 ORACLE 夹具：结构完整，但多出 spec Acceptance 表没有的 ACC-CHAT-999。 */
const FIXTURE_DOMAIN_ORACLE_MISMATCH = `# ORACLE — chat 域验收判据

## Identity

- ID: ORACLE-CHAT
- Spec: sdd/specs/chat/spec.md
- Status: draft
- Owner: chat

## Criteria

### ACC-CHAT-101 — 窗口内可撤回

- Passes when: 窗口内撤回成功。
- Fails on: 窗口内被拒绝。
- Where: 撤回接口响应。
- Evidence: 待实现：npm test -- chat-recall。
- Evidence level: unverified
- Protects: CAP-CHAT-901
- Negative proof: should — 改错实现必须失败。

### ACC-CHAT-999 — spec Acceptance 表不存在的判据

- Passes when: 示例条件成立。
- Fails on: 示例条件不成立。
- Where: 示例观察面。
- Evidence: 待实现。
- Evidence level: unverified
- Protects: CAP-CHAT-901
- Negative proof: should — 示例负向证明。

## Coverage Matrix

| CAP ID | ACC ID | TST ID | Evidence | Status |
| --- | --- | --- | --- | --- |
| CAP-CHAT-901 | ACC-CHAT-101 | TST-CHAT-101 | 待实现 | gap |
| CAP-CHAT-901 | ACC-CHAT-999 | TST-CHAT-999 | 待实现 | gap |
`;

/** 域级 TEST 夹具：结构完整，但 TST 的 Protects 指向不存在的 ACC-CHAT-999。 */
const FIXTURE_DOMAIN_TEST_BAD_PROTECTS = `# TEST_PLAN — chat 域（域级验收测试）

## Identity

- ID: TESTPLAN-CHAT
- Oracle: ORACLE-CHAT
- Status: draft
- Owner: chat

## Cases

### TST-CHAT-101 — 窗口内可撤回

- Protects: ACC-CHAT-999
- Preconditions: sentAt=10:00:00Z。
- Observable checks: 撤回成功且消息状态为 recalled。
- Boundary cases: 5:00 边界拒绝。
- Evidence layer: Integration
- Assertion source: spec
- Verification: npm test -- chat-recall

## Coverage and Gaps

| ACC ID | TST ID | Status | 缺口说明 |
| --- | --- | --- | --- |
| ACC-CHAT-999 | TST-CHAT-101 | gap | 待实现 |
`;

// ============================================================================
// 入口
// ============================================================================

/**
 * 判断当前文件是否作为主入口执行。
 *
 * 安装器会把本文件软链到 ~/.dsh/bin/；软链下 argv[1] 是软链路径，而 import.meta.url 是真实路径，
 * 直接比较会让脚本静默退出（退出码 0、无输出），门禁看起来通过了却没跑。这里统一比较 realpath。
 * @returns {boolean} 是否应执行 CLI
 */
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

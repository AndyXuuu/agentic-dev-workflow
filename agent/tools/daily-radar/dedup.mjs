/**
 * Normalization, cross-day deduplication, and relevance scoring for daily-radar.
 */

import fs from 'node:fs';
import path from 'node:path';

const AI_CODING_PATTERNS = [
  /\b(agent|agents|agentic|llm|llms|claude|codex|cursor|windsurf|copilot|gemini|openai|anthropic|deepseek|qwen|mcp|rag|eval|evals|benchmark|prompt|vllm|ollama|llama\.cpp|sandbox|coding|devtools|cli|ide|sdk|inference|fine-?tun|context window|subagent|worktree|token)\b/i,
  /(智能体|大模型|模型|推理|代码生成|编程工具|提示词|上下文)/,
];

const INDIE_DEMAND_PATTERNS = [
  /\b(ask hn|show hn|side ?project|saas|indie|mrr|arr|paying customers|monetiz|pricing|looking for|alternative to|wish there was|why is there no|frustrat|pain point|self-?hosted|micro-?saas|solo founder|launch|bootstrapp|workflow|automat|open-?source alternative)\b/i,
  /(独立开发|副业|出海|变现|痛点|求推荐|有没有.*工具|替代|自建|开源替代|收费|订阅|吐槽|难用)/,
];

const LOW_SIGNAL_PATTERNS = [
  /\b(hiring|who is hiring|who wants to be hired|freelancer\?)\b/i,
];

const HEAVY_THEORY_PATTERNS = [
  /\b(arxiv|theorem|proof|formal verification|cuda kernel|triton kernel|nki|trainium|slurm|b-rep|paper-surface|fp4|fp8|quantization math|compiler backend|llvm pass|category theory|type theory|diffusion math|ablation study)\b/i,
];

const APP_LAYER_PATTERNS = [
  /\b(app|saas|dashboard|workflow|extension|plugin|mobile|ios|android|web app|template|starter|boilerplate|stripe|paddle|revenue|mrr|pricing|growth|seo|landing page|chatbot|automation|notion|telegram|slack|shopify|wordpress|cli tool|open-source alternative|self-hosted)\b/i,
  /(应用|工具|插件|效率|变现|增长|出海|开源替代|小程序|移动端|网页|全栈|工作流|自动化)/,
];

/**
 * Normalize a URL for deduplication (strip tracking query parameters, hash, www, trailing slash).
 * @param {string} rawUrl
 */
export function normalizeUrl(rawUrl) {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    u.hostname = u.hostname.replace(/^www\./, '').toLowerCase();
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|ref$|source$|fbclid$|gclid$)/i.test(key)) {
        u.searchParams.delete(key);
      }
    }
    const cleanPath = u.pathname.replace(/\/+$/, '') || '/';
    u.pathname = cleanPath;
    return u.toString();
  } catch {
    return String(rawUrl).trim().toLowerCase();
  }
}

/**
 * Derive canonical deduplication keys for an item (both id and normalized URL).
 * @param {object} item
 */
export function dedupKeys(item) {
  const keys = [];
  if (item.id) keys.push(`id:${String(item.id).toLowerCase()}`);
  const norm = normalizeUrl(item.url);
  if (norm) keys.push(`url:${norm}`);
  return keys;
}

/**
 * Load persistent seen-items state from disk, pruning entries older than retentionDays.
 * @param {string} statePath
 * @param {number} [retentionDays]
 */
export function loadState(statePath, retentionDays = 30) {
  if (!fs.existsSync(statePath)) {
    return { version: 1, seen: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    const cutoff = Date.now() - retentionDays * 86400 * 1000;
    const seen = {};
    for (const [k, v] of Object.entries(parsed.seen ?? {})) {
      const ts = Date.parse(v?.seenAt ?? '');
      if (!Number.isNaN(ts) && ts >= cutoff) {
        seen[k] = v;
      }
    }
    return { version: 1, seen };
  } catch {
    return { version: 1, seen: {} };
  }
}

/**
 * Persist seen-items state atomically.
 * @param {string} statePath
 * @param {{ version: number, seen: Record<string, object> }} state
 */
export function saveState(statePath, state) {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  const tmp = `${statePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, statePath);
}

/**
 * Mark a list of items as seen in state.
 * @param {{ version: number, seen: Record<string, object> }} state
 * @param {Array<object>} items
 * @param {string} dateStr
 */
export function markItemsSeen(state, items, dateStr) {
  const seenAt = new Date().toISOString();
  for (const item of items) {
    if (item.skipHistoryDedup) continue;
    for (const k of dedupKeys(item)) {
      state.seen[k] = { title: item.title.slice(0, 120), date: dateStr, seenAt };
    }
  }
  return state;
}

/**
 * Compute engagement + track-relevance score and refined bucket for a fetched item.
 * @param {object} item
 */
function scoreItem(item) {
  const hay = `${item.title} ${item.summary || ''}`;
  if (LOW_SIGNAL_PATTERNS.some((re) => re.test(hay))) {
    return { score: -100, track: item.bucket };
  }

  let score = 10;
  const m = item.metrics || {};
  if (m.points) score += Math.min(45, Math.log2(m.points + 1) * 6);
  if (m.comments) score += Math.min(25, Math.log2(m.comments + 1) * 4);
  if (m.stars) score += Math.min(45, Math.log2(m.stars + 1) * 5.5);
  if (m.bids) score += Math.min(42, Math.log2(m.bids + 1) * 4.5);
  if (m.mrrUsd) score += Math.min(35, Math.log2(m.mrrUsd + 1) * 2.2);
  if (typeof m.growthPct === 'number' && m.growthPct > 0) score += Math.min(35, Math.log2(m.growthPct + 1) * 4.5);
  if (m.rank) score += Math.max(5, 30 - m.rank);

  let aiHits = 0;
  for (const re of AI_CODING_PATTERNS) {
    if (re.test(hay)) aiHits += 1;
  }
  let demandHits = 0;
  for (const re of INDIE_DEMAND_PATTERNS) {
    if (re.test(hay)) demandHits += 1;
  }
  let appHits = 0;
  for (const re of APP_LAYER_PATTERNS) {
    if (re.test(hay)) appHits += 1;
  }
  let theoryHits = 0;
  for (const re of HEAVY_THEORY_PATTERNS) {
    if (re.test(hay)) theoryHits += 1;
  }

  score += aiHits * 12 + demandHits * 14 + appHits * 10 - theoryHits * 28;

  // Slightly boost recent items (< 36h)
  if (item.publishedAt) {
    const ageHours = (Date.now() - Date.parse(item.publishedAt)) / 3600_000;
    if (ageHours >= 0 && ageHours <= 36) score += 8;
    else if (ageHours > 96) score -= 12;
  }

  let track = item.bucket;
  if (item.bucket !== 'employer-tasks' && item.bucket !== 'app-rankings') {
    if (aiHits > 0 && demandHits === 0) track = 'ai-coding';
    else if (demandHits > 0 && item.bucket !== 'ai-coding') track = 'indie-demand';
  }

  return { score: Math.round(score * 10) / 10, track };
}

/**
 * Deduplicate within current run and against historical state, then select a balanced candidate set.
 * @param {Array<object>} rawItems
 * @param {{ seen: Record<string, object> }} state
 * @param {{ dedup?: boolean, maxCandidates?: number }} [opts]
 */
export function filterAndRank(rawItems, state, opts = {}) {
  const useDedup = opts.dedup !== false;
  const maxCandidates = opts.maxCandidates ?? 70;
  const localSeen = new Set();

  let skippedHistory = 0;
  let skippedDuplicate = 0;
  const unique = [];

  for (const item of rawItems) {
    const keys = dedupKeys(item);
    if (keys.some((k) => localSeen.has(k))) {
      skippedDuplicate += 1;
      continue;
    }
    if (useDedup && !item.skipHistoryDedup && keys.some((k) => Boolean(state.seen[k]))) {
      skippedHistory += 1;
      continue;
    }
    for (const k of keys) localSeen.add(k);

    const { score, track } = scoreItem(item);
    if (score < 0) continue;
    unique.push({ ...item, score, track });
  }

  // Balance quotas across the five core tracks (including mobile & web app leaderboards)
  const byTrack = {
    'ai-coding': [],
    'app-rankings': [],
    'indie-demand': [],
    'employer-tasks': [],
    engineering: [],
  };
  for (const item of unique) {
    const bucket = byTrack[item.track] ? item.track : 'engineering';
    byTrack[bucket].push(item);
  }
  for (const arr of Object.values(byTrack)) {
    arr.sort((a, b) => b.score - a.score);
  }

  // Ensure app-rankings covers both Web/TrustMRR and iOS categories evenly
  const rankings = byTrack['app-rankings'];
  const balancedRankings = [];
  const perRankSrc = new Map();
  for (const item of rankings) {
    const c = perRankSrc.get(item.sourceId) ?? 0;
    const cap = item.sourceId.startsWith('trustmrr') ? 10 : 6;
    if (c < cap) {
      perRankSrc.set(item.sourceId, c + 1);
      balancedRankings.push(item);
    }
  }
  byTrack['app-rankings'] = balancedRankings;

  const quotas = {
    'ai-coding': Math.ceil(maxCandidates * 0.18),
    'app-rankings': Math.ceil(maxCandidates * 0.3),
    'indie-demand': Math.ceil(maxCandidates * 0.2),
    'employer-tasks': Math.ceil(maxCandidates * 0.22),
    engineering: Math.ceil(maxCandidates * 0.12),
  };

  const picked = [];
  const pickedIds = new Set();
  for (const [track, limit] of Object.entries(quotas)) {
    for (const item of byTrack[track].slice(0, limit)) {
      if (!pickedIds.has(item.id)) {
        pickedIds.add(item.id);
        picked.push(item);
      }
    }
  }

  // Fill any remaining slots with highest-scoring leftovers
  if (picked.length < maxCandidates) {
    const leftovers = unique
      .filter((item) => !pickedIds.has(item.id))
      .sort((a, b) => b.score - a.score);
    for (const item of leftovers.slice(0, maxCandidates - picked.length)) {
      picked.push(item);
    }
  }

  picked.sort((a, b) => b.score - a.score);
  return {
    candidates: picked.slice(0, maxCandidates),
    stats: {
      fetched: rawItems.length,
      skippedDuplicate,
      skippedHistory,
      selected: Math.min(picked.length, maxCandidates),
    },
  };
}

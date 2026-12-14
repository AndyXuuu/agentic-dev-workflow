#!/usr/bin/env node
/**
 * daily-radar — 每日高价值开发新闻、工程知识与产品需求雷达 CLI。
 * 优先使用本机 Codex CLI 订阅提炼，不可用或失败时自动回退到 Antigravity 待处理包。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { filterAndRank, loadState, markItemsSeen, saveState } from './dedup.mjs';
import { fetchAllSources } from './fetchers.mjs';
import {
  appendMetadataFooter,
  buildSynthesisPrompt,
  synthesizeWithCodex,
  writeAntigravityPendingBundle,
} from './synthesize.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRAIN_ROOT = path.resolve(HERE, '../../..');
const DEFAULT_SOURCES = path.join(HERE, 'sources.json');
const DEFAULT_INBOX_DIR = path.join(BRAIN_ROOT, 'inbox/daily-radar');

function localDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function usage() {
  console.log(`ax-radar — Daily Developer, AI & SaaS Demand Intelligence CLI

Usage:
  ax-radar [options]

Options:
  --engine <auto|codex|agy>   Synthesis engine: auto (default), codex, or agy
  --fetch-only                Fetch & deduplicate only; emit pending bundle for external synthesis
  --mark-seen <raw.json>      Record items from a pending bundle into dedup state
  --model <name>              Override Codex model name
  --date <YYYY-MM-DD>         Target report date (default: today)
  --out <path>                Custom output Markdown path (default: inbox/daily-radar/<date>.md)
  --sources <path>            Custom sources JSON (default: agent/tools/daily-radar/sources.json)
  --no-dedup                  Ignore historical dedup state (batch dedup only)
  -h, --help                  Show help
`);
}

function parseArgs(argv) {
  const opts = {
    engine: 'auto',
    fetchOnly: false,
    markSeen: null,
    model: null,
    date: localDateString(),
    out: null,
    sources: DEFAULT_SOURCES,
    dedup: true,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--fetch-only') opts.fetchOnly = true;
    else if (arg === '--no-dedup') opts.dedup = false;
    else if (arg === '--engine') opts.engine = argv[++i];
    else if (arg === '--mark-seen') opts.markSeen = argv[++i];
    else if (arg === '--model') opts.model = argv[++i];
    else if (arg === '--date') opts.date = argv[++i];
    else if (arg === '--out') opts.out = argv[++i];
    else if (arg === '--sources') opts.sources = argv[++i];
    else {
      console.error(`未知参数：${arg}`);
      process.exit(2);
    }
  }
  if (!['auto', 'codex', 'agy'].includes(opts.engine)) {
    console.error(`不支持的 --engine 值：${opts.engine}（仅支持 auto | codex | agy）`);
    process.exit(2);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    usage();
    return;
  }

  const config = JSON.parse(fs.readFileSync(opts.sources, 'utf8'));
  const outPath = opts.out
    ? path.resolve(opts.out)
    : path.join(DEFAULT_INBOX_DIR, `${opts.date}.md`);
  const inboxDir = path.dirname(outPath);
  const statePath = path.join(inboxDir, '.state.json');
  const pendingDir = path.join(inboxDir, '.pending');

  if (opts.markSeen) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(opts.markSeen), 'utf8'));
    const state = loadState(statePath, config.dedupRetentionDays ?? 30);
    markItemsSeen(state, raw.candidates ?? [], raw.dateStr ?? opts.date);
    saveState(statePath, state);
    console.log(`已记录 ${(raw.candidates ?? []).length} 条候选至去重状态：${statePath}`);
    return;
  }

  console.log(`[daily-radar] 正在抓取 ${config.sources.length} 个信源...`);
  const { items: rawItems, sourceStats } = await fetchAllSources(config.sources);
  const okCount = sourceStats.filter((s) => s.ok).length;
  console.log(`[daily-radar] 抓取完成：${okCount}/${sourceStats.length} 个信源成功，共 ${rawItems.length} 条原始记录`);
  if (okCount === 0) {
    console.error('[daily-radar] 所有信源均抓取失败，请检查网络连接或代理配置。');
    process.exit(1);
  }

  const state = loadState(statePath, config.dedupRetentionDays ?? 30);
  const { candidates, stats } = filterAndRank(rawItems, state, {
    dedup: opts.dedup,
    maxCandidates: config.maxCandidates ?? 70,
  });
  console.log(
    `[daily-radar] 去重初筛：保留 ${stats.selected} 条高信号候选（批内去重 ${stats.skippedDuplicate} / 历史去重 ${stats.skippedHistory}）`,
  );

  if (candidates.length === 0) {
    console.log('[daily-radar] 今天没有新的未读候选（如需重跑可加 --no-dedup）。');
    return;
  }

  const prompt = buildSynthesisPrompt({ dateStr: opts.date, candidates, stats });
  const wantFallbackOnly = opts.fetchOnly || opts.engine === 'agy';

  if (!wantFallbackOnly) {
    console.log(`[daily-radar] 正在调用本机 Codex CLI 提炼日报${opts.model ? `（model=${opts.model}）` : ''}...`);
    const codexRes = synthesizeWithCodex(prompt, { model: opts.model ?? undefined });
    if (codexRes.ok) {
      const finalMd = appendMetadataFooter(codexRes.markdown, {
        dateStr: opts.date,
        engine: 'codex-cli',
        model: opts.model ?? undefined,
        stats,
        sourceStats,
      });
      fs.mkdirSync(inboxDir, { recursive: true });
      const tmpOut = `${outPath}.tmp.${process.pid}`;
      fs.writeFileSync(tmpOut, finalMd, 'utf8');
      fs.renameSync(tmpOut, outPath);

      markItemsSeen(state, candidates, opts.date);
      saveState(statePath, state);
      console.log(`[daily-radar] 完成！已写入：${outPath}`);
      return;
    }

    console.error(`[daily-radar] Codex 执行失败：${codexRes.error}`);
    if (opts.engine === 'codex') {
      process.exit(1);
    }
    console.log('[daily-radar] 自动回退到 Antigravity 提炼模式...');
  }

  const { promptPath, rawPath } = writeAntigravityPendingBundle({
    pendingDir,
    dateStr: opts.date,
    prompt,
    candidates,
    stats,
    sourceStats,
    outputPath: outPath,
  });

  console.log(`[daily-radar] 已生成 Antigravity 待处理包：`);
  console.log(`  Prompt: ${promptPath}`);
  console.log(`  Raw:    ${rawPath}`);
  console.log(`  目标文件: ${outPath}`);
  console.log(`提示：在 Antigravity 中发送「读取 ${promptPath} 生成日报写入 ${outPath}，完成后执行 ax-radar --mark-seen ${rawPath}」即可。`);
}

main().catch((err) => {
  console.error(`[daily-radar] 执行异常：${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

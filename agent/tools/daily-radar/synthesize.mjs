/**
 * Synthesis runner for daily-radar:
 * Primary: local `codex exec` subscription (read-only, ephemeral, no shell side effects).
 * Fallback: Antigravity-ready pending bundle under inbox/daily-radar/.pending/.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Build the self-contained prompt + compact candidate payload for LLM synthesis.
 * @param {{ dateStr: string, candidates: Array<object>, stats: object }} input
 */
export function buildSynthesisPrompt({ dateStr, candidates, stats }) {
  const compact = candidates.map((item, idx) => ({
    i: idx + 1,
    src: item.sourceLabel,
    track: item.track,
    title: item.title,
    url: item.url,
    discuss: item.discussionUrl && item.discussionUrl !== item.url ? item.discussionUrl : undefined,
    metrics: Object.keys(item.metrics || {}).length ? item.metrics : undefined,
    time: item.publishedAt ? item.publishedAt.slice(0, 16) : undefined,
    snippet: item.summary || undefined,
  }));

  return `你是一名资深全栈产品工程师兼独立商业化研究员，负责为偏向**应用层落地与变现**的开发者整理每日高密度情报。

硬约束：
1. 不要执行任何 shell 命令、不要读取仓库文件、不要联网访问链接，只基于下方 <candidates> 中的数据完成筛选与提炼。
2. 所有链接、收入数字、排名、竞标数必须原样取自 <candidates>，严禁编造或改写 URL 与事实。
3. **强烈偏向应用层，主动过滤晦涩理论层**：直接跳过纯学术论文、底层芯片/CUDA/编译器内核、分布式共识数学推导、复杂 RL 基础设施等偏理论或偏底层的条目；优先挑选「拿来就能用、能借鉴做产品、有清晰商业变现/用户增长逻辑、能直接提升全栈开发效率」的内容。
4. **内容要充实、有信息密度**：严格满足每个板块的建议条数上限（素材够就写足，不要惜字如金只写 3 条），每条讲透「做什么 / 怎么赚钱或提效 / 怎么抄作业」。
5. 全部使用简体中文输出，避免使用中点符号作为分隔符；直接输出完整 Markdown，不要输出开场白或结束语。

用户当前关注的五大应用层维度：
- 维度 A：应用层 AI 工具、Agent 实战与提效产品（可直接接入工作流的实用工具与产品动态）
- 维度 B：实用开发技巧与拿来即用的开源应用/组件（避开底层理论，聚焦全栈实战与自托管/SaaS 积木）
- 维度 C：移动应用 + 网页/SaaS 热度与收入排行榜（TrustMRR 验证月收入/高增速黑马 + Product Hunt + iOS 美区/国区效率、工具、摄影、健康畅销榜与免费热榜）
- 维度 D：真实用户需求与产品机会（痛点、吐槽、愿意付费的小工具切入点）
- 维度 E：全栈雇主发单与热门任务（不限预算高低、面向全栈与热门竞标单）

请严格按以下 Markdown 结构输出：

# 开发与应用雷达 ${dateStr}

## 今日速览
- 用 5 条高密度要点总览今天最值得立刻看的动态、吸金产品、需求机会与热门任务（每条 1 句话 + 附 Markdown 原链）。

## 一、应用层 AI 工具与开发动态
筛选 6–8 条偏应用层的实用工具、新产品发布、Coding Agent 实战用法与行业变化（过滤纯底层模型架构/算子论文）。每条格式：
- **[标题](url)**（来源，若有讨论页附 [讨论](discuss)）
  - **发生了什么**：1 句话说清产品/工具做了什么。
  - **应用价值**：对日常开发或产品落地有什么直接帮助。

## 二、实用全栈经验与拿来即用的开源项目
筛选 5–7 条偏应用层的开发实践、开源应用、可复用模板/组件或避坑总结（不要纯理论与底层内核）。每条格式：
- **[标题](url)**（来源）
  - **核心看点**：解决了什么实际开发或业务问题，有什么可复用的做法。
  - **适用场景**：什么项目可以直接拿来用或参考。

## 三、移动应用与网页/SaaS 热度与收入排行榜
从 track="app-rankings" 中拆为两个子榜，重点看“谁在真实赚钱、谁在快速增长、中小团队能怎么切入”：

### 3.1 网页与独立 SaaS 真实月收入 / 增速黑马榜（TrustMRR & Product Hunt）
挑选 6–8 个代表产品（优先高环比增速黑马 + 细分垂类高收入产品，附原链），每条格式：
- **[产品名](url)**（来源，验证 MRR / 增速或热度）
  - **产品定位**：一句话说清它做什么、卖给谁。
  - **借鉴点**：为什么能赚钱或快速增长，独立开发者能学哪一点。

### 3.2 移动应用畅销收入与热门榜（iOS 美区/国区分类畅销与免费热榜）
从美区效率/工具/摄影/健康畅销榜、美区免费热榜及国区效率畅销榜中，挑选 6–8 个有观察价值的 App（**跳过 ChatGPT/Gmail/TikTok/YouTube/微信/抖音 等人尽皆知的超级巨头**，重点挑细分垂直吸金 App、AI 应用或冲榜新品），每条格式：
- **[App 名称](url)**（所在榜单与排名）
  - **卖点与变现模式**：它主打什么细分功能、靠什么吸引用户付费。
  - **机会启发**：这个细分品类对做移动端或网页版替代/衍生工具的启发。

## 四、真实需求与产品机会雷达
从 Show HN、Ask HN、Reddit（r/SaaS、r/microsaas、r/SideProject、r/SomebodyMakeThis）、V2EX 等条目中挖掘 6–8 条真实需求信号。每条格式：
- **需求主题**（来源：[原帖](url)）
  - **用户痛点**：用户在吐槽什么、卡在什么环节。
  - **现有缺口**：为什么已有方案不够用。
  - **最小切入点**：做成轻量 Web/移动工具的 MVP 怎么切。

## 五、全栈雇主发单与热门任务雷达
从 track="employer-tasks"（Freelancer.com 热门与最新全栈单、GitHub Algora/Cash Bounties、Reddit r/forhire、V2EX 外包、电鸭社区）中筛选 6–8 条**全栈范围、热度高或需求具体**的真实发单与悬赏（不按预算高低设门槛，也不偏纯前端）。每条格式：
- **[任务标题](url)**（来源，预算/赏金与热度：原数据有则注明，无则写“未披露”）
  - **雇主需求**：1–2 句话概括交付目标与技术栈（后端/全栈/移动端/AI/自动化等）。
  - **机会评估**：适合直接接单/领赏，还是暴露了可复用的产品需求。

## 可行动候选
挑选 3–4 条今天最值得立刻动手试用、拆解或跟进的高价值线索（建议覆盖：实用工具/开源试用、商业或产品机会验证、热门雇主发单或头部产品拆解）。每条必须展开写清楚以下 3 项，禁止一句话敷衍：
- **行动主题**（来源：[标题](url)）
  - **能给你提供什么价值**：具体能解决日常开发流、团队提效或独立变现里的什么问题，用完/做完能直接拿到什么收益或可复用资产。
  - **15–30 分钟最小验证步骤**：按步骤写清第一步做什么、重点看或测什么、怎么低成本验证。
  - **继续 / 放弃判断标准**：出现什么结果说明值得深度采用或立项，什么情况直接放弃不浪费时间。

统计参考：本次共抓取 ${stats.fetched} 条，去重后筛选出 ${stats.selected} 条高信号候选。

<candidates>
${JSON.stringify(compact, null, 2)}
</candidates>
`;
}

/**
 * Append factual collection metadata to the generated Markdown digest.
 * @param {string} markdown
 * @param {{ dateStr: string, engine: string, model?: string, stats: object, sourceStats: Array<object> }} meta
 */
export function appendMetadataFooter(markdown, meta) {
  const okSources = meta.sourceStats.filter((s) => s.ok);
  const failedSources = meta.sourceStats.filter((s) => !s.ok);
  const lines = [
    markdown.trimEnd(),
    '',
    '---',
    '',
    '## 采集元信息',
    `- **生成日期**：${meta.dateStr}（${new Date().toISOString()}）`,
    `- **提炼引擎**：\`${meta.engine}\`${meta.model ? `（model: \`${meta.model}\`）` : ''}`,
    `- **采集统计**：原始抓取 ${meta.stats.fetched} 条 / 同批去重 ${meta.stats.skippedDuplicate} 条 / 历史去重 ${meta.stats.skippedHistory} 条 / 送审候选 ${meta.stats.selected} 条`,
    `- **成功信源（${okSources.length}/${meta.sourceStats.length}）**：${okSources.map((s) => `${s.label}(${s.count})`).join('、') || '无'}`,
  ];
  if (failedSources.length > 0) {
    lines.push(
      `- **失败/超时信源（${failedSources.length}）**：${failedSources.map((s) => `${s.label}(${s.error})`).join('、')}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/**
 * Run local Codex CLI (`codex exec`) non-interactively in read-only ephemeral mode.
 * @param {string} prompt
 * @param {{ model?: string, timeoutMs?: number }} [opts]
 */
export function synthesizeWithCodex(prompt, opts = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ax-radar-codex-'));
  const outFile = path.join(tmpDir, 'last-message.md');
  const args = [
    'exec',
    '--ephemeral',
    '--skip-git-repo-check',
    '--color',
    'never',
    '-s',
    'read-only',
    '-o',
    outFile,
  ];
  if (opts.model) {
    args.push('-m', opts.model);
  }
  args.push('-');

  try {
    const res = spawnSync('codex', args, {
      input: prompt,
      encoding: 'utf8',
      timeout: opts.timeoutMs ?? 360_000,
      maxBuffer: 10 * 1024 * 1024,
    });

    if (res.error) {
      return { ok: false, error: `codex 启动失败: ${res.error.message}` };
    }
    if (res.status !== 0) {
      const detail = (res.stderr || res.stdout || '').trim().split('\n').slice(-6).join(' | ');
      return { ok: false, error: `codex 退出码 ${res.status}${detail ? `: ${detail}` : ''}` };
    }
    if (!fs.existsSync(outFile)) {
      return { ok: false, error: 'codex 未生成输出文件' };
    }
    const content = fs.readFileSync(outFile, 'utf8').trim();
    if (!content || content.length < 120) {
      return { ok: false, error: 'codex 输出内容为空或过短' };
    }
    return { ok: true, markdown: content };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Write Antigravity fallback bundle (`.pending/<date>.prompt.md` and `.raw.json`).
 * @param {{ pendingDir: string, dateStr: string, prompt: string, candidates: Array<object>, stats: object, sourceStats: Array<object>, outputPath: string }} input
 */
export function writeAntigravityPendingBundle(input) {
  fs.mkdirSync(input.pendingDir, { recursive: true });
  const promptPath = path.join(input.pendingDir, `${input.dateStr}.prompt.md`);
  const rawPath = path.join(input.pendingDir, `${input.dateStr}.raw.json`);
  fs.writeFileSync(promptPath, input.prompt, 'utf8');
  fs.writeFileSync(
    rawPath,
    `${JSON.stringify(
      {
        dateStr: input.dateStr,
        outputPath: input.outputPath,
        stats: input.stats,
        sourceStats: input.sourceStats,
        candidates: input.candidates,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  return { promptPath, rawPath };
}

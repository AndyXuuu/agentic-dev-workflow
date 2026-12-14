/**
 * Multi-source fetchers for daily-radar.
 * Zero third-party dependencies: uses Node.js >=22 built-in fetch + lightweight RSS/Atom parsing.
 */

const DEFAULT_TIMEOUT_MS = 12_000;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) daily-radar/1.0';

/**
 * Fetch a URL with timeout and normalized error reporting.
 * @param {string} url
 * @param {{ accept?: string, timeoutMs?: number }} [opts]
 */
async function fetchText(url, opts = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'user-agent': USER_AGENT,
        accept: opts.accept ?? 'application/json, application/atom+xml, application/rss+xml, text/xml, */*',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Decode common HTML/XML entities and strip tags into compact plain text.
 * @param {string} raw
 * @param {number} [maxLen]
 */
export function cleanText(raw, maxLen = 320) {
  if (!raw) return '';
  let text = String(raw)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > maxLen) {
    text = `${text.slice(0, maxLen - 1)}…`;
  }
  return text;
}

/**
 * Extract the first matching XML tag body from a block.
 * @param {string} block
 * @param {string[]} tagNames
 */
function pickTag(block, tagNames) {
  for (const tag of tagNames) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const m = block.match(re);
    if (m && m[1]) return m[1];
  }
  return '';
}

/**
 * Extract link href from Atom `<link href="..."/>` or RSS `<link>...</link>`.
 * @param {string} block
 */
function pickLink(block) {
  const atomAlternate = block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i)
    || block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i);
  if (atomAlternate?.[1]) return cleanText(atomAlternate[1], 500);

  const atomHref = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (atomHref?.[1]) return cleanText(atomHref[1], 500);

  const rssLink = pickTag(block, ['link', 'guid']);
  return cleanText(rssLink, 500);
}

/**
 * Parse RSS 2.0 or Atom XML into normalized items.
 * @param {string} xml
 * @param {object} src
 */
function parseFeedXml(xml, src) {
  const blocks = [
    ...xml.matchAll(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi),
    ...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi),
  ].map((m) => m[1]);

  const items = [];
  for (const block of blocks.slice(0, src.limit ?? 15)) {
    const title = cleanText(pickTag(block, ['title']), 220);
    const url = pickLink(block);
    if (!title || !url) continue;
    const summary = cleanText(pickTag(block, ['summary', 'description', 'content:encoded', 'content']), 340);
    const publishedRaw = cleanText(pickTag(block, ['published', 'updated', 'pubDate', 'dc:date']), 80);
    const publishedAt = parseIsoDate(publishedRaw);
    const author = cleanText(pickTag(block, ['name', 'author', 'dc:creator']), 80);
    items.push({
      id: `${src.id}:${url}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title,
      url,
      discussionUrl: url,
      summary,
      author,
      publishedAt,
      metrics: {},
    });
  }
  return items;
}

/**
 * Parse arbitrary date strings into ISO string or null.
 * @param {string|number|null|undefined} value
 */
function parseIsoDate(value) {
  if (!value) return null;
  const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Fetch Hacker News stories via Algolia HN API.
 * @param {object} src
 */
async function fetchHnAlgolia(src) {
  const hours = src.lookbackHours ?? 48;
  const sinceSec = Math.floor((Date.now() - hours * 3600 * 1000) / 1000);
  const minPoints = src.minPoints ?? 20;
  const params = new URLSearchParams({
    tags: src.tags ?? 'story',
    numericFilters: `created_at_i>${sinceSec},points>=${minPoints}`,
    hitsPerPage: String(src.limit ?? 30),
  });
  const text = await fetchText(`https://hn.algolia.com/api/v1/search?${params.toString()}`);
  const data = JSON.parse(text);
  const hits = Array.isArray(data.hits) ? data.hits : [];
  return hits.map((h) => {
    const hnUrl = `https://news.ycombinator.com/item?id=${h.objectID}`;
    return {
      id: `hn:${h.objectID}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title: cleanText(h.title, 220),
      url: h.url || hnUrl,
      discussionUrl: hnUrl,
      summary: cleanText(h.story_text || '', 340),
      author: h.author || '',
      publishedAt: parseIsoDate(h.created_at),
      metrics: {
        points: Number(h.points || 0),
        comments: Number(h.num_comments || 0),
      },
    };
  });
}

/**
 * Fetch newly rising GitHub repositories via public GitHub Search API.
 * @param {object} src
 */
async function fetchGithubSearch(src) {
  const days = src.createdWithinDays ?? 14;
  const sinceDate = new Date(Date.now() - days * 86400 * 1000).toISOString().slice(0, 10);
  const q = `${src.query} created:>=${sinceDate}`;
  const params = new URLSearchParams({
    q,
    sort: 'stars',
    order: 'desc',
    per_page: String(src.limit ?? 20),
  });
  const text = await fetchText(`https://api.github.com/search/repositories?${params.toString()}`, {
    accept: 'application/vnd.github+json',
  });
  const data = JSON.parse(text);
  const repos = Array.isArray(data.items) ? data.items : [];
  return repos.map((r) => ({
    id: `gh:${r.full_name}`,
    sourceId: src.id,
    sourceLabel: src.label,
    bucket: src.bucket,
    title: `${r.full_name} — ${cleanText(r.description || 'No description', 160)}`,
    url: r.html_url,
    discussionUrl: r.html_url,
    summary: cleanText(
      [r.description, r.language ? `Lang: ${r.language}` : '', Array.isArray(r.topics) && r.topics.length ? `Topics: ${r.topics.slice(0, 6).join(', ')}` : '']
        .filter(Boolean)
        .join(' | '),
      340,
    ),
    author: r.owner?.login || '',
    publishedAt: parseIsoDate(r.created_at),
    metrics: {
      stars: Number(r.stargazers_count || 0),
      forks: Number(r.forks_count || 0),
    },
  }));
}

/**
 * Fetch Lobste.rs hottest JSON feed.
 * @param {object} src
 */
async function fetchLobsters(src) {
  const text = await fetchText(src.url);
  const list = JSON.parse(text);
  return (Array.isArray(list) ? list : []).slice(0, src.limit ?? 20).map((item) => ({
    id: `lobsters:${item.short_id}`,
    sourceId: src.id,
    sourceLabel: src.label,
    bucket: src.bucket,
    title: cleanText(item.title, 220),
    url: item.url || item.comments_url,
    discussionUrl: item.comments_url || item.short_id_url,
    summary: cleanText(
      [Array.isArray(item.tags) ? `Tags: ${item.tags.join(', ')}` : '', item.description_plain || '']
        .filter(Boolean)
        .join(' | '),
      340,
    ),
    author: item.submitter_user?.username || '',
    publishedAt: parseIsoDate(item.created_at),
    metrics: {
      points: Number(item.score || 0),
      comments: Number(item.comment_count || 0),
    },
  }));
}

/**
 * Test optional title include/exclude regex filters configured on a source.
 * @param {string} title
 * @param {object} src
 */
function passesTitleFilter(title, src) {
  if (src.includeTitleRegex && !new RegExp(src.includeTitleRegex, 'i').test(title)) {
    return false;
  }
  if (src.excludeTitleRegex && new RegExp(src.excludeTitleRegex, 'i').test(title)) {
    return false;
  }
  return true;
}

/**
 * Fetch V2EX topics JSON API with optional title filtering.
 * @param {object} src
 */
async function fetchV2ex(src) {
  const text = await fetchText(src.url);
  const list = JSON.parse(text);
  return (Array.isArray(list) ? list : [])
    .filter((item) => item?.title && passesTitleFilter(item.title, src))
    .slice(0, src.limit ?? 15)
    .map((item) => ({
      id: `v2ex:${item.id}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title: cleanText(item.title, 220),
      url: item.url || `https://www.v2ex.com/t/${item.id}`,
      discussionUrl: item.url || `https://www.v2ex.com/t/${item.id}`,
      summary: cleanText(
        [item.node?.title ? `[${item.node.title}]` : '', item.content || ''].filter(Boolean).join(' '),
        340,
      ),
      author: item.member?.username || '',
      publishedAt: parseIsoDate(item.created ? item.created * 1000 : null),
      metrics: {
        comments: Number(item.replies || 0),
      },
    }));
}

const ROUGH_USD_RATES = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  AUD: 0.65,
  CAD: 0.72,
  SGD: 0.74,
  NZD: 0.59,
  HKD: 0.13,
  CNY: 0.14,
  INR: 0.012,
};

/**
 * Fetch active full-stack/backend/AI employer projects from Freelancer.com public REST API.
 * No price floor by default; supports sorting by bid_count (hotness) or recency.
 * @param {object} src
 */
async function fetchFreelancer(src) {
  const params = new URLSearchParams({
    limit: String(src.fetchLimit ?? 40),
    job_details: 'true',
    compact: 'false',
  });
  if (src.sortField) params.set('sort_field', src.sortField);
  for (const jobId of src.jobIds ?? [3, 7, 9, 13, 31, 59, 116, 292, 305, 500, 613, 759, 1031, 1087]) {
    params.append('jobs[]', String(jobId));
  }
  if (src.query) params.set('query', src.query);
  const url = `https://www.freelancer.com/api/projects/0.1/projects/active/?${params.toString()}`;
  const text = await fetchText(url, { accept: 'application/json' });
  const data = JSON.parse(text);
  const projects = Array.isArray(data.result?.projects) ? data.result.projects : [];

  const nonDevRe = /\b(logo design|photoshop|video edit|illustration|picture book|voice over|translation|data entry|commission-based|sales executive|seo backlink|article writing|copywriting)\b/i;

  const filtered = [];
  for (const p of projects) {
    if (!p?.title || nonDevRe.test(p.title)) continue;
    if (!passesTitleFilter(p.title, src)) continue;

    const code = String(p.currency?.code || 'USD').toUpperCase();
    const minAmt = Number(p.budget?.minimum || 0);
    const maxAmt = Number(p.budget?.maximum || minAmt);
    const isHourly = p.type === 'hourly';
    const bids = Number(p.bid_stats?.bid_count || 0);

    if (src.minFixedUsd || src.minHourlyUsd) {
      const rate = ROUGH_USD_RATES[code] ?? 0;
      const maxUsd = maxAmt * rate;
      if (isHourly && src.minHourlyUsd && maxUsd < src.minHourlyUsd) continue;
      if (!isHourly && src.minFixedUsd && maxUsd < src.minFixedUsd) continue;
    }

    const budgetLabel = maxAmt > 0 ? `${code} ${minAmt}-${maxAmt}${isHourly ? '/hr' : ''}` : '预算面议';
    const skills = Array.isArray(p.jobs) ? p.jobs.map((j) => j.name).filter(Boolean).slice(0, 5) : [];
    const projUrl = p.seo_url
      ? `https://www.freelancer.com/projects/${p.seo_url}`
      : `https://www.freelancer.com/projects/${p.id}`;
    filtered.push({
      id: `freelancer:${p.id}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title: `[${budgetLabel}${bids ? ` | ${bids} bids` : ''}] ${cleanText(p.title, 185)}`,
      url: projUrl,
      discussionUrl: projUrl,
      summary: cleanText(
        [skills.length ? `Skills: ${skills.join(', ')}` : '', p.preview_description || p.description || '']
          .filter(Boolean)
          .join(' | '),
        340,
      ),
      author: '',
      publishedAt: parseIsoDate(p.time_submitted ? p.time_submitted * 1000 : null),
      metrics: {
        bids,
      },
    });
  }

  if (src.sortField === 'bid_count') {
    filtered.sort((a, b) => (b.metrics.bids || 0) - (a.metrics.bids || 0));
  }
  return filtered.slice(0, src.limit ?? 12);
}

/**
 * Fetch open GitHub cash bounty / task issues with per-repo cap to avoid spam flooding.
 * @param {object} src
 */
async function fetchGithubIssues(src) {
  const params = new URLSearchParams({
    q: src.query,
    sort: 'created',
    order: 'desc',
    per_page: String(src.fetchLimit ?? 25),
  });
  const text = await fetchText(`https://api.github.com/search/issues?${params.toString()}`, {
    accept: 'application/vnd.github+json',
  });
  const data = JSON.parse(text);
  const rawIssues = Array.isArray(data.items) ? data.items : [];
  const maxPerRepo = src.maxPerRepo ?? 2;
  const repoCount = new Map();
  const out = [];

  for (const item of rawIssues) {
    if (!item?.title || !item?.html_url) continue;
    if (!passesTitleFilter(item.title, src)) continue;
    const repo = item.repository_url ? item.repository_url.split('/repos/')[1] : 'unknown';
    const count = repoCount.get(repo) ?? 0;
    if (count >= maxPerRepo) continue;
    repoCount.set(repo, count + 1);

    const labels = Array.isArray(item.labels) ? item.labels.map((l) => l.name).filter(Boolean).slice(0, 5) : [];
    out.push({
      id: `gh-issue:${item.id}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title: `[${repo}] ${cleanText(item.title, 180)}`,
      url: item.html_url,
      discussionUrl: item.html_url,
      summary: cleanText(
        [labels.length ? `Labels: ${labels.join(', ')}` : '', item.body || ''].filter(Boolean).join(' | '),
        340,
      ),
      author: item.user?.login || '',
      publishedAt: parseIsoDate(item.created_at),
      metrics: {
        comments: Number(item.comments || 0),
        points: Number(item.reactions?.total_count || 0),
      },
    });
    if (out.length >= (src.limit ?? 12)) break;
  }
  return out;
}

/**
 * Fetch Chinese remote tech/outsourcing posts from Eleduck public API.
 * Filters out closed posts and non-engineering listings.
 * @param {object} src
 */
async function fetchEleduck(src) {
  const url = src.url ?? 'https://svc.eleduck.com/api/v1/posts?category=5&page=1';
  const text = await fetchText(url, { accept: 'application/json' });
  const data = JSON.parse(text);
  const posts = Array.isArray(data.posts) ? data.posts : [];

  const devRe = /(开发|工程师|全栈|前端|后端|AI|人工智能|大模型|Agent|Python|Go|Golang|Rust|Node|React|TypeScript|小程序|SaaS|爬虫|自动化|量化|平台开发|架构|区块链|Web3|App)/i;
  const nonDevRe = /(销售|剪辑|视觉设计|客服|主播|文案|插画|翻译|猎头|带教|实习生|志愿者)/;

  const out = [];
  for (const p of posts) {
    if (!p?.title || p.closed || p.deleted || p.hide) continue;
    const tags = Array.isArray(p.tags) ? p.tags.map((t) => t.name || t).filter(Boolean) : [];
    const hay = `${p.title} ${tags.join(' ')} ${p.summary || ''}`;
    if (!devRe.test(hay)) continue;
    if (nonDevRe.test(p.title) && !/(开发|工程师|AI|自动化|全栈|后端|前端)/i.test(p.title)) continue;
    if (!passesTitleFilter(p.title, src)) continue;

    const postUrl = `https://eleduck.com/posts/${p.id}`;
    out.push({
      id: `eleduck:${p.id}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title: cleanText(p.title, 220),
      url: postUrl,
      discussionUrl: postUrl,
      summary: cleanText(
        [tags.length ? `[${tags.slice(0, 5).join('/')}]` : '', p.summary || ''].filter(Boolean).join(' '),
        340,
      ),
      author: p.user?.nickname || '',
      publishedAt: parseIsoDate(p.published_at),
      metrics: {
        comments: Number(p.comments_count || 0),
        points: Number(p.upvotes_count || 0),
      },
    });
    if (out.length >= (src.limit ?? 12)) break;
  }
  return out;
}

let cachedRedditToken = null;

/**
 * Obtain an application-only OAuth2 bearer token from official Reddit API if credentials exist in env.
 */
async function getRedditOAuthToken() {
  const clientId = process.env.REDDIT_CLIENT_ID;
  const clientSecret = process.env.REDDIT_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  if (cachedRedditToken && cachedRedditToken.expiresAt > Date.now() + 30_000) {
    return cachedRedditToken.token;
  }
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      authorization: `Basic ${auth}`,
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': 'macos:ax-radar:1.0 (by /u/ax-radar)',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Reddit OAuth HTTP ${res.status}`);
  const d = await res.json();
  if (!d.access_token) throw new Error('Reddit OAuth missing access_token');
  cachedRedditToken = {
    token: d.access_token,
    expiresAt: Date.now() + Number(d.expires_in || 3600) * 1000,
  };
  return cachedRedditToken.token;
}

/**
 * Fetch Reddit subreddit posts via official OAuth API (when REDDIT_CLIENT_ID/SECRET are injected)
 * or zero-auth Arctic Shift public API (fast `before`-only DESC scan + 3-attempt exponential backoff).
 * @param {object} src
 */
async function fetchRedditArctic(src) {
  const sub = src.subreddit;
  const settleHours = src.settleHours ?? 6;
  const lookbackHours = src.lookbackHours ?? 48;
  const minScore = src.minScore ?? 3;
  const minComments = src.minComments ?? 3;

  // Path 1: Official Reddit OAuth2 API when user provides credentials via environment variables
  const oauthToken = await getRedditOAuthToken().catch(() => null);
  if (oauthToken) {
    const url = `https://oauth.reddit.com/r/${sub}/top?t=day&limit=${Math.min(50, src.fetchLimit ?? 40)}&raw_json=1`;
    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${oauthToken}`,
        'user-agent': 'macos:ax-radar:1.0 (by /u/ax-radar)',
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.ok) {
      const json = await res.json();
      const children = Array.isArray(json.data?.children) ? json.data.children.map((c) => c.data) : [];
      return formatRedditPosts(children, src, minScore, minComments);
    }
  }

  // Path 2: Zero-auth Arctic Shift API using fast `before`-only DESC index scan + local lookback filter
  const nowSec = Math.floor(Date.now() / 1000);
  const minCreatedSec = nowSec - lookbackHours * 3600;
  const attempts = [
    { before: nowSec - settleHours * 3600, limit: Math.min(50, src.fetchLimit ?? 50), delayMs: 2500 },
    { before: nowSec - Math.max(2, Math.floor(settleHours / 2)) * 3600, limit: 40, delayMs: 4500 },
    { before: null, limit: 35, delayMs: 0 },
  ];

  let data = null;
  let lastErr = null;
  for (let i = 0; i < attempts.length; i += 1) {
    const { before, limit, delayMs } = attempts[i];
    const params = new URLSearchParams({
      subreddit: sub,
      limit: String(limit),
      sort: 'desc',
    });
    if (before !== null) params.set('before', String(before));
    const url = `https://arctic-shift.photon-reddit.com/api/posts/search?${params.toString()}`;
    try {
      const text = await fetchText(url, { accept: 'application/json', timeoutMs: 14_000 });
      data = JSON.parse(text);
      break;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (i + 1 < attempts.length && /HTTP (422|429|502|503|504)|AbortError/i.test(msg)) {
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }
  if (!data) throw lastErr ?? new Error('Arctic Shift empty response');

  const rawPosts = (Array.isArray(data.data) ? data.data : []).filter(
    (p) => !p?.created_utc || Number(p.created_utc) >= minCreatedSec,
  );
  return formatRedditPosts(rawPosts, src, minScore, minComments);
}

/**
 * Filter, rank, and normalize Reddit post records from either OAuth or Arctic Shift API.
 * @param {Array<object>} rawPosts
 * @param {object} src
 * @param {number} minScore
 * @param {number} minComments
 */
function formatRedditPosts(rawPosts, src, minScore, minComments) {
  const sub = src.subreddit;
  const posts = rawPosts
    .filter((p) => {
      if (!p || !p.title) return false;
      if (!passesTitleFilter(p.title, src)) return false;
      if (p.removed_by_category || p._meta?.was_deleted_later || p._meta?.removal_type) return false;
      const body = String(p.selftext || '').trim();
      if (body === '[removed]' || body === '[deleted]') return false;
      return Number(p.score || 0) >= minScore || Number(p.num_comments || 0) >= minComments;
    })
    .sort((a, b) => (Number(b.score || 0) + Number(b.num_comments || 0) * 2) - (Number(a.score || 0) + Number(a.num_comments || 0) * 2));

  return posts.slice(0, src.limit ?? 12).map((p) => {
    const permalink = p.permalink ? `https://www.reddit.com${p.permalink}` : `https://www.reddit.com/r/${sub}/comments/${p.id}/`;
    const isExternal = p.url && !/^https?:\/\/(?:www\.|old\.)?(?:reddit\.com|i\.redd\.it|v\.redd\.it)\//i.test(p.url);
    return {
      id: `reddit:${p.id}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      title: cleanText(p.title, 220),
      url: isExternal ? p.url : permalink,
      discussionUrl: permalink,
      summary: cleanText(
        [p.link_flair_text ? `[${p.link_flair_text}]` : '', p.selftext || ''].filter(Boolean).join(' '),
        340,
      ),
      author: p.author || '',
      publishedAt: parseIsoDate(p.created_utc ? p.created_utc * 1000 : null),
      metrics: {
        points: Number(p.score || 0),
        comments: Number(p.num_comments || 0),
      },
    };
  });
}

/**
 * Fetch Apple App Store official Top Grossing (iTunes RSS) or Top Free/Paid (Marketing Tools) JSON.
 * @param {object} src
 */
async function fetchAppStore(src) {
  const text = await fetchText(src.url, { accept: 'application/json' });
  const data = JSON.parse(text);
  const skipTop = src.skipTop ?? 0;

  // Format A: rss.applemarketingtools.com/api/v2/...
  if (Array.isArray(data.feed?.results)) {
    return data.feed.results.slice(skipTop, skipTop + (src.limit ?? 20)).map((app, idx) => {
      const rank = skipTop + idx + 1;
      const genres = Array.isArray(app.genres) ? app.genres.map((g) => g.name).filter(Boolean).join(', ') : '';
      return {
        id: `${src.id}:${app.id}`,
        sourceId: src.id,
        sourceLabel: src.label,
        bucket: src.bucket,
        skipHistoryDedup: Boolean(src.skipHistoryDedup),
        title: `#${rank} ${cleanText(app.name, 140)} (${cleanText(app.artistName || '', 60)})`,
        url: app.url,
        discussionUrl: app.url,
        summary: cleanText(
          [`Rank #${rank}`, genres ? `Category: ${genres}` : '', app.releaseDate ? `Released: ${app.releaseDate}` : '']
            .filter(Boolean)
            .join(' | '),
          300,
        ),
        author: app.artistName || '',
        publishedAt: parseIsoDate(app.releaseDate),
        metrics: { rank },
      };
    });
  }

  // Format B: itunes.apple.com/<cc>/rss/topgrossingapplications/.../json
  const entries = Array.isArray(data.feed?.entry) ? data.feed.entry : [];
  return entries.slice(skipTop, skipTop + (src.limit ?? 20)).map((e, idx) => {
    const rank = skipTop + idx + 1;
    const name = e['im:name']?.label || e.title?.label || '';
    const artist = e['im:artist']?.label || '';
    const category = e.category?.attributes?.label || '';
    const price = e['im:price']?.label || '';
    const appId = e.id?.attributes?.['im:id'] || String(rank);
    const appUrl = e.id?.label || e.link?.attributes?.href || '';
    const summary = e.summary?.label || '';
    return {
      id: `${src.id}:${appId}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      skipHistoryDedup: Boolean(src.skipHistoryDedup),
      title: `#${rank} ${cleanText(name, 140)} (${cleanText(artist, 60)})`,
      url: appUrl,
      discussionUrl: appUrl,
      summary: cleanText(
        [`Rank #${rank}`, category, price, summary].filter(Boolean).join(' | '),
        320,
      ),
      author: artist,
      publishedAt: parseIsoDate(e['im:releaseDate']?.label),
      metrics: { rank },
    };
  });
}

/**
 * Fetch verified MRR & MoM growth leaderboard for Web SaaS / AI / Mobile startups from TrustMRR SSR table.
 * Filters out anonymous/stealth listings and supports sorting by MoM growth or total MRR.
 * @param {object} src
 */
async function fetchTrustMrr(src) {
  const html = await fetchText(src.url ?? 'https://trustmrr.com/', { accept: 'text/html', timeoutMs: 15_000 });
  const trs = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)];
  const anonRe = /^(private venture|stealth venture|anonymous startup)/i;
  const rows = [];

  for (const tr of trs.slice(1)) {
    const body = tr[1];
    const slug = body.match(/href="(\/startup\/[^"]+)"/)?.[1];
    if (!slug) continue;
    const tds = [...body.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => cleanText(m[1], 280));
    if (tds.length < 4) continue;

    const info = tds[1] || '';
    const founder = tds[2] || '';
    const mrrText = tds[3] || '';
    const growthText = tds[4] || '';
    if (!info || anonRe.test(info.replace(/^[A-Z0-9]\s+/, ''))) continue;

    const mrrNum = Number(mrrText.replace(/[^0-9.]/g, '')) || 0;
    const growthMatch = growthText.match(/(-?\d+(?:\.\d+)?)\s*%/);
    const growthPct = growthMatch ? Number(growthMatch[1]) : null;
    if (mrrNum < (src.minMrr ?? 1000)) continue;

    const url = `https://trustmrr.com${slug}`;
    rows.push({
      id: `trustmrr:${slug}`,
      sourceId: src.id,
      sourceLabel: src.label,
      bucket: src.bucket,
      skipHistoryDedup: Boolean(src.skipHistoryDedup),
      title: `[MRR ${mrrText}${growthPct !== null ? ` | MoM ${growthPct > 0 ? '+' : ''}${growthPct}%` : ''}] ${cleanText(info, 175)}`,
      url,
      discussionUrl: url,
      summary: cleanText(
        [founder ? `Founder: ${founder}` : '', `Verified MRR: ${mrrText}`, growthPct !== null ? `MoM Growth: ${growthPct}%` : '']
          .filter(Boolean)
          .join(' | '),
        300,
      ),
      author: founder,
      publishedAt: null,
      metrics: {
        mrrUsd: mrrNum,
        growthPct: growthPct ?? -999,
      },
    });
  }

  if (src.sortBy === 'growth') {
    const growing = rows.filter((r) => r.metrics.growthPct >= (src.minGrowthPct ?? 10));
    growing.sort((a, b) => b.metrics.growthPct - a.metrics.growthPct);
    return growing.slice(0, src.limit ?? 15);
  }
  rows.sort((a, b) => b.metrics.mrrUsd - a.metrics.mrrUsd);
  return rows.slice(0, src.limit ?? 15);
}

/**
 * Fetch an RSS/Atom XML source.
 * @param {object} src
 */
async function fetchRss(src) {
  const xml = await fetchText(src.url, {
    accept: 'application/atom+xml, application/rss+xml, application/xml, text/xml',
  });
  return parseFeedXml(xml, src);
}

/**
 * Fetch all configured sources with per-source error isolation.
 * Reddit Arctic Shift sources are serialized with a polite delay to avoid burst timeouts.
 * @param {Array<object>} sources
 */
export async function fetchAllSources(sources) {
  const handlers = {
    hn_algolia: fetchHnAlgolia,
    github_search: fetchGithubSearch,
    github_issues: fetchGithubIssues,
    freelancer: fetchFreelancer,
    eleduck: fetchEleduck,
    app_store: fetchAppStore,
    trustmrr: fetchTrustMrr,
    lobsters: fetchLobsters,
    v2ex: fetchV2ex,
    reddit_arctic: fetchRedditArctic,
    rss: fetchRss,
  };

  const runOne = async (src) => {
    const fn = handlers[src.type];
    if (!fn) {
      return { sourceId: src.id, label: src.label, ok: false, error: `Unknown source type: ${src.type}`, items: [] };
    }
    try {
      const items = await fn(src);
      return { sourceId: src.id, label: src.label, ok: true, count: items.length, items };
    } catch (err) {
      return {
        sourceId: src.id,
        label: src.label,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        items: [],
      };
    }
  };

  const parallelSources = sources.filter((s) => s.type !== 'reddit_arctic');
  const redditSources = sources.filter((s) => s.type === 'reddit_arctic');

  const [parallelResults, redditResults] = await Promise.all([
    Promise.all(parallelSources.map(runOne)),
    (async () => {
      const out = [];
      for (let i = 0; i < redditSources.length; i += 1) {
        out.push(await runOne(redditSources[i]));
        if (i + 1 < redditSources.length) {
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      return out;
    })(),
  ]);

  const byId = new Map([...parallelResults, ...redditResults].map((r) => [r.sourceId, r]));
  const results = sources.map((s) => byId.get(s.id));
  const items = results.flatMap((r) => r.items);
  const sourceStats = results.map(({ items: _items, ...rest }) => rest);
  return { items, sourceStats };
}

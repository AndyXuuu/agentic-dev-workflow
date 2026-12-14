# daily-radar (Daily Dev News, Knowledge & Opportunity Radar)

A zero-dependency local CLI tool focused on **application-layer shipping and monetization** (actively filtering out esoteric low-level internals and academic theory). It fetches high-signal sources daily and distills them into a high-density five-section digest:

1. **Applied AI Tools & Dev Updates** (ready-to-use tools, products, and practical workflows)
2. **Practical Full-Stack Insights & Drop-In Open-Source Projects** (hands-on full-stack lessons, templates, and self-hosted/SaaS building blocks)
3. **Mobile App & Web/SaaS Trending & Revenue Leaderboards** (TrustMRR verified MRR / fast-growing breakouts + Product Hunt + US iOS top-grossing Productivity/Utilities/Photo/Health charts, US top free charts, and CN Productivity top-grossing chart)
4. **Real User Pain Points & Product Opportunity Radar** (Show HN / Ask HN / Reddit / V2EX pain points and micro-product entry angles)
5. **Full-Stack Client Gigs & Hot Bounties Radar** (unrestricted budget, full-stack and high-demand tasks: Freelancer.com trending/latest full-stack jobs, GitHub Algora/Cash Bounties, Reddit `r/forhire` Hiring, V2EX freelance, and Eleduck dev gigs)

By default, it prioritizes the local **Codex CLI subscription** (`codex exec --ephemeral -s read-only`) for synthesis. When Codex is unavailable, out of quota, or explicitly bypassed, it automatically packages an **Antigravity pending bundle** for Antigravity to synthesize.

## Common Commands

```bash
# Default run: fetch -> dedup -> synthesize via Codex -> write inbox/daily-radar/YYYY-MM-DD.md
ax-radar

# Or run directly inside the brain repository
agent/bin/ax-radar

# Fetch only and generate an Antigravity fallback bundle (skip Codex)
ax-radar --fetch-only

# Override the default Codex model
ax-radar --model gpt-5.3-codex

# Re-run today ignoring historical deduplication
ax-radar --no-dedup
```

## File Layout

- Source configuration: `agent/tools/daily-radar/sources.json` (add/remove feeds directly: HN / Show HN / Ask HN / GitHub / Reddit via Arctic Shift / Lobste.rs / Product Hunt / V2EX / blog RSS)
- Output digest: `inbox/daily-radar/YYYY-MM-DD.md`
- Deduplication state: `inbox/daily-radar/.state.json` (retains seen items for the past 30 days to avoid repeats)
- Antigravity fallback staging: `inbox/daily-radar/.pending/` (ignored via `.gitignore`)

## Optional Official Reddit OAuth Upgrade

By default, Reddit fetching uses the public registration-free Arctic Shift API (optimized with one-sided `before` reverse-chronological queries + 3x exponential backoff retries). To switch to the official real-time Reddit API (100 req/min, immune to third-party throttling), create a free `script` app at [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps) and export `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET`:

```bash
REDDIT_CLIENT_ID=... REDDIT_CLIENT_SECRET=... agent/bin/ax-radar
```

## Antigravity Fallback Usage

When `ax-radar` falls back due to Codex quota/network errors (or after running `ax-radar --fetch-only`), tell Antigravity directly:

> Read `inbox/daily-radar/.pending/YYYY-MM-DD.prompt.md`, generate the daily digest according to its instructions and write it to `inbox/daily-radar/YYYY-MM-DD.md`, then run `agent/bin/ax-radar --mark-seen inbox/daily-radar/.pending/YYYY-MM-DD.raw.json`.

To schedule automated daily runs at a fixed time later, configure Antigravity `/automation` or macOS `launchd`.

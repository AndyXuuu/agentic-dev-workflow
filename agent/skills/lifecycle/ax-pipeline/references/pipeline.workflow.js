// pipeline.workflow.js — workflow executor template for ax-pipeline
//
// Usage: edit CONTRACT and ROLES, remove unnecessary stages, and pass the entire
// file contents as the `script` argument to the workflow tool.
// Never submit verbatim: every run must start from real Owners and acceptance criteria.
//
// DSH workflow script contract: the only available hooks are phase / log / agent /
// pipeline / parallel, with no filesystem, network, or timers; return a JSON-serializable value.

const CONTRACT = {
  goal: '<one-sentence goal>',
  acceptance: '<observable acceptance criteria>',
  files: ['<expected Owner files to modify>'],
}

// Routing: the lead agent has already classified this as non-Fast-Path; confirm Owner and acceptance boundary only.
const ROUTE_SCHEMA = {
  type: 'object',
  properties: {
    owner: { type: 'string' },
    acceptance: { type: 'string' },
    risks: { type: 'array', items: { type: 'string' } },
  },
  required: ['owner', 'acceptance', 'risks'],
  additionalProperties: false,
}

const VERIFY_SCHEMA = {
  type: 'object',
  properties: {
    command: { type: 'string' },
    passed: { type: 'boolean' },
    evidence: { type: 'string' },
  },
  required: ['command', 'passed', 'evidence'],
  additionalProperties: false,
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    blocking: { type: 'array', items: { type: 'string' } },
    evidence: { type: 'array', items: { type: 'string' } },
    gaps: { type: 'array', items: { type: 'string' } },
  },
  required: ['blocking', 'evidence', 'gaps'],
  additionalProperties: false,
}

// Role -> model routing. Defaults to flash across roles; upgrade here when needed (must be on the session allowlist).
const ROLES = {
  worker: { provider: 'deepseek-official', model: 'deepseek-flash' },
  explorer: { provider: 'deepseek-official', model: 'deepseek-flash' },
  reviewer: { provider: 'deepseek-official', model: 'deepseek-flash' },
}

phase('route')
const route = await agent(
  `Confirm the Owner and acceptance boundary. Contract: ${JSON.stringify(CONTRACT)}. Report facts only; do not implement.`,
  { label: 'explorer', ...ROLES.explorer, schema: ROUTE_SCHEMA },
)

phase('implement')
const impl = await agent(
  `Implement according to the contract, modifying only declared Owner paths. Contract: ${JSON.stringify({ ...CONTRACT, ...route })}. ` +
    `When finished, list modified files and the minimal verification method.`,
  { label: 'worker', ...ROLES.worker },
)

phase('verify')
const verify = await agent(
  `Select the narrowest verification for acceptance ${JSON.stringify(route.acceptance)}, execute it, and report the command and evidence. ` +
    `Do not modify the implementation; report failures truthfully.`,
  { label: 'verifier', ...ROLES.worker, schema: VERIFY_SCHEMA },
)

phase('review')
const review = await agent(
  `Review whether the changes satisfy acceptance criteria and introduce any regression or security risks. Implementation summary: ${JSON.stringify(impl)}; ` +
    `Verification evidence: ${JSON.stringify(verify)}. Report only blocking items, evidence, and uncovered gaps.`,
  { label: 'reviewer', ...ROLES.reviewer, schema: REVIEW_SCHEMA },
)

// Fail closed: never return "done" if verification failed or any blocking finding remains.
if (verify.passed !== true || review.blocking.length > 0) {
  return { status: 'blocked', route, verify, review }
}

return { status: 'done', route, verify, review }

// ── Batch Variant ──────────────────────────────────────────────────────────
// For multiple independent slices (same Owner class, same acceptance shape), use pipeline()
// with no cross-stage barrier:
//
//   const results = await pipeline(
//     slices,
//     (slice) => agent(`Implement slice: ${slice}`, { label: 'worker', ...ROLES.worker }),
//     (impl, slice) => agent(`Verify slice: ${slice}; implementation: ${impl}`, { label: 'verifier', ...ROLES.worker, schema: VERIFY_SCHEMA }),
//   )
//
// Use parallel() only when all branches must complete before continuing; it acts as a barrier.

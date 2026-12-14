#!/usr/bin/env node
// 跨 domain 协调队列（跨会话的持久状态）。设计取自多域工程实践的 Domain 协调队列，
// 但去掉终端探测/wake/Orca 编排——DSH 里 domain 会话是子会话，不需要唤醒。
//
// 任务状态：int 常量 + 字典（0 ready / 1 claimed / 2 published / 3 merged / 4 cancelled）。
// Git 是协作事实源：domain 自己 commit（published 记下 sha），primary 合并后 merge 记录。
// 队列只负责“派活与交接”，不镜像 Git 的提交/测试状态。
//
// 用法：
//   queue.mjs init
//   queue.mjs enqueue --workspace domain-x --id ID-1 --title "…" --spec "…"
//   queue.mjs list [--workspace x] [--status ready|0]
//   queue.mjs next --workspace x
//   queue.mjs claim --id ID-1 --workspace x
//   queue.mjs publish --id ID-1 --commit <sha>
//   queue.mjs merge --id ID-1 --commit <merge-sha>
//   queue.mjs decide --id ID-1 --option <opt> --actor user|owner|primary --rationale "…"
//   queue.mjs cancel --id ID-1 --reason "…"
//   queue.mjs check
//
// 位置：$AX_QUEUE，或仓库根下 .dsh/work-queue.json（默认，应加入 .gitignore）。

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const TASK_STATUS = Object.freeze({ READY: 0, CLAIMED: 1, PUBLISHED: 2, MERGED: 3, CANCELLED: 4 })
const TASK_STATUS_NAMES = Object.freeze({ 0: 'ready', 1: 'claimed', 2: 'published', 3: 'merged', 4: 'cancelled' })
const INTERVENTION_STATUS = Object.freeze({ NOT_NEEDED: 0, PENDING: 1, RESOLVED: 2 })
const INTERVENTION_STATUS_NAMES = Object.freeze({ 0: 'not-needed', 1: 'pending', 2: 'resolved' })

const parseTaskStatus = (value) => {
  if (typeof value === 'number' && TASK_STATUS_NAMES[value]) return value
  const key = String(value).toLowerCase()
  if (/^[0-4]$/.test(key)) return Number(key)
  const found = Object.entries(TASK_STATUS_NAMES).find(([, name]) => name === key)
  if (!found) throw new Error(`非法任务状态：${value}`)
  return Number(found[0])
}
const parseInterventionStatus = (value) => {
  if (typeof value === 'number' && INTERVENTION_STATUS_NAMES[value]) return value
  const key = String(value).toLowerCase()
  if (/^[0-2]$/.test(key)) return Number(key)
  const found = Object.entries(INTERVENTION_STATUS_NAMES).find(([, name]) => name === key)
  if (found) return Number(found[0])
  throw new Error(`非法干预状态：${value}`)
}
const BUSINESS_CLASSES = ['product-behavior', 'payment', 'identity', 'ux', 'policy', 'data']
const DEFAULT_POLICY = {
  automatic_delivery: false,
  interrupt_policy: 'never',
  notification_policy: 'idle-only',
  communication_scope: 'cross-domain-only',
  delivery_mode: 'domain-self-publish',
  domain_sync: 'self-managed',
}

const repoRoot = () => {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
  } catch {
    throw new Error('不在 Git 仓库内：队列需要仓库根来定位 .dsh/work-queue.json')
  }
}

const queuePath = () => process.env.AX_QUEUE ?? join(repoRoot(), '.dsh', 'work-queue.json')
const now = () => new Date().toISOString()

const readQueue = (path) => {
  if (!existsSync(path)) throw new Error(`队列不存在：${path}（先跑 queue.mjs init）`)
  const data = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(data.tasks)) throw new Error(`队列格式错误：${path}`)
  // 兼容旧队列：把字符串状态读时迁移为 int；写回时统一为 int。
  for (const task of data.tasks) {
    task.status = parseTaskStatus(task.status)
    if (task.intervention) task.intervention.status = parseInterventionStatus(task.intervention.status)
  }
  return data
}

const writeQueue = (path, data) => {
  mkdirSync(dirname(path), { recursive: true })
  const tmp = `${path}.tmp-${process.pid}`
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`)
  renameSync(tmp, path)
}

const args = process.argv.slice(2)
const command = args[0]
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at >= 0 && args[at + 1] !== undefined ? args[at + 1] : fallback
}
const require_ = (name) => {
  const value = flag(name)
  if (value === undefined || value === '') throw new Error(`缺少 --${name}`)
  return value
}

const findTask = (queue, id) => {
  const task = queue.tasks.find((item) => item.id === id)
  if (!task) throw new Error(`找不到任务：${id}`)
  return task
}

const transition = (task, from, to) => {
  if (!from.includes(task.status)) throw new Error(`任务 ${task.id} 当前 ${task.status}，不能转为 ${to}`)
  task.status = to
  task.updated = now()
}

const printTask = (task) =>
  `${TASK_STATUS_NAMES[task.status].padEnd(9)} ${task.id.padEnd(28)} ${task.workspace.padEnd(24)} ${task.title}`

function init() {
  const path = queuePath()
  if (existsSync(path)) {
    console.log(`已存在：${path}`)
    return
  }
  writeQueue(path, { version: 1, policy: DEFAULT_POLICY, owner: flag('owner', 'primary'), tasks: [] })
  console.log(`created ${path}`)
}

function enqueue() {
  const path = queuePath()
  const queue = readQueue(path)
  const task = {
    id: require_('id'),
    workspace: require_('workspace'),
    title: require_('title'),
    spec: require_('spec'),
    status: TASK_STATUS.READY,
    created: now(),
    created_by: flag('from', 'primary'),
    claimed_by: null,
    commit: null,
    intervention: {
      type: flag('intervention-type', 'none'),
      status: flag('intervention-type', 'none') === 'none' ? INTERVENTION_STATUS.NOT_NEEDED : INTERVENTION_STATUS.PENDING,
      ...(flag('decision-class') ? { decision_class: flag('decision-class') } : {}),
    },
    decision: null,
  }
  if (queue.tasks.some((item) => item.id === task.id)) throw new Error(`任务 id 重复：${task.id}`)
  queue.tasks.push(task)
  writeQueue(path, queue)
  console.log(printTask(task))
}

function list() {
  const queue = readQueue(queuePath())
  const workspace = flag('workspace')
  const status = flag('status')
  const wanted = status === undefined ? null : parseTaskStatus(status)
  const tasks = queue.tasks.filter(
    (task) => (!workspace || task.workspace === workspace) && (wanted === null || task.status === wanted),
  )
  tasks.forEach((task) => console.log(printTask(task)))
  const pending = queue.tasks.filter((task) => task.intervention?.status === INTERVENTION_STATUS.PENDING).length
  console.log(`\n${tasks.length} / ${queue.tasks.length} 条；待决策 ${pending} 条`)
}

function next() {
  const queue = readQueue(queuePath())
  const workspace = require_('workspace')
  const task = queue.tasks.find((item) => item.workspace === workspace && item.status === TASK_STATUS.READY)
  if (!task) {
    console.error(`${workspace} 没有 READY 任务`)
    process.exit(3)
  }
  console.log(printTask(task))
  console.log(`\n${task.spec}`)
}

function claim() {
  const path = queuePath()
  const queue = readQueue(path)
  const task = findTask(queue, require_('id'))
  if (task.intervention?.status === INTERVENTION_STATUS.PENDING) throw new Error(`任务 ${task.id} 待决策，不能 claim`)
  transition(task, [TASK_STATUS.READY], TASK_STATUS.CLAIMED)
  task.claimed_by = require_('workspace')
  task.claimed_at = now()
  writeQueue(path, queue)
  console.log(printTask(task))
}

function publish() {
  const path = queuePath()
  const queue = readQueue(path)
  const task = findTask(queue, require_('id'))
  transition(task, [TASK_STATUS.CLAIMED], TASK_STATUS.PUBLISHED)
  task.commit = require_('commit')
  task.published_at = now()
  writeQueue(path, queue)
  console.log(printTask(task))
}

function merge() {
  const path = queuePath()
  const queue = readQueue(path)
  const task = findTask(queue, require_('id'))
  transition(task, [TASK_STATUS.PUBLISHED], TASK_STATUS.MERGED)
  const commit = require_('commit')
  task.merge_commit = commit
  task.merged_at = now()
  writeQueue(path, queue)
  console.log(printTask(task))
}

function decide() {
  const path = queuePath()
  const queue = readQueue(path)
  const task = findTask(queue, require_('id'))
  if (task.intervention?.status !== INTERVENTION_STATUS.PENDING) throw new Error(`任务 ${task.id} 没有待决策事项`)
  const actor = require_('actor')
  if (!['user', 'owner', 'primary'].includes(actor)) throw new Error('actor 只能是 user / owner / primary')
  const business = BUSINESS_CLASSES.includes(task.intervention.decision_class)
  if (business && actor === 'primary') {
    throw new Error(`decision_class=${task.intervention.decision_class} 属于业务语义，只能由 user 或 owner 决定`)
  }
  const option = require_('option')
  task.decision = { option, actor, rationale: require_('rationale'), at: now() }
  task.intervention = { ...task.intervention, status: INTERVENTION_STATUS.RESOLVED, type: 'none' }
  task.updated = now()
  writeQueue(path, queue)
  console.log(`${task.id} decided: ${option} by ${actor}`)
}

function cancel() {
  const path = queuePath()
  const queue = readQueue(path)
  const task = findTask(queue, require_('id'))
  transition(task, [TASK_STATUS.READY, TASK_STATUS.CLAIMED, TASK_STATUS.PUBLISHED], TASK_STATUS.CANCELLED)
  task.cancel_reason = require_('reason')
  writeQueue(path, queue)
  console.log(printTask(task))
}

function check() {
  const queue = readQueue(queuePath())
  const problems = []
  const ids = new Set()
  for (const task of queue.tasks) {
    if (ids.has(task.id)) problems.push(`重复 id：${task.id}`)
    ids.add(task.id)
    if (!(task.status in TASK_STATUS_NAMES)) problems.push(`${task.id}: 非法状态 ${task.status}`)
    if (!task.workspace) problems.push(`${task.id}: 缺 workspace`)
    if (!task.spec) problems.push(`${task.id}: 缺 spec（跨会话交接必须自包含）`)
    if (task.status === TASK_STATUS.CLAIMED && !task.claimed_by) problems.push(`${task.id}: claimed 但没有 claimed_by`)
    if ([TASK_STATUS.PUBLISHED, TASK_STATUS.MERGED].includes(task.status) && !task.commit) problems.push(`${task.id}: ${TASK_STATUS_NAMES[task.status]} 但没有 commit`)
    if (task.status === TASK_STATUS.MERGED && !task.merge_commit) problems.push(`${task.id}: merged 但没有 merge_commit`)
    if (task.intervention?.status === INTERVENTION_STATUS.PENDING && !task.intervention.decision_class) {
      problems.push(`${task.id}: 待决策但缺 decision_class`)
    }
  }
  if (problems.length) {
    problems.forEach((item) => console.error(item))
    process.exit(1)
  }
  const counts = Object.entries(TASK_STATUS_NAMES).map(([code, name]) => `${name}(${code})=${queue.tasks.filter((task) => task.status === Number(code)).length}`)
  console.log(`queue OK（${counts.join(' ')}）`)
}

const COMMANDS = { init, enqueue, list, next, claim, publish, merge, decide, cancel, check }

if (!command || !COMMANDS[command]) {
  console.error(
    `usage: queue.mjs <${Object.keys(COMMANDS).join('|')}>\n` +
      `  位置：$AX_QUEUE 或 <repo>/.dsh/work-queue.json（记得加入 .gitignore）`,
  )
  process.exit(2)
}

try {
  COMMANDS[command]()
} catch (error) {
  console.error(error.message)
  process.exit(1)
}

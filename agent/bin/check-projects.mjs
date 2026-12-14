#!/usr/bin/env node
// 校验项目登记表（默认 ~/.dsh/project-registry.yaml）。
//
//   check-projects.mjs                     # 校验默认位置
//   check-projects.mjs path/to/registry.yml
//
// 支持的是刻意收窄的 YAML 子集：顶层 `key: value`，`projects:` 下每项 `- key: value`。
// 不引入 YAML 依赖；一旦格式超出子集就报错，而不是猜。
//
// 检查：版本、字段齐全（id/path/owner）、id/path 唯一、path 是 Git 仓库根。
// 只读派生：逐项目输出 sdd_schema 判定（standard / legacy / unknown）与证据；不写登记表、不改项目。

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const target = process.argv[2] ?? join(homedir(), '.dsh', 'project-registry.yaml')
const REQUIRED = ['id', 'path', 'owner']

const clean = (value) => value.replace(/^['"]|['"]$/g, '').trim()

const parse = (text) => {
  const doc = { version: undefined, projects: [] }
  let current
  for (const [index, raw] of text.split('\n').entries()) {
    const line = raw.replace(/\s+#.*$/, '')
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    const at = `第 ${index + 1} 行`
    const top = /^([a-z_]+):\s*(.*)$/.exec(line)
    if (top && !line.startsWith(' ')) {
      if (top[1] === 'version') doc.version = top[2]
      continue
    }
    if (line.trim() === 'projects:') continue
    const item = /^\s+-\s+([a-z_]+):\s*(.*)$/.exec(line)
    if (item) {
      current = {}
      doc.projects.push(current)
      current[item[1]] = clean(item[2])
      continue
    }
    const field = /^\s+([a-z_]+):\s*(.*)$/.exec(line)
    if (field && current) {
      current[field[1]] = clean(field[2])
      continue
    }
    throw new Error(`${at}: 超出支持的 YAML 子集：${raw}`)
  }
  return doc
}

if (!existsSync(target)) {
  console.error(`缺少登记表：${target}\n从 agent/templates/PROJECT_REGISTRY.example.yaml 复制起步。`)
  process.exit(1)
}

let doc
try {
  doc = parse(readFileSync(target, 'utf8'))
} catch (error) {
  console.error(error.message)
  process.exit(1)
}

const failures = []
const seenIds = new Set()
const seenPaths = new Set()
const sddSchema = new Map()

/**
 * 判定项目的 SDD 结构，供导航与迁移提示；判定结果不写回登记表，也不构成项目例外。
 * @param {string} root 项目根绝对路径
 * @returns {{ kind: 'standard' | 'legacy' | 'unknown', evidence: string }}
 */
const detectSddSchema = (root) => {
  const sdd = join(root, 'sdd')
  if (!existsSync(sdd)) return { kind: 'unknown', evidence: '无 sdd/' }
  const hasDomains = existsSync(join(sdd, 'index/domains.json'))
  const hasModules = existsSync(join(sdd, 'index/modules.json'))
  const legacyDirs = ['domains', 'acceptance', 'architecture', 'work'].filter((name) => existsSync(join(sdd, name)))
  const legacyEvidence = legacyDirs.length
    ? `旧结构目录：${legacyDirs.map((name) => `sdd/${name}`).join('、')}`
    : ''
  if (hasDomains && hasModules && !legacyDirs.length) {
    return { kind: 'standard', evidence: 'sdd/index/{domains,modules}.json，无旧结构目录' }
  }
  const missing = [!hasDomains && 'index/domains.json', !hasModules && 'index/modules.json'].filter(Boolean)
  const evidence = [missing.length ? `缺 sdd/${missing.join('、')}` : '', legacyEvidence].filter(Boolean).join('；')
  return { kind: 'legacy', evidence }
}

if (String(doc.version) !== '1') failures.push(`version 必须是 1，当前 ${doc.version ?? '缺失'}`)

for (const [index, project] of doc.projects.entries()) {
  const label = project.id ?? `第 ${index + 1} 项`
  for (const key of REQUIRED) {
    if (project[key] === undefined || project[key] === '') failures.push(`${label}: 缺字段 ${key}`)
  }
  if (!/^[a-z0-9-]+$/.test(project.id ?? '')) failures.push(`${label}: id 只允许小写字母、数字、连字符`)
  if (seenIds.has(project.id)) failures.push(`${label}: id 重复`)
  seenIds.add(project.id)

  if (project.path) {
    if (!project.path.startsWith('/')) failures.push(`${label}: path 必须是绝对路径`)
    if (seenPaths.has(project.path)) failures.push(`${label}: path 重复`)
    seenPaths.add(project.path)
    let root
    try {
      root = execFileSync('git', ['-C', project.path, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
    } catch {
      failures.push(`${label}: path 不是 Git 仓库：${project.path}`)
      continue
    }
    if (resolve(root) !== resolve(project.path)) {
      failures.push(`${label}: path 必须是仓库根（实际根是 ${root}）`)
    }
  }

  if (project.path) sddSchema.set(project.id, detectSddSchema(project.path))
}

if (failures.length > 0) {
  failures.forEach((item) => console.error(item))
  console.error(`check-projects: FAILED（${doc.projects.length} 个项目）`)
  process.exit(1)
}

for (const project of doc.projects) {
  const schema = sddSchema.get(project.id)
  if (schema) console.log(`  ${project.id}: sdd_schema=${schema.kind}（${schema.evidence}）`)
}
console.log(`check-projects: OK（${doc.projects.length} 个项目：${doc.projects.map((p) => p.id).join(', ') || '空表'}）`)

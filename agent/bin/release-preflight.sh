#!/usr/bin/env bash
# 发布前置扫描：只读地列出项目里"发布通道"的事实来源，供 agent/人对照项目文档使用。
#
#   sh agent/bin/release-preflight.sh <项目根目录>
#
# 不判断对错、不执行任何发布动作；找不到关键文档时退出码 1，提示先补齐或先问用户。
set -u

root=${1:-}
[ -n "$root" ] || { echo "用法: release-preflight.sh <项目根目录>" >&2; exit 2; }
[ -d "$root" ] || { echo "目录不存在: $root" >&2; exit 2; }

cd "$root" || exit 2
missing=0
say() { printf '\n== %s\n' "$1"; }
found() { printf '   %s\n' "$1"; }
note() { printf '   ! %s\n' "$1"; }

say "发布/运维文档"
for f in AGENTS.md docs/RELEASE_PIPELINE.md docs/PRODUCTION_OPERATIONS.md docs/DEPLOYMENT.md docs/RELEASE.md; do
  [ -f "$f" ] && found "$f" || true
done
[ -f docs/RELEASE_PIPELINE.md ] || [ -f docs/PRODUCTION_OPERATIONS.md ] || { note "没有找到发布/运维文档（先问用户流程权威源）"; missing=1; }

say "CI 配置与触发方式"
for f in .gitlab-ci.yml .github/workflows Makefile Jenkinsfile; do
  [ -e "$f" ] && found "$f"
done
if [ -f .gitlab-ci.yml ]; then
  grep -nE "workflow:|rules:|when: *manual|trigger" .gitlab-ci.yml | head -8 | sed 's/^/   /'
fi

say "发布/部署/回滚脚本"
find scripts -maxdepth 3 -type f \( -name "*release*" -o -name "*deploy*" -o -name "*rollback*" -o -name "*install*" \) 2>/dev/null | head -12 | sed 's/^/   /'
[ -d scripts/release ] || note "没有 scripts/release 目录（确认项目用什么方式发布）"

say "门禁与交付清单"
for f in scripts/validate-delivery.mjs sdd/delivery/index.json scripts/verify-scope.mjs; do
  [ -e "$f" ] && found "$f"
done

say "激活信号与回滚（请从文档抄录，勿猜）"
grep -rnE "激活|activation|rollback|回滚|current symlink|pm2 restart|验收信号" docs 2>/dev/null \
  | grep -vE "node_modules" | head -10 | sed 's/^/   /'

say "PR 流程线索（有 MR 才写 MR）"
grep -rnE "merge request|merge_request|pull request" docs .gitlab-ci.yml 2>/dev/null | head -5 | sed 's/^/   /'

if [ "$missing" -eq 1 ]; then
  printf '\n结论: 关键文档缺失，先向用户确认发布通道，再执行任何发布动作。\n'
  exit 1
fi
printf '\n结论: 按上面列出的文档与脚本执行；任何一项与项目文档冲突时以项目文档为准。\n'

#!/bin/sh
# ax-seg 冒烟测试：索引 + 关键查询都必须成功并有输出
set -eu
REPO=${1:?用法: smoke.sh <project-repo>}
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DB=$(mktemp -d)/seg.sqlite
node "$HERE/seg.mjs" index --repo "$REPO" --db "$DB" >/dev/null
node "$HERE/seg.mjs" stats --db "$DB" | grep -q 'nodes:'
node "$HERE/seg.mjs" explain ACC-ADMIN-001 --db "$DB" | grep -q 'ACC'
node "$HERE/seg.mjs" dossier REQ-ADMIN-001 --db "$DB" | grep -q 'dossier:'
node "$HERE/seg.mjs" trace REQ-ADMIN-001 --db "$DB" | grep -q 'trace:'
node "$HERE/seg.mjs" impact commerce-data --db "$DB" | grep -q 'impact:'
node "$HERE/seg.mjs" next --db "$DB" | grep -q 'next'
node "$HERE/seg.mjs" ready ACC-ADMIN-001 --db "$DB" | grep -q 'Result'
node "$HERE/seg.mjs" orphans --db "$DB" | grep -q '合计'
node "$HERE/seg.mjs" search analytics --db "$DB" | grep -q 'analytics'
node "$HERE/seg.mjs" stale --db "$DB" >/dev/null
node "$HERE/seg.mjs" index --repo "$REPO" --db "$DB" --changed | grep -q '"skipped": true'
echo "smoke: PASS ($REPO)"

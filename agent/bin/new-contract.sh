#!/bin/sh
# 从模板生成一份活动契约，减少“每次自创格式”的空间。
#
#   agent/bin/new-contract.sh S1 wallet-freeze [目标目录，默认 docs/contracts]
#   agent/bin/new-contract.sh S2 payment-idempotency /path/to/project/docs/contracts
#
# 生成后由人/Agent 填字段；文件已存在时拒绝覆盖（同主题要么复用、要么显式 supersede）。
set -eu

SELF=$0
while [ -L "$SELF" ]; do
  target=$(readlink "$SELF")
  case "$target" in
    /*) SELF=$target ;;
    *) SELF=$(dirname -- "$SELF")/$target ;;
  esac
done
ROOT=$(CDPATH= cd -- "$(dirname -- "$SELF")/.." && pwd)

usage() {
  echo "usage: $0 <S1|S2> <slug> [target-dir]" >&2
  echo "  S1 -> templates/SDD_SLICE.md, S2 -> templates/SDD_BOUNDARY.md" >&2
  exit 2
}

[ "$#" -ge 2 ] || usage

tier=${1}
slug=${2}
target_dir=${3:-docs/contracts}

case "$tier" in
  S1) template="$ROOT/templates/SDD_SLICE.md"; label='Slice' ;;
  S2) template="$ROOT/templates/SDD_BOUNDARY.md"; label='Boundary' ;;
  *) usage ;;
esac

case "$slug" in
  ''|*[!a-z0-9-]*) echo "error: slug must be lower-case letters, digits, and hyphens" >&2; exit 2 ;;
esac

[ -f "$template" ] || { echo "error: missing template $template" >&2; exit 1; }

target="$target_dir/$tier-$slug.md"
if [ -e "$target" ]; then
  echo "error: $target already exists; reuse it or supersede it explicitly" >&2
  exit 1
fi

mkdir -p "$target_dir"
id="$tier-$slug"

awk -v id="$id" '
  BEGIN { replaced = 0 }
  /^- ID:/ && !replaced { print "- ID: " id; replaced = 1; next }
  { print }
' "$template" >"$target"

echo "created $target ($label Contract, id=$id)"
echo "next: fill owner / goal / acceptance / verification, then set status: accepted"

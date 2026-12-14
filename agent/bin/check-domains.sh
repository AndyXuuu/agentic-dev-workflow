#!/bin/sh
# 校验项目级 domain 登记表（docs/domains.tsv）。
#
#   agent/bin/check-domains.sh [仓库根或 domains.tsv 路径]
#
# 默认在当前目录找 docs/domains.tsv。退出码 0 表示通过，1 表示有失败项。
set -eu

TARGET=${1:-.}

if [ -d "$TARGET" ]; then
  REPO=$(CDPATH= cd -- "$TARGET" && pwd)
  TSV="$REPO/docs/domains.tsv"
else
  TSV=$TARGET
  REPO=$(CDPATH= cd -- "$(dirname -- "$TSV")/.." && pwd)
fi

[ -f "$TSV" ] || { echo "缺少 domain 登记表：$TSV" >&2; exit 1; }

tmp_warn=$(mktemp)
tmp_err=$(mktemp)
tmp_names=$(mktemp)
tmp_paths=$(mktemp)
trap 'rm -f "$tmp_err" "$tmp_warn" "$tmp_names" "$tmp_paths"' EXIT

tab=$(printf '\t')
count=0

while IFS="$tab" read -r domain owner path verify contract rest; do
  case "$domain" in ''|'#'*) continue ;; esac
  count=$((count + 1))
  label="domain [$domain]"

  [ -n "${owner:-}" ] || echo "$label: 缺 owner" >>"$tmp_err"
  [ -n "${path:-}" ] || { echo "$label: 缺 path" >>"$tmp_err"; continue; }
  [ -n "${verify:-}" ] || echo "$label: 缺 verify 命令" >>"$tmp_err"
  [ -n "${contract:-}" ] || echo "$label: 缺 contract（没有就写 -）" >>"$tmp_err"

  case "$domain" in
    *[!a-z0-9-]*) echo "$label: 名称只允许小写字母、数字、连字符" >>"$tmp_err" ;;
  esac

  full="$REPO/$path"
  [ -d "$full" ] || echo "$label: path 不存在或不是目录：$path" >>"$tmp_err"
  case "$path" in
    /*|../*|*/../*) echo "$label: path 必须是仓库内的相对路径：$path" >>"$tmp_err" ;;
  esac

  if [ "$contract" != "-" ] && [ ! -f "$REPO/$contract" ]; then
    echo "$label: contract 不存在：$contract" >>"$tmp_err"
  fi

  # 上下文预算：域规则放 <path>/AGENTS.md，只有 cwd 在该域时才加载
  if [ ! -f "$full/AGENTS.md" ]; then
    echo "$label: 建议补 $path/AGENTS.md（域规则只在该域会话加载，跨域不会读到）" >>"$tmp_warn"
  else
    lines=$(wc -l <"$full/AGENTS.md" | tr -d ' ')
    if [ "$lines" -gt 120 ]; then
      echo "$label: $path/AGENTS.md 有 $lines 行，疑似复制了全局规则（域规则应只写差异）" >>"$tmp_warn"
    fi
  fi

  printf '%s\n' "$domain" >>"$tmp_names"
  printf '%s\n' "${path%/}" >>"$tmp_paths"
done <"$TSV"

# 名称与路径必须唯一
dup=$(sort "$tmp_names" | uniq -d || true)
[ -z "$dup" ] || echo "domain 名称重复：$dup" >>"$tmp_err"

dup=$(sort "$tmp_paths" | uniq -d || true)
[ -z "$dup" ] || echo "多个 domain 指向同一目录：$dup" >>"$tmp_err"

# 嵌套检测：一个 domain 的根不能落在另一个 domain 里面
while IFS= read -r p; do
  [ -n "$p" ] || continue
  while IFS= read -r q; do
    case "$q" in
      "$p"/*) echo "domain 路径嵌套：$p 包含 ${q}（边界没切干净）" >>"$tmp_err" ;;
    esac
  done <"$tmp_paths"
done <"$tmp_paths"

if [ -s "$tmp_warn" ]; then
  sed 's/^/warning: /' "$tmp_warn" >&2
fi

if [ -s "$tmp_err" ]; then
  cat "$tmp_err" >&2
  echo "check-domains: FAILED（$count 个 domain）" >&2
  exit 1
fi

echo "check-domains: OK（$count 个 domain）"

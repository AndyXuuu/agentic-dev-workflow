#!/bin/sh
# 校验 skills/catalog.tsv 与每个 Skill 的结构：
#   目录存在、SKILL.md 存在、frontmatter 的 name 与目录名一致、
#   name 只含小写字母/数字/连字符、description 非空、无重名、无 Codex 专用元数据。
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
CATALOG="$ROOT/skills/catalog.tsv"

[ -f "$CATALOG" ] || { echo "missing catalog: $CATALOG" >&2; exit 1; }

tmp_seen=$(mktemp)
tmp_err=$(mktemp)
trap 'rm -f "$tmp_seen" "$tmp_err"' EXIT

count=0
tab=$(printf '\t')

while IFS="$tab" read -r name category path rest; do
  case "$name" in ''|'#'*) continue ;; esac
  count=$((count + 1))
  label="skill [$name]"

  [ -n "${category:-}" ] && [ -n "${path:-}" ] || echo "$label: catalog row needs category and path" >>"$tmp_err"

  case "$name" in
    *[!a-z0-9-]*) echo "$label: name must be lower-case letters, digits, and hyphens" >>"$tmp_err" ;;
  esac

  if grep -qx "$name" "$tmp_seen"; then
    echo "$label: duplicate catalog entry" >>"$tmp_err"
  else
    printf '%s\n' "$name" >>"$tmp_seen"
  fi

  dir="$ROOT/skills/$path"
  [ -d "$dir" ] || { echo "$label: missing directory skills/$path" >>"$tmp_err"; continue; }
  [ "$(basename "$dir")" = "$name" ] || echo "$label: directory name must equal the skill name" >>"$tmp_err"

  entry="$dir/SKILL.md"
  [ -f "$entry" ] || { echo "$label: missing $path/SKILL.md" >>"$tmp_err"; continue; }

  front=$(awk 'NR==1 && $0!="---" {exit} NR==1 {inside=1; next} inside && $0=="---" {exit} inside {print}' "$entry")
  if [ -z "$front" ]; then
    echo "$label: SKILL.md needs YAML frontmatter" >>"$tmp_err"
    continue
  fi

  fm_name=$(printf '%s\n' "$front" | sed -n 's/^name:[[:space:]]*//p' | head -1 | tr -d '"'"'"' ')
  fm_desc=$(printf '%s\n' "$front" | sed -n 's/^description:[[:space:]]*//p' | head -1)
  [ "$fm_name" = "$name" ] || echo "$label: frontmatter name '$fm_name' does not match directory" >>"$tmp_err"
  [ -n "$fm_desc" ] || echo "$label: frontmatter description is empty" >>"$tmp_err"

  if [ -d "$dir/agents" ]; then
    echo "$label: Codex-only agents/ metadata is not supported" >>"$tmp_err"
  fi
done <"$CATALOG"

if [ -s "$tmp_err" ]; then
  cat "$tmp_err" >&2
  echo "validate-skills: FAILED" >&2
  exit 1
fi

echo "validate-skills: OK ($count skills)"

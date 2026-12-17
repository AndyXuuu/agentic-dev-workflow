#!/usr/bin/env sh
# Zero-latency Git pre-commit gate template (0ms overhead during coding turns; works with any AI agent or human).
# Install: cp ~/agentic-dev-workflow/agent/templates/PRE_COMMIT_HOOK.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
# Override control-plane path via AX_WORKFLOW_DIR (default: $HOME/agentic-dev-workflow).
set -eu

REPO_ROOT=$(git rev-parse --show-toplevel)
BIN_DIR="${AX_WORKFLOW_DIR:-$HOME/agentic-dev-workflow}/agent/bin"

STAGED=$(git diff --cached --name-only --diff-filter=ACMRD)
[ -z "$STAGED" ] && exit 0

# 1. Block unapproved edits to accepted SDD specs/oracles (0ms overhead when no sdd/ files are staged)
if printf '%s\n' "$STAGED" | grep -qE '(^|/)sdd/(slices|specs|contracts)/.+\.md$'; then
  if [ -f "$BIN_DIR/guard-sdd-edits.mjs" ]; then
    node "$BIN_DIR/guard-sdd-edits.mjs" --staged --repo "$REPO_ROOT"
  fi
fi

# 2. Block new internal/ unit tests or internal/ imports (0ms overhead when no test files are staged)
if printf '%s\n' "$STAGED" | grep -qiE '(_test\.go|\.test\.[cm]?[jt]sx?|\.spec\.[cm]?[jt]sx?|(^|/)test_[^/]+\.py|_test\.py)$'; then
  if [ -f "$BIN_DIR/check-flow-tests.mjs" ]; then
    node "$BIN_DIR/check-flow-tests.mjs" --changed --repo "$REPO_ROOT"
  fi
fi

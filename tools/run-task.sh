#!/usr/bin/env bash
# Runs one build task through the Junie CLI, then gates it on the tests and the build.
# Green: the change is committed. Red: Junie gets the failure once more; still red: changes are kept
# uncommitted for review and the script exits non-zero.
# usage: tools/run-task.sh <task number> "<commit title>" "<task text>"
set -euo pipefail

NUM="$1"
TITLE="$2"
TASK="$3"
TOKEN_FILE="${JUNIE_TOKEN_FILE:-$HOME/.config/junie/token}"
LOG_DIR="${TMPDIR:-/tmp}/clutch-or-choke-junie"
mkdir -p "$LOG_DIR"

run_junie() {
  perl -e 'alarm shift; exec @ARGV' "${JUNIE_TIMEOUT_S:-2400}" junie --auth "$(cat "$TOKEN_FILE")" --skip-update-check --task "$1" >"$LOG_DIR/task-$NUM.log" 2>&1 || echo "junie stopped with status $?" >>"$LOG_DIR/task-$NUM.log"
}

gate() {
  npm test --silent >"$LOG_DIR/test-$NUM.log" 2>&1 && npm run build --silent >"$LOG_DIR/build-$NUM.log" 2>&1
}

PREFIX="Task $NUM from docs/TASKS.md. Follow .junie/guidelines.md. "
run_junie "$PREFIX$TASK"

if ! gate; then
  FAILURE="$(tail -40 "$LOG_DIR/test-$NUM.log" "$LOG_DIR/build-$NUM.log" 2>/dev/null)"
  run_junie "${PREFIX}The tests or the build fail after your change. Fix them without weakening the tests. Output:
$FAILURE"
  if ! gate; then
    echo "task $NUM: still red, left uncommitted (logs in $LOG_DIR)" >&2
    exit 1
  fi
fi

git add -A
if git diff --cached --name-only | grep -Ei '\.zst$|\.jsonl$|moments\.local\.json|stl-hackathon-2026-grid-starter' >/dev/null; then
  git reset -q
  echo "task $NUM: licensed GRID data staged, nothing committed" >&2
  exit 1
fi
git commit -qm "feat: $TITLE

Task $NUM by Junie."
echo "task $NUM: green, committed $(git rev-parse --short HEAD)"

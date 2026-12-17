#!/bin/bash
# prepush.sh — kill the future-date trap permanently.
# Every post's date must be BEFORE the last successful Pages build time,
# not just before commit time (site builds with future:false).
# Exit 1 (don't push) if any post date >= last build time.
set -e
# NOTE: if you pipe this script's output, the pipeline hides the exit code.
# Use: ./prepush.sh > /tmp/pp.log 2>&1; rc=$?; or 'set -o pipefail'.
cd "$(dirname "$0")"

# last successful build time, from GitHub Actions
LAST=$(gh run list --workflow=pages-build-deployment --limit=10 --json createdAt,conclusion \
  --jq '[.[] | select(.conclusion=="success")][0].createdAt' 2>/dev/null || echo "")
if [ -z "$LAST" ]; then
  echo "PREPUSH WARN: no successful Pages run found; falling back to newest run"
  LAST=$(gh run list --workflow=pages-build-deployment --limit=1 --json createdAt --jq '.[0].createdAt')
fi
# compare in UTC epoch
LAST_E=$(date -d "$LAST" +%s)
echo "last Pages build: $LAST (epoch $LAST_E)"

FAIL=0
for f in _posts/*.md; do
  # tolerate quoted or bare
  d=$(grep -m1 '^date: ' "$f" | sed 's/^date: *//' | tr -d '"')
  [ -z "$d" ] && { echo "PREPUSH FAIL: no date in $f"; FAIL=1; continue; }
  # Jekyll treats dates with future:false in site timezone
  PE=$(TZ=Europe/London date -d "$d" +%s)
  if [ "$PE" -ge "$LAST_E" ]; then
    echo "PREPUSH FAIL: $f date '$d' ($PE) >= last build ($LAST_E) -> would be excluded"
    FAIL=1
  else
    echo "PREPUSH ok: $f ($d)"
  fi
done
if [ $FAIL -ne 0 ]; then
  echo "Fix dates (set a few minutes before $LAST) then re-run."
  exit 1
fi
echo "PREPUSH: all post dates in the past. Safe to push."

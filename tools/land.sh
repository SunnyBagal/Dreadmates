#!/bin/sh
# For the lead only: tools/land.sh <branch|.> "<message>"
# Merges a branch into this one, checks types, build and every unit test, and only then pushes it to main. A failed check leaves the merge here, unpushed.
cd "$(dirname "$0")/.." || exit 1
export DM_FIRST=1
log=$(mktemp -d /tmp/dreadmates-land.XXXX)
[ -z "$(git status --porcelain)" ] || { echo DIRTY; git status --short; exit 1; }
[ "$1" = . ] || git merge --no-ff -q "$1" -m "$2" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" || { echo CONFLICT; git status --short | grep -E '^(UU|AA|DU|UD)'; exit 1; }
at=$(git rev-parse HEAD)
pnpm install --frozen-lockfile 2>&1 | tail -1
pnpm typecheck >"$log/types" 2>&1 & a=$!
pnpm build >"$log/build" 2>&1 & b=$!
wait $a || { echo TYPES; tail -15 "$log/types"; wait; exit 1; }
wait $b || { echo BUILD; tail -15 "$log/build"; exit 1; }
# Both lists are made before either half starts, for a run writes down new times.
node tools/halves.mjs 1 >"$log/f1" && node tools/halves.mjs 2 >"$log/f2" && [ -s "$log/f1" ] && [ -s "$log/f2" ] || { echo "UNITS (no list of files)"; exit 1; }
npx vitest run $(cat "$log/f1") >"$log/u1" 2>&1 & a=$!
npx vitest run $(cat "$log/f2") >"$log/u2" 2>&1 & b=$!
wait $a; x=$?; wait $b; y=$?
[ $x$y = 00 ] || { echo "UNITS (all of it in $log)"; grep -hE 'FAIL|Error:' "$log/u1" "$log/u2" | sort -u | head -15; exit 1; }
grep -hE 'Tests ' "$log/u1" "$log/u2"
[ "$(git rev-parse HEAD)" = "$at" ] || { echo MOVED; exit 1; }
git push -q origin "$at:main" || { echo PUSH; exit 1; }
git -C "$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")" merge -q --ff-only origin/main
echo "LANDED $(git log -1 --format='%h %s')"

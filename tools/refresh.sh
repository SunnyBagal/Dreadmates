#!/bin/sh
# For the lead only: tools/refresh.sh [commit]
# Puts a commit (main by default) on the owner's localhost:5173. Refuses while somebody is connected, and builds before it stops anything.
play=${DM_PLAY:-/Users/sunny/.t3/worktrees/pirate-king/r3-play}; port=5173; at=${1:-main}
busy() { lsof -nP -iTCP:$port 2>/dev/null | grep -q ESTABLISHED; }
busy && { echo "BUSY: somebody is connected to $port."; exit 1; }
cd "$play" || exit 1
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo DIRTY; git status --short; exit 1; }
was=$(git rev-parse HEAD)
# The page is built beside the one being served, and changes places with it at the end.
back() { git checkout -q --detach "$was"; rm -rf client/dist-next; exit 1; }
git checkout -q --detach "$at" || exit 1
pnpm install --frozen-lockfile 2>&1 | tail -1
pnpm --filter @dreadmates/client exec vite build --outDir dist-next --emptyOutDir >/tmp/dreadmates-refresh.log 2>&1 || { echo BUILD; tail -15 /tmp/dreadmates-refresh.log; back; }
busy && { echo "BUSY: somebody has just connected to $port."; back; }
pid=$(lsof -nP -tiTCP:$port -sTCP:LISTEN)
[ -n "$pid" ] && { kill "$pid"; for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$pid" 2>/dev/null || break; sleep 0.5; done; }
rm -rf client/dist && mv client/dist-next client/dist
env -u DM_TEST PORT=$port SITE="$play/client/dist" DM_LOG="$play/logs/voyages.jsonl" NODE_ENV=production nohup node "$play/server/src/main.ts" >/tmp/dreadmates-server.log 2>&1 &
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do curl -sf "http://localhost:$port/" >/dev/null && { echo "SERVED $(git log -1 --format='%h %s')"; exit 0; }; sleep 0.5; done
echo "NOT UP"; tail -5 /tmp/dreadmates-server.log; exit 1

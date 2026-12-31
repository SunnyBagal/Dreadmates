#!/bin/sh
# Runs a command against a server and a page of this worktree, and stops both afterwards, whatever happens. Build first.
#   PORT=3106 CLIENT=5706 tools/turn.sh share tools/with.sh node tools/proofs/carry.mjs
cd "$(dirname "$0")/.." || exit 1
: "${PORT:?a server port of your own}" "${CLIENT:?a client port of your own}"
DM_TEST=1 PORT=$PORT node server/src/main.ts >/dev/null 2>&1 & s=$!
(cd client && exec node_modules/.bin/vite preview --port "$CLIENT" --strictPort >/dev/null 2>&1) & c=$!
trap 'kill $s $c 2>/dev/null' EXIT INT TERM HUP
i=0; until nc -z localhost "$CLIENT" 2>/dev/null && nc -z localhost "$PORT" 2>/dev/null; do i=$((i + 1)); [ $i -gt 150 ] && { echo 'The server or the page did not start.'; exit 1; }; sleep 0.2; done
URL=http://localhost:$CLIENT "$@"

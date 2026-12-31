#!/bin/sh
# Heavy work takes turns, over every worktree, and the worktrees come up in rotation. See tools/turn.mjs.
#   tools/turn.sh share <command>   browser tests and pictures: two at once, each with its own ports (DM_SLOT)
#   tools/turn.sh unit <command>    simulations of fights. `vitest run` queues by itself
#   tools/turn.sh alone <command>   frame times and anything else that needs a quiet Mac
#   tools/turn.sh model <command>   a voice model or anything else that needs several GB of memory
#   tools/turn.sh status            who runs and who waits
#   tools/turn.sh stats [hours]     where the time went, for each worktree
# A turn ends by itself after 8 minutes (unit 12, model 15). DM_LONG=<minutes> asks for more.
exec node "$(dirname "$0")/turn.mjs" "$@"

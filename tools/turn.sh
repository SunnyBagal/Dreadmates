#!/bin/sh
# Browser work takes turns, over every worktree.
#   tools/turn.sh share <command>   browser tests and pictures: two at once, each with its own ports (DM_SLOT)
#   tools/turn.sh alone <command>   frame times and anything else that needs a quiet Mac
# The first place is the old lock, so `lockf -k /tmp/dreadmates.lock` still keeps its turn.
A=/tmp/dreadmates.lock B=/tmp/dreadmates-2.lock
how=$1; shift
case $how in
  alone) exec lockf -k $A lockf -k $B env DM_SLOT=0 "$@" ;;
  share)
    # lockf answers 75 when the place is taken.
    while :; do
      lockf -k -s -t 0 $A env DM_SLOT=0 "$@"; code=$?; [ $code = 75 ] || exit $code
      lockf -k -s -t 0 $B env DM_SLOT=1 "$@"; code=$?; [ $code = 75 ] || exit $code
      sleep 2
    done ;;
  *) echo "Say share or alone: tools/turn.sh share <command>" >&2; exit 2 ;;
esac

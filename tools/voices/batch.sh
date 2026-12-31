#!/bin/sh
# Speaks a list and then measures it, in turns of four minutes at most with everybody else's in between: tools/voices/batch.sh <design|base> <jobs.json> <outdir>
S=$HOME/dreadmates-speech; HERE=$(dirname "$0"); TURN="$HERE/../turn.sh model"
again() { while :; do "$@"; code=$?; [ $code -eq 3 ] || return $code; done; }
again $TURN "$S/.venv/bin/python" -I "$HERE/speak.py" "$S/$1" "$2" "$3" && again $TURN "$HOME/dreadmates-voices/ears/.venv/bin/python" -I "$HERE/check.py" "$3" "$2"

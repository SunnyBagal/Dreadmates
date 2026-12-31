#!/bin/sh
# Second tries, one turn after another: the small lines no take says clearly, and one scream. tools/voices/again.sh <who-line, such as juno-ult> <seeds, such as 5-12>
D=$HOME/dreadmates-speech; H=$(dirname "$0"); set -e
node "$H/jobs.mjs" lines "$D/lines2.json" 2-3
python3 -I "$H/fit.py" "$D/lines" redo="$D/lines2.json"
"$H/batch.sh" base "$D/lines2.json" "$D/lines"
node "$H/jobs.mjs" screams "$D/screams2.json" "$2" "${1%-*}"
python3 -I -c "import json,sys; p=sys.argv[1]; json.dump([j for j in json.load(open(p)) if j['name'].startswith(sys.argv[2]+'-')], open(p,'w'))" "$D/screams2.json" "$1"
"$H/batch.sh" design "$D/screams2.json" "$D/voices"

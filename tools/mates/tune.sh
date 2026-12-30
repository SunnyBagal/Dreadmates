#!/bin/sh
# Raids with an idle owner and one on the guns, calm and storm: `sh tools/mates/tune.sh`
for a in "8 1 0 guns" "6 1 1 guns" "8 1 0 idle" "6 1 1 idle"; do nice node tests/unit/raid.ts $a | sed 's/"theirs".*"hurt"/"hurt"/;s/} {.*/}/'; done

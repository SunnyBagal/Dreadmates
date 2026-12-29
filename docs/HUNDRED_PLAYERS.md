# Can one server play smoothly with 100 players?

**Not proven yet.** The tools are built and the network numbers are in. The timings (step time, late steps, gaps between updates, the breaking point) need a quiet Mac, and it was busy with other work. Those cells say *not measured yet*.

**What is already clear:**
- **Today's game, 25 crews in rooms of their own:** the network is no obstacle. A player receives 5.1 KB/s with 100 on the server and 6.4 KB/s with 4 (one room, so one fight's luck). Nobody hears about other rooms.
- **One shared sea of 100, everything sent to everyone:** no. It takes 105 KB/s per player, seven times our 15 KB/s target, and far more drawing than our limits allow.
- **One shared sea, sending only what is near:** 8 KB/s while ships are spread out. If all 25 meet in one place it saves nothing.

## Measured

Real connections, 60 inputs a second each, everyone steering, firing, walking or digging. Storm, Cutters, 12-second runs. Every run held 60 steps a second with no faults and nobody dropped.

| 100 players | Down, average player | Down, busiest player | Typical update | Step p50 / p95 / p99, late steps | Update gap p50 / p95 / p99 |
|---|---|---|---|---|---|
| Today: 25 rooms of 4, each with a raider | 5.1 KB/s | 5.3 KB/s | 173 bytes | not measured yet | not measured yet |
| Shared, all to all, spread out | 105 KB/s | 105 KB/s | 3,550 bytes | not measured yet | not measured yet |
| Shared, near only, spread out | 8.3 KB/s | 17.6 KB/s | 164 bytes | not measured yet | not measured yet |
| Shared, near only, one view per player | 6.5 KB/s | 17.7 KB/s | 163 bytes | not measured yet | not measured yet |
| Shared, near only, all in one battle | 107 KB/s | 108 KB/s | 3,627 bytes | not measured yet | not measured yet |

- "Near" is 250 m, let go at 300 m. Beyond that each ship is 7 bytes, four times a second, so its sail still shows on the horizon.
- Players send about 0.5 KB/s. With 200 players spread out, near only, the average is 19.7 KB/s and the busiest gets 41.
- A walking player costs 25 bytes an update and a turning ship 27. Packed tighter, both cost 12. (Measured on their own, not yet in a room.)
- Today's game used 168 MB of memory with 100 players and 131 MB with 4.
- Processor use, and today's game at 20, 40, 200 and more players: not measured yet.

**The shared sea is a rough model.** It uses the game's own steps for moving, sailing, waves, shots, digging and mending. It leaves out raiders, Bo, swords, guns, monsters and boarding, so the real thing will cost more.

## Drawing (an estimate, not a measurement)

Counted from our meshes, another crew's Cutter is 17 draw calls and 28,000 triangles, and each pirate is 1 call and 1,800. A ship with four aboard is therefore about 21 calls and 36,000 triangles, before shadows. We are at about 71 calls and 416,000 triangles, with limits of 150 and 500,000.

- Room for about **two** more crewed ships at full detail.
- 24 more in view would come to about 575 calls and 1.27 million triangles.

## What breaks first

1. **Drawing**, once more than two extra crewed ships are close (estimate).
2. **Network**, at about the same point. A ship and her crew cost about 4 KB/s to follow, so 15 KB/s covers three or four, your own included.
3. **The server's one thread.** All rooms in a server process share it, so it is what will limit today's game. At how many players: not measured yet.

## Recommended design, in order

1. **Keep crews in separate rooms for now,** and do the timed runs below. If one process is not enough, run several, since rooms do not depend on each other.
2. **Cheap distant ships and pirates.** Simple hulls, crew drawn in one batch, nobody below deck. Needed before any shared sea, and it helps raiders too.
3. **Make the room hold many ships.** Today `VoyageRoom`, `Battle` and `Haul` each assume one crew. This is the largest piece of work. Shots, boarding and loot must then work between any two ships.
4. **Send only what is near,** with one Colyseus view per crew shared by its four players, plus the small horizon message.
5. **Pack the numbers tighter** for other people's ships and pirates: about half the bytes.
6. **Update by distance:** the closest few ships 30 times a second, the rest about 10. This is what helps a big battle, where step 4 does not. Not tried yet.
7. **Start at 24 players in a world,** as the game plan says, and raise it only when this tool says it holds. Steer crews apart with many islands, so 25 ships rarely meet.

## Run it

Wait until `uptime` shows a load below about 4. Trust a run only if its `check` shows `others_cores` below 1 and `bot_busy_pct_most` well under 100. It uses port 2608, and each run takes about 40 seconds.

```
# Today's game, up to where it breaks
for n in 4 20 40 100 200 300 400 500; do lockf -k /tmp/dreadmates.lock node tools/load.mjs --players $n; done
# The shared sea
for m in all near near1; do lockf -k /tmp/dreadmates.lock node tools/load.mjs --room world --mode $m; done
for m in all near; do lockf -k /tmp/dreadmates.lock node tools/load.mjs --room world --mode $m --layout crowd; done
# Not affected by load
node tools/load/sizes.mjs; node tools/load/triangles.mjs
```

If 500 still holds, keep going. It is broken when `thread_cpu_pct` nears 100, `steps_per_second` falls below 60, or `update_gap_ms` p99 passes 70 ms, about where the picture's own smoothing runs out.

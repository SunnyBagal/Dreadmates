<img src="assets/icon.svg" width="64" height="64" alt="">

# Dreadmates

A browser pirate game where 1 to 4 friends crew one ship. This is the first prototype: sail to the treasure island, dig up what is buried there, get it past a raider, sell it at the trader's stall, and go again for more. And somewhere off every route lies Widowmaw, a black island with a hoard worth four chests and four guardians asleep around it. Bring a friend.

## Play

```
pnpm install
pnpm dev
```

Open http://localhost:5173 and use **Copy invite link**. A friend on the same network can open that link. Ports 5173 and 2567 must be allowed through your firewall.

| Key | Does |
|---|---|
| WASD, mouse, Space | Move, look, jump or push up in the water. Swim at the ship and hold W or Space to climb aboard, S to let go |
| F | Use whatever the prompt says: the wheel, a cannon, a ladder, the pier, the chest, the bucket. Hold it on the X to dig up all three finds |
| 1 to 4, or the mouse wheel | Empty hands, cutlass, pistol, rifle. Click to swing or shoot, R to reload |
| E | Eat fruit to heal. At the trader, take part of the price in fruit |
| W A S D at the wheel | Hold to speed up, steer, brake and reverse |
| Mouse and click at a cannon | Point the gun and fire. The marks show how far the ball carries. Hold to keep firing as it loads |
| T | Tell Bo, your helmsman, to sail the way you are looking. Look at an island and he docks there. Ashore, T calls the ship to you. Hold T to stop the ship |
| Hold R by a hole below deck | Patch it. The pumps clear a little water once she is tight; past a third, bail |
| F with the bucket | Take it from the front of the mast, fill it below, throw it over the side (or click). Three throws empty her |
| Cmd | Frees the mouse for a screenshot. Click to take it back |
| Esc | Open or close settings, controls, invite and exit |
| V | First or third person |
| B | Calm or storm (prototype only, takes about 25 seconds to build) |
| ` or F3 | Frame times, draw calls, ping and correction size |

Try a bad connection with `COLYSEUS_LATENCY=150 pnpm dev`.

## Check

```
pnpm typecheck
pnpm test          # shared rules
pnpm test:e2e      # real browsers, including 150 ms of delay
```

`URL=http://localhost:<client port> PORT=<server port> node tools/shoot.mjs` takes screenshots, and `PORT=<server port> node tools/measure.mjs` measures frame rate in a visible Chrome window, against a preview build on port 4173 unless `URL` says otherwise. `node tools/triangles.mjs` shows where triangles go, `node tools/sweep.mjs` steps through hours and distances, and `node tools/models.mjs` pictures the held and carried models. All need a server started with `DM_TEST=1`, on ports of its own, so nobody's game is disturbed. `HOUR=23` pictures any scene at night.

`node tools/music.mjs <folder> [tune]` renders the music to WAV files and prints how loud, in tune and in time it is. `node tools/listen.mjs <client port> <server port> <folder>` records it from the running game.

`node tools/load.mjs --players 100` fills a server with players and times both ends. See [a hundred players](docs/HUNDRED_PLAYERS.md).

Page options: `?test=1` exposes a test hook, `?seed=5` fixes the starting wind and waves, `?storm=1` starts in a storm, `?ship=2` sails the Brig instead of the Cutter, `?foe=0` sails without raiders, `?hour=23` sets the hour, `?pace=0` holds full quality on a slow machine. A raider turns up about 9 seconds after you leave an island's waters with a chest aboard, and about 75 seconds after without one.

Read next: [game plan](docs/GAME_PLAN.md), [decisions](docs/DECISIONS.md), [assets](docs/ASSETS.md), [later](docs/LATER.md).

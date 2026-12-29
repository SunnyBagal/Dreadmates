<img src="assets/icon.svg" width="64" height="64" alt="">

# Dreadmates

A browser pirate game where 1 to 4 friends crew one ship. This is the first prototype, at milestone 4: sail to the treasure island, dig up a chest, get it past a raider, sell it to the trader, and go again for a richer one.

## Play

```
pnpm install
pnpm dev
```

Open http://localhost:5173 and use **Copy invite link**. A friend on the same network can open that link. Ports 5173 and 2567 must be allowed through your firewall.

| Key | Does |
|---|---|
| WASD, mouse, Space | Move, look, jump or push up in the water |
| F | Use whatever the prompt says: the wheel, a cannon, a ladder, the pier, the chest. Hold it on the X to dig |
| E | Eat fruit to heal. At the trader, take part of the price in fruit |
| W A S D at the wheel | Hold to speed up, steer, brake and reverse |
| Mouse and click at a cannon | Place the ring where the ball should land, and fire. Hold to keep firing as it loads |
| T | Tell Bo, your helmsman, to sail the way you are looking. Look at an island and he docks there. Ashore, T calls the ship to you. Hold T to stop the ship |
| Hold R by a hole below deck | Patch it. The pumps clear the water once she is tight |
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

`URL=http://localhost:<client port> PORT=<server port> node tools/shoot.mjs` takes screenshots, and `PORT=<server port> node tools/measure.mjs` measures frame rate in a visible Chrome window, against a preview build on port 4173 unless `URL` says otherwise. Both need a server started with `DM_TEST=1`, on ports of its own, so nobody's game is disturbed.

Page options: `?test=1` exposes a test hook, `?seed=5` fixes the starting wind and waves, `?storm=1` starts in a storm, `?ship=2` sails the Brig instead of the Cutter, `?foe=0` sails without raiders. A raider turns up about 9 seconds after you leave an island's waters with a chest aboard, and about 75 seconds after without one.

Read next: [game plan](docs/GAME_PLAN.md), [decisions](docs/DECISIONS.md), [assets](docs/ASSETS.md), [later](docs/LATER.md).

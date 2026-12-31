<img src="assets/icon.svg" width="64" height="64" alt="">

# Dreadmates

A browser pirate game where 1 to 4 friends crew one ship. Pick one of ten pirates, hire others as mates or bring friends. Sail to the treasure island, dig up what is buried there, get it past a raider or board her and take hers, sell it at the trader's stall, and save for the Galleon. And somewhere off every route lies Widowmaw, a black island with a hoard worth eight chests and three guardians asleep around it. Bring a friend.

## Play

```
pnpm install
pnpm dev
```

Open http://localhost:5173 and use **Copy invite link**. A friend on the same network can open that link. Ports 5173 and 2567 must be allowed through your firewall.

| Key | Does |
|---|---|
| WASD, mouse, Space | Move, look, jump or push up in the water. Swim at the ship and hold W or Space to climb aboard, S to let go |
| C, in the water | Dive. You swim the way you look, and Space rises. A breath lasts forty seconds. Down there are reefs, wrecks and sharks |
| F | Use whatever the prompt says: the wheel, a cannon, a ladder, the pier, the chest, the bucket. Hold it on the X to dig up all three finds |
| Q | Your pirate's ability. Rook's grapple, Ember's sticky keg, Nix's slipstream, Tully's bulwark, Gale's wind, Silk's straw man, Saffron's pot, Juno's monkey, Marlow's harpoon, Wick's flare. Esc, **Controls** tells what each does |
| X | Your pirate's ultimate, once it has filled. It fills by helping the crew. Eighteen pairs of pirates do more together: the choosing screen names them and **Controls** says how |
| 1 to 5, or the mouse wheel | Empty hands, cutlass, pistol, rifle, spyglass. Click to swing or shoot, R to reload. Three cuts follow one another |
| Right mouse button | With the cutlass: hold to guard, and click from there to lunge. With empty hands: the spyglass. The wheel zooms, and resting it on something for a second marks it for the crew |
| G | Eat fruit to heal |
| F, at the trader | Sell, then open or close his price list, and buy with 1 to 4. Tab opens it at any time |
| W A S D at the wheel | Hold to speed up, steer, brake and reverse |
| Mouse and click at a cannon | Point the gun and fire. The marks show the distance, and the line ends where the ball meets the sea. Hold to keep firing as it loads |
<<<<<<< HEAD
| T | Tell Bo, your helmsman, to sail the way you are looking. Look at an island and he docks there. Ashore, T calls the ship to you. Hold T to stop the ship. On a raider, T marks her for every gun and Bo goes after her Press T on her again and he closes in, near enough to board. |
| E | Tap: give the mates the order that makes most sense now, which stands in small letters under the compass. Hold: guns, board her, a mate's ability, a mate's ultimate, save the ship, loot, with me or stay here, as you see fit. Lean the mouse and let go. With E held, 1 to 4 choose the mate, and Q and X are the short way to the ability and the ultimate. Bo has neither: the pirates you hire do |
=======
| T | Tell Bo, your helmsman, to sail the way you are looking. Look at an island and he docks there. Ashore, T calls the ship to you. Hold T to stop the ship. On a raider, T marks her for every gun and Bo goes after her |
| E | Tap: give the mates the order that makes most sense now, which stands in small letters under the compass; with nothing to be done there is none. Hold: guns, board her, a mate's ability, a mate's ultimate, save the ship, loot, with me or stay here, as you see fit. Lean the mouse and let go. With E held, 1 to 4 choose the mate, and Q and X are the short way to the ability and the ultimate. Bo has neither: the pirates you hire do |
>>>>>>> 12dba2a
| M | The sea chart: islands, your ship, friends, the wind, what the crew have marked, and raiders and cargo while you can see them. The captain clicks a place and Bo sails there. M or Esc folds it up |
| Hold R below deck | Patch holes, then nail planks over the damage. Planks bring the hull back, patches only stop the leak |
| F with the bucket | Take it from the front of the mast, fill it below, throw it over the side (or click). The prompt counts how many are left |
| Space or C in a sinking ship | Swim out. Or stay, and wake on the next one |
| Hold F when left behind in the water | Give up after two seconds and wake aboard |
| Cmd | Frees the mouse for a screenshot. Click to take it back |
| Esc | Open or close settings, controls, your flag, invite and exit |
| V | First or third person |
| B | Calm or storm (prototype only, takes about 25 seconds to build) |
| ` or F3 | Frame times, draw calls, ping and correction size |

There are four ships: the Sloop, the Cutter and the Brig are free, and the trader sells the Galleon. While you steer with a raider about, a mate keeps the guns; F at his gun gives it to you. Later raiders may come in pairs, hide in smoke, heat their shot or throw a hook over your rail: shoot the man at it, or cut the line with your sword. Cut down a raider's crew and her cargo is yours, but get off before she sinks. On the black island your mates fight as long as you do. The captain's flag flies from the mast: make it under **Your flag**, on the choosing screen or in the Esc panel. On a clear night, look up and hold your gaze on the stars.

Try a bad connection with `COLYSEUS_LATENCY=150 pnpm dev`.

## Check

```
pnpm typecheck
pnpm test          # shared rules
pnpm test:e2e      # real browsers, including 150 ms of delay
```

`URL=http://localhost:<client port> PORT=<server port> node tools/shoot.mjs` takes screenshots, and `PORT=<server port> node tools/measure.mjs` measures frame rate in a visible Chrome window, against a preview build on port 4173 unless `URL` says otherwise. `node tools/triangles.mjs` shows where triangles go, `node tools/sweep.mjs` steps through hours and distances, and `node tools/models.mjs` pictures the held and carried models. `node tools/ables.mjs` plays each ability, `node tools/gunnery.mjs` measures how far shots land from the end of the line, `node tools/duel.mjs` fights raiders with the guns, `node tools/ui/bake.mjs` draws the display's pictures again, and `node tools/skulls/trace.mjs` traces the skulls for the flag. `/flags.html` on the dev page shows every badge and many flags, and `/flags.html?skulls=1` the skulls on every kind of cloth. `node tools/mates/watch.ts [scene] [seed]` writes out what the mates do and why. All that use a browser need a server started with `DM_TEST=1`, on ports of its own, so nobody's game is disturbed. `HOUR=23` pictures any scene at night.

`node tools/music.mjs <folder> [tune]` renders the music to WAV files and prints how loud, in tune and in time it is. `node tools/listen.mjs <client port> <server port> <folder>` records it from the running game.

`node tools/budget.mjs` says in about a minute whether the game is within its budget. `tools/hitches.mjs` names every long frame, `tools/soak.mjs` shows whether anything grows, and `tools/looks.mjs` compares pictures before and after a change.

`tools/server/` holds the server's own tools: `step` times each part of a step, `weigh` weighs what is sent, `line` plays over bad connections, `rough` sends nonsense to your own local server, `rooms` opens and closes rooms, and `soak` plays with four browsers. `tools/crewplay.mjs` plays a crew of up to four with real keys, each over a line of its own. `node tests/unit/crews.ts` fights whole raids with any heroes, and `node tests/unit/lair.ts` the black island with mates.

`node tools/load.mjs --players 100` fills a server with players and times both ends. See [a hundred players](docs/HUNDRED_PLAYERS.md).

Page options: `?test=1` exposes a test hook, `?seed=5` fixes the starting wind and waves, `?storm=1` starts in a storm, `?ship=2` sails the Brig instead of the Cutter (3 the Galleon, 4 the Sloop), `?ads=1` outlines the sponsor slots, `?foe=0` sails without raiders, `?hour=23` sets the hour, `?pace=0` holds full quality on a slow machine. A raider turns up about 9 seconds after you leave an island's waters with a chest aboard, and about 75 seconds after without one.

Read next: [game plan](docs/GAME_PLAN.md), [decisions](docs/DECISIONS.md), [assets](docs/ASSETS.md), [later](docs/LATER.md).

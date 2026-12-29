# Round 2: what the owner asked for after playing milestone 4

Several threads build this at once, each in its own worktree. This page says who owns what, so work meets in the middle. If something here is wrong, say so in your report. Do not quietly do it differently.

## Rules for every thread

- `docs/BUILD_PROMPT.md` still holds, except that swords, guns, monsters and a shop are now in scope. The server decides movement, hits, damage, loot and gold. `shared` stays plain rules. Nothing moves a player more than 10 cm a step beyond their own walking. Create nothing per frame in hot paths. Read `docs/DECISIONS.md` first.
- Smooth first, then feel, then looks. Targets: p95 ≤ 17.5 ms, p99 < 33.4 ms, ≤ 150 draw calls, ≤ 500k triangles, ≤ 15 MB. We are at about 9 ms, 71 calls, 416k triangles. Triangles are the tight one.
- Stay inside your files where you can. In shared files (`main.ts`, `VoyageRoom.ts`, `hud.ts`, `schema.ts`, `index.html`, `style.css`) make small, local additions and put the substance in a file of your own. Do not reformat or reorder what you are not changing.
- Many small, meaningful commits on your own branch, author as set in git config. Each passes `pnpm typecheck` and `pnpm test`. Never weaken a test to make it pass. Do not push, and do not merge into `round-2`: the lead does that.
- Do not touch ports 5173 and 2567, or the checkout at `/Users/sunny/.t3/projects/pirate-king`: the owner is playing there. Run your own server with `DM_TEST=1 PORT=<yours> node --watch server/src/main.ts` and client with `pnpm --filter @dreadmates/client exec vite --port <yours> --strictPort`, and open the page with `&port=<server port>`. Stop only processes you started.
- One Mac runs all of this. Put every browser test run, screenshot batch and frame measurement behind the shared lock so they take turns: `lockf -k /tmp/dreadmates.lock <command>`. Never hold it for more than about three minutes.
- Do not start more threads or agents.
- Look at screenshots of your work (`tools/shoot.mjs`, add shots) and improve what looks poor.
- Do not copy names, art or sounds from Ships 3D, Sea of Thieves, Pirates of the Caribbean or any other work. The owner's pictures show the feel wanted. Ours must be our own drawing. Record any asset or font and its licence in `docs/ASSETS.md`.
- Do not write to `docs/DECISIONS.md`, `README.md` or `docs/LATER.md`. Put the lines you would add in your report.
- Finish with a report: branch and last commit, what works, what you measured, what is not done, lines for DECISIONS and README, anything another thread must know.

## Settled between threads

- `ITEM` (hands, sword, pistol, rifle), `BTN.LOAD` (R reloads a gun in hand, unless there is a hole to mend in reach), and new `LOAD`/`LOOT` kinds are in `shared`.
- `client/src/scene/models/index.ts` holds held and carried things. Boxes for now. Names, sizes and origins are fixed, so use them today and they improve when *Objects* lands.
- `server/src/targets.ts`: whatever can be hurt implements `Targets`. The room keeps a list of them. *Weapons* makes the list and strikes. *Monsters* and *Loot* (powder kegs) each provide one. A thread that needs the list before *Weapons* lands adds `targets: Targets[] = []` to the room itself.
- `CannonSpot.kind` is `'cannon'` or `'mortar'`.

## Who does what

**Objects.** The insides of `client/src/scene/models/`. The compass beside the wheel on both ships, showing the real heading (`shipmesh.ts`). First-person hands on the wheel's spokes that turn with it.

**Ship fight.** `combat.ts`, `battle.ts`, `pilot.ts`, `client/src/fight.ts`, `scene/battle.ts`, `scene/hold.ts`.
1. Cannons fire straight along the barrel. You stand behind the gun, look down it, and the ball goes where it points, dropping in a shallow arc. The gun fades to nearly clear while you aim, with a faint ladder of range marks above the muzzle. In the owner's recording a shot leaves roughly every 1 to 1.5 seconds; reload in about 1.3. Rebalance hull damage and the raider so a fight still lasts 30 to 60 seconds for one player.
2. The present ring-on-the-sea aiming becomes the mortar's. Keep its code and tests working behind `kind: 'mortar'`. No ship carries one yet.
3. When a player takes the wheel and a raider is near, Bo leaves it, walks to the gun that bears, and fires. He changes sides when she does, and takes the wheel back when it is free. He aims well but not perfectly.
4. Holes below glow softly at the edges, enough to find them at once in a dim or flooded hold.
5. Flooding and the bucket. Small leaks still pump out by themselves. Past about a third full they do not: someone takes the bucket from its hook, fills it below (F), and throws it over the side from the deck (click or F). Three throws empty the ship from any level. A flooded ship is slow, up to about half speed.

**Weapons and movement.** `player.ts`, `controls.ts`, new `weapons` files.
1. Climbing back aboard is effortless. In the recording someone falls in, swims at the hull, and is standing on deck about 2.5 seconds later without pressing anything. Swim against any part of the hull holding W or Space and you climb straight up it and over the rail. Walking the ship never snags.
2. Carrying barely slows you: about 0.9 for a chest or barrel. The full chest still sinks.
3. Sword, pistol and rifle on keys 1 to 4 (1 is hands) and the wheel. Flintlocks: the pistol holds two shots, the rifle one. Slow to reload (R), with smoke, flash and kick. Sword swings are quick and generous. Your own hand answers at once and the server decides the hit. Mates cannot hurt each other.
4. Raider crew: two or three stand on her deck, fire muskets now and then when close, and can be shot. Cheap to draw.

**Loot and trade.** `haul.ts`, `loot.ts`, `islands.ts` (Penny Cay), `scene/loot.ts`, `goal.ts`.
1. A sunk raider spills her cargo: several barrels, sometimes a chest, sometimes powder. They float and can be hooked.
2. Loot is chests and barrels. Crates become barrels, unless you see a reason to keep them.
3. Powder keg: rare, sells high, and explodes if shot, struck by a cannonball or dropped into a fire. A blast hurts anyone near and holes any ship it is beside, so it can be floated at a raider.
4. The X hides more: digging brings up the first chest, and two more lie below it, each dug in turn. The others can be barrels or smaller chests. All of it is worth taking, and the ship can hold it.
5. The trader keeps a proper shop: a small building with walls, a roof, a counter, shelves of goods and a sign. He stands inside behind the counter. You can walk in with a barrel in your arms.

**Monsters.** New files, a fourth island in `islands.ts`.
A dark island well off the main route, clearly dangerous from a distance. Its guardians are strong: one player alone will very likely lose, two or three working together win. They are slow to notice, readable before they strike, and give up if you flee to the water or your ship. Its hoard is worth several times an ordinary chest. Our own creature designs, in the game's style. Server-run, synced cheaply, animated on the client. Bo must be able to dock there, and it shows on the compass only once found or when you are near.

**Interface and logo.** `index.html`, `style.css`, `hud.ts`, title screen, logo files.
1. Logo and title lettering in the spirit of the owner's picture: weathered parchment, skull, crossed blades, carved swash capitals. Our own skull and our own lettering, for "Dreadmates". Used on the title screen, the Esc panel and the icon.
2. The top right (compass, wind, speed, Bo, goal, raider) redrawn as one handsome object instead of a stack of grey pills. The bottom left coin and fruit drawn properly, not coloured dots, with a place for barrels aboard and the gun in hand with its shots.
3. Cmd+Shift+4 works during play: the browser's hold on the mouse stops the Mac's crosshair from moving, so let go of the mouse while Cmd is held, without opening the panel, and take it back on the next click. Keys must not stick afterwards.

**Night and speed.** `env.ts`, `ocean.ts`, `sky`, `tools/measure.mjs`.
1. A day that turns to night, on the shared clock. Night is truly dark: a short view, lanterns that matter, moon on the water, stars. A ship without a light is found late.
2. Use the short view to save work: skip drawing what the dark hides, and measure what it saves.
3. Bring triangles and draw calls down in general, to leave room for everything above.

**A hundred players.** `tools/` only, and a written finding.
Can one server run 100 players smoothly? First as today, 25 crews of four in separate rooms, with real connections and real inputs. Then what one shared world with 100 players in 25 ships would cost: build a throwaway simulation of it and measure processor time per step, bytes per player, and what sending only nearby ships saves. Report the measured limit and what would have to change.

**Testing** comes last, on the merged game.

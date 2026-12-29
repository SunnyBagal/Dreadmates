Build the first playable prototype of Dreadmates, a browser pirate game where 1 to 4 friends crew one ship together.

## Goal
I open a link, send it to a friend, and they appear on my deck. We pick heroes, raise the sails, reach an island, dig up a chest, survive an enemy ship in a building storm, and sell the chest to a trader. It must feel smooth, look good, and make us want another round.

When goals conflict: smooth first, then feel, then looks, then number of features.

## Context
- Repo: /Users/sunny/.t3/projects/pirate-king. It has only docs and an icon so far.
- Read first: `docs/GAME_PLAN.md` (the "First prototype" section is the scope, the rest is direction) and `docs/TECH_RESEARCH.md` (decisions, traps, sources). If either is missing, stop and tell me.
- Also read ~/Projects/sunny-brain/AGENTS.md.
- Machine: Apple M1 Pro, Node 26, pnpm 12, no Blender.

## Stack
TypeScript, pnpm workspaces (`shared`, `client`, `server`), Vite, Three.js 0.188 with `WebGLRenderer`, Colyseus 0.18 with `@colyseus/sdk`, Vitest, Playwright. Pin exact versions. No React, no physics engine, no WebGPU, no database. Add another library only if you can say what it saves.

These APIs are newer than your training data may be. Check the installed type files and official docs before using them.

## Architecture rules
1. `shared` holds all game rules as plain code: no Three.js, no DOM. Client and server run the same step function.
2. The server decides movement, hits, damage, loot and gold. Clients send inputs only.
3. Players on a ship are simulated in ship-local space. Their step function never reads the ship's world pose. The server decides when someone changes frame (ship, land, water), and the client smooths the switch.
4. One wave table drives the shader, the client and the server. Sync only ship x, z, heading, speed and flood level. Clients derive height, pitch and roll from the waves. Draw ship and sea at the same render time.
5. Cannonballs are one fire event plus a shared arc. The server does swept hit tests in the target ship's local space.
6. One ship definition in code generates the hull, deck, stations and colliders, so they cannot disagree.
7. Create nothing per frame in hot paths. Pool balls, splashes, smoke and debris. Draw every material and effect once during loading.

## Look
Stylised, warm and bold, like a painted adventure film. Spend detail on the ship, cannons, chests and held items: visible planks, rope, iron bands, worn edges, cloth sails that fill with wind. Characters stay chunky and simple. The sea and sky carry the mood: deep to turquoise water, light through wave crests, foam on peaks and around the hull, a proper wake, a golden low sun and a dark storm. No water inside the ship.

Use Kenney and Quaternius CC0 kits for islands, props and characters. Record every asset and licence in `docs/ASSETS.md`. Do not copy names, art or sounds from Ships 3D, Salty Seas or Sea of Thieves.

## Feel
- WASD, mouse, Space, F to interact, V for first or third person, click to fire.
- The wheel and sails answer your hand instantly even though the ship is heavy.
- Cannons need recoil, smoke, a deep boom, a readable arc and a satisfying hit.
- Being on deck in a storm should feel thrilling, never sickening. Include a camera-motion setting.
- Teach through the world and short prompts. No tutorial screens.

## Build order
Work on branch `prototype-1`. Commit locally after each milestone passes its check.

1. **Foundation:** workspaces, one-command dev start, shared fixed step, test hook (`?test=1`, `?seed=`), and an overlay with frame times, draw calls, triangles, ping and correction size.
2. **The hard part:** sea, ship, sailing, and two networked players walking, jumping, swimming and climbing back aboard. Bring the sea, sky and ship close to final quality.
   **STOP HERE.** Give me the command to run and what to try. Wait for my feedback.
3. **Danger:** four cannons, an enemy ship that sails and fires, holes, flooding, patching, sinking and respawning.
4. **The voyage:** home, treasure and trader islands, digging, carrying, floating loot, one full chest that sinks, selling for gold or food, eating to heal.
5. **The crew:** invite link, hero selection with one of each hero, four abilities (Rook: Grapple, Ember: Skipping Shot, Nix: Slipstream, Tully: Slap Patch), and a captain who can hand over the role.
6. **The mood:** day to night, calm to storm, sound, and a shanty that starts with the anchor and stops dead when the enemy is really in sight. Use a public-domain melody and make a placeholder recording yourself. No downloaded recordings.
7. **Smoothness pass:** adaptive resolution, the worst-case scene, fixes, and a full playthrough.

Anything not listed is out of scope: hired crew, shops, saves, ultimates, swords and guns, other player crews, monsters, phones. Put ideas in `docs/LATER.md`.

## Prove it works
- **Unit tests:** wave height matches the shader's formula, the player step replays identically, flooding, loot and selling.
- **Two-browser Playwright test:** join by link, pick different heroes, sail, dig up the chest and sell it. Fail on any console error or failed request.
- **Network test:** at `COLYSEUS_LATENCY=150`, a player standing still on a moving ship in the storm drifts less than 1 cm in ship-local space, and walking shows no visible snapping. Also try uneven delay, because that setting is steady.
- **Look at it:** take screenshots at each milestone (deck, helm, broadside, island, storm, night), judge them honestly against the Look section, and improve them before moving on.
- **Frame rate:** use headed Chrome with the real GPU, never software rendering. In the worst-case scene (storm, both ships firing, four players), at 1080p:
  - 95% of frame intervals at or under 17.5 ms and 99% under 33.4 ms on a 60 Hz basis
  - 150 draw calls and 500k triangles or fewer
  - Memory and object counts stay flat over 10 minutes
  - Repeat with 4x CPU slowdown as a rough stand-in for a weak laptop, and say clearly that it is not a real one
- **Loading:** 15 MB or less before play, and link to deck in 20 seconds or less.

Report only numbers you measured, with the scene, resolution and machine. If a target is missed, say so and give the cause. Never weaken a test to make it pass.

## Boundaries
- Make ordinary technical choices yourself and note important ones in `docs/DECISIONS.md`. Ask me only about something that changes the game or costs money.
- Ask before pushing, deploying, buying, creating accounts, or deleting anything you did not create.
- If one problem resists three different attempts, stop, explain what you learned, and give me options.

## Finish
Stop after milestone 7 and report: how to run it and play with a friend on the same network, what works, what is weak, measured results against each target, and the three changes that would most improve the fun. Then update sunny-brain following its AGENTS.md, with a project note for Dreadmates and a session note.

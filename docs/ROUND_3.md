# Round 3: milestone 5, and what the owner asked for after playing round 2

Eleven threads build this at once, each in its own worktree, and three testers follow. One lead merges. This page says who owns what. If something here is wrong, tell the lead. Do not quietly do it differently.

The owner's own words are quoted where they matter. Where this page reads them one way and you find a clearly better one, ask the lead first.

## Rules for every thread

- Read first: `docs/DECISIONS.md`, `docs/BUILD_PROMPT.md`, this page. The brief's architecture rules hold. Its "out of scope" list no longer covers computer-run crew, shops, weapons or sharks.
- Smooth first, then feel, then looks, then number of features. Targets at 1080p with four players: p95 ≤ 17.5 ms, p99 < 33.4 ms, ≤ 150 draw calls, ≤ 500k triangles, ≤ 15 MB before play. Create nothing per frame in hot paths. We are at about 9 ms, 85 calls and 262k triangles at worst: do not spend the room carelessly, twelve others share it.
- The server decides movement, hits, damage, loot and gold. `shared` stays plain rules. Nothing moves a player more than 10 cm a step beyond their own walking. What a player's own hand does answers at once.
- Put the substance in files of your own. In shared files (`main.ts`, `VoyageRoom.ts`, `hud.ts`, `schema.ts`, `player.ts`, `index.html`, `style.css`) make small, local additions. Do not reformat or reorder what you are not changing.
- Many small, meaningful commits on your own branch, author as set in git config. Each passes `pnpm typecheck` and `pnpm test`. Never weaken a test to make it pass; when a rule changes on purpose, change its test and say so in your report. **Do not push. Do not merge into `main`.** The lead does the merging.
- Merge `r3-merge` into your branch before you report, and whenever the lead says something you need has landed.
- Do not touch ports 5173 and 2567, or the checkout at `/Users/sunny/.t3/projects/pirate-king`: the owner plays there. Run your own server with `DM_TEST=1 PORT=<yours> node --watch server/src/main.ts` and client with `pnpm --filter @dreadmates/client exec vite --port <yours> --strictPort`, and open the page with `&port=<server port>`. Stop only processes you started, and stop them when you finish.
- One Mac runs all of this, and heavy load makes browser tests fail for no real reason. Put every browser test run, screenshot batch and frame measurement behind the shared lock: `lockf -k /tmp/dreadmates.lock <command>`. Hold it for three minutes at most. While you work, run only the browser tests your change touches. The browser tests use fixed ports, so never run them outside the lock.
- Do not start more threads or agents.
- Look at screenshots of your work (`tools/shoot.mjs`, add shots) and improve what looks poor before you report.
- Our own designs, names, music and sounds only. Record any asset or font and its licence in `docs/ASSETS.md`. No downloaded recordings.
- Do not write to `docs/DECISIONS.md`, `README.md`, `docs/LATER.md` or this page. Put the lines you would add in your report.
- Existing pages and tests open with `?test=1` and expect to land on deck with one press. Anything new before the deck (choosing a hero, a name, a flag) must have good defaults and be skipped in tests unless asked for.
- If one problem resists three different attempts, stop, write down what you learned, and tell the lead.
- **When done, send the lead one message** with `t3_thread_send` (thread id in your prompt): branch and last commit, what works, what you measured, what is not done, tests you changed and why, lines for DECISIONS and README, and anything another thread must know. Then end your turn. The lead may wake you with follow-ups.

## Settled between threads

**In the code already.** `HERO`/`HEROES` (`shared/src/heroes.ts`), `BTN.ABILITY`, `BTN.DIVE`, `ITEM.GLASS`, `LOAD.PLANKS`, and in the synced state: `players[].hero`, `.name`, `.bot`, and `hull`, `planks`, `captain`, `flag`. Fill them in; do not rename them. `held` and `buttons` are one byte and now full: a further button needs the lead.

**Keys.** 1 to 5 choose hands, cutlass, pistol, rifle, spyglass. **Q** ability. **C** dive (never Ctrl: Ctrl+W closes the page). **G** held opens crew orders. T keeps its present meaning. R mends and reloads. E eats.

**Computer-run crew are players fed by a brain.** A mate is a `PlayerState` moved by the same `stepPlayer`, given a `PlayerInput` the server's brain makes up each step. So walking, swimming, carrying, shooting, digging and mending all work by the ordinary rules, and nothing gets special powers. Heroes chosen as computer mates fill free crew slots with `bot` true, and give the place up when a friend joins. Bo is a fifth body and never takes a friend's place.

**The ship's health is two numbers.** `flood` is water, `hull` is timber. A hole costs hull when it is made. Patching stops the leak and gives back only a little. Planks bring the rest back. A worn hull floods faster from later holes. The bar shows `hull`.

**Mending never locks anyone out.** With no planks aboard you can still patch with scrap: slower, and it gives no hull back.

**Losing the ship.** See *Ship*. Others only need to know: afterwards the new ship may be hundreds of metres away, some players may be aboard and others still swimming.

**Gunpowder** is the keg we already have. The trader sells it as well as buying it. Cannons do not use up powder.

**Prices and scarcity** live in one table owned by *Trade*.

**Sounds.** Each thread makes its own effects in `client/src/audio.ts` as small methods. *Music* owns the music and the volume groups, and lands the groups early.

## Who does what

### Lead: `r3-merge` (ports 2700, 5300)
Merges, keeps the game running, settles questions, wakes the testers, reports to the owner. Builds nothing large.

### 1. Crew: milestone 5, `r3-crew` (2701, 5301)
Owner: "Show me all the characters and ships, allow me to select my team. Also add a permanent floating names above every player." and "Create characters with the abilities."
1. A choosing screen before the voyage: the four heroes standing in our own art, turning, each with name, trade and ability in one plain line, and both ships (Cutter and Brig) shown the same way. Pick your hero, your name and your ship. Friends see each other's picks live. One of each hero to a crew.
2. Choose your team: each free place can be left empty or given to a computer-run hero. *Mates* makes them think; you make the choice, the slot and the hand-over when a friend joins or leaves.
3. Four abilities on Q, each with a short cooldown shown on the display. Rook, Grapple: hook a mast, ship, dock, raider or floating chest, then swing or pull. Ember, Skipping Shot: the next cannonball bounces across the water and strikes at the waterline. Nix, Slipstream: a burst of swimming that leaves a current friends can ride, chest and all. Tully, Slap Patch: throw a patch and seal a hole from across the deck. All run in the shared step or by the server's word, never by client claim, and must feel good at 150 ms.
4. The four must be told apart by outline at 40 metres, and move with some character.
5. Names float over every player and mate, always. Readable near and far, never huge up close, dimmed behind walls, the captain marked. One draw call for all of them.
6. A captain, first aboard, who can hand the role to someone else. The captain picks the ship, team and flag.
7. A friend who drops off can come back within two minutes to the same hero and place.
Land the slots, heroes and names early and tell the lead: others wait on them.

### 2. Mates: `r3-mates` (2702, 5302)
Owner: Bo "does roam around in circles when a raider or enemy ships appear, make it smart, make Bo also allow to pick up the loot down there, shoot, when I fall into water come rescue me, or come on the island with me to raid, loot, or defeat enemy." "Allow me to ask Bo to do that work [bailing]." "Make them smart: think all the areas where they need to be smart."
1. Move Bo onto a real player body as settled above, then build one brain that he and the computer-run heroes share. Files of your own (`server/src/brain/`). Decide by scoring jobs a few times a second, act every step, and never think about more than one costly path in a step. Budget: all mates together under 0.5 ms a step.
2. Jobs: steer; fight the ship; man the gun that bears; mend, nearest hole first; bail; gather floating loot; haul up sunk loot; go ashore with you; dig; carry finds back; fight raiders, guardians and sharks with sword and gun; rescue a swimmer by turning the ship or going in after them; pick up someone knocked out; eat when hurt and food can be spared; stow planks; sell when asked.
3. Smart means: they share the work and never two on one job; they put the worst danger first (sinking, then a mate drowning, then the fight, then loot); they come back to what they were doing; they give up on what cannot be reached; they step out of your way on stairs and at stations; they never take a station you are walking to; they run from a lit keg; they back off from a guardian's warned blow; they do not walk a chest into deep water; they are left behind by nobody and leave nobody behind. They are good, not perfect: you should still matter. Each hero leans toward their trade.
4. In a raid Bo must fight with purpose instead of circling: close to a range the guns like, hold a broadside, cross her stern when he can, ease off when we are flooding, run when the hull is nearly gone, and turn back to finish her when she is hurt. Say which he is doing on the display.
5. Orders on **G**: hold for a small wheel, release to choose, number keys work too. Bail, Mend, Guns, Loot, Follow me, Fight, Fetch me, Hold here, As you see fit. Order all of them or the one you look at. An order is obeyed until done, then they go back to thinking. They answer in a few words over their head.
6. Prove it with simulated voyages, no browser: a full trip with two mates and an idle owner; a holed ship; an owner overboard in a storm; the black island with two mates. Count stuck seconds and unfinished jobs.

### 3. Ship: `r3-ship` (2703, 5303)
1. **Bailing follows the water.** "Make emptying the water when filled relative to the water in the boat." A bucket takes out a fixed amount, so a little water is one throw and a full hold about eight for one person. The prompt says how many are left. Two people or a mate clearly halve the time. This replaces the old "three throws from any level".
2. **The bucket shows itself.** "Highlight bucket borders when ship is filled": a clear warm outline round the bucket, seen through the deck when you are aboard, whenever bailing is needed and nobody holds it. Then outline where to fill it and where to throw.
3. **Clear the lower deck.** "Remove the barrels and cube boxes from the lower deck." Both ships. Leave a clean hold, with room for the loot the crew brings aboard.
4. **Damage lasts.** "When boat has taken damage and when patched don't make it go to 100%, make it go less based on the damage." Build `hull` as settled above, with the plank mending. Hits that hole her cost by size. Show it: scars and patched boards on the outside and torn sail at low hull, on ours and the raider.
5. **Going down with her.** "When the ship is sinking allow me to sink with the ship." Standing aboard, you stay aboard while she goes under: water rises past you, light goes green, the deck tilts, and you may swim out at any time. About eight seconds, thrilling and never sickening.
6. **Where the next ship comes.** "When the boat sinks make it respawn on a different location. If I am not doing something, e.g. swimming, make me respawn with the ship, but if I am swimming or carrying stuff in the water, don't make me respawn." So: the new ship appears somewhere else in open water, 150 to 350 metres off, clear of rocks, raiders and shallows. Whoever went down with her, is knocked out, or has not touched a key for several seconds wakes aboard. Whoever is swimming, diving, carrying or ashore stays exactly where they are with what they hold. They see where the new ship lies, Bo brings her to them, and holding F for two seconds gives up and wakes aboard (dropping what they carry). A lone player is never stuck.

### 4. Guns: `r3-guns` (2704, 5304)
1. "Fix the cannon aiming system: the lines, the numbers, and shooting and all of that." First find out what is wrong by playing it: fire at floats at 25, 50, 75, 100 and 150 metres in calm and storm, at rest and under way, and compare where each mark says with where the ball lands. Then rebuild the aiming so it is true and easy to read. The owner likes seeing down the barrel and the ball going where it points.
   Wanted: one clean picture, not a ladder of floating numbers. A thin faded arc for the first stretch, a mark on the water where this shot would land, and one number, its distance. With a raider near the line, her distance too and a small lead mark that is right for both ships' speed. The mark turns warm when the shot would strike. The marks must agree with the landing within 2 metres at 100 metres in a calm, and the picture must not swim when the ship rolls. Works the same for all four guns and both ships.
2. Shooting: instant answer, clear loading progress, no swallowed clicks, balls you can follow, splashes you can correct from, a hit you can feel and hear. Check held fire, both sides, extreme angles, a gun half under water, and 150 ms.
3. "Add a monocular to all the live players": the spyglass on key 5, and by holding the right mouse button with empty hands. A brass tube in the hand and at the eye, a round view with a soft dark edge, steady in a storm, three steps of zoom on the wheel. It shows distance to what you look at and, held on something for a second, marks it for the whole crew for 20 seconds: raider, loot, island, swimmer, shark. Others see you raise it.
4. Keep a fight at 30 to 60 seconds for one player, and re-tune with *Ship*'s hull.

### 5. Blades: `r3-blades` (2705, 5305)
1. "Fix the sword fighting style, its drawing and its combat." A cutlass worth holding, in first and third person, in our own shapes: a real draw from the belt; three different cuts that chain in rhythm, the third slower and heavier; a guard on the right mouse button that turns most blows from the front, and turns all of one if raised just in time; a short lunge. Good arcs and wrists, weight, a thin trail, a brief hold on contact, sparks on steel, a flinch on the one struck. The hit is where the blade is, judged by the server at the moment the striker saw.
2. "Improve on the sword swinging sound": three different swings, draw and sheathe, steel on steel, on wood, on flesh, and a turned blow. Not the present hiss. Vary each a little.
3. "Make pistol damage very less": about a third of today's, so it finishes and interrupts but does not win a fight. Keep it quick and pleasant. The rifle stays the hard hitter.
4. "Allow players to shoot and draw sword while in the water": fight while swimming on the surface, with slower swings, a spare hand paddling, and powder that works only with your head out. Under water only the blade works. *Sea* owns moving under water; you own what the hands do there.
5. Enemies fence back: raiders draw cutlasses when you board or come near. Boarding her by swimming or by jumping across must work, and taking her deck with all her crew down should be worth it: she strikes her colours and her cargo is yours without sinking her.
6. Rerun and re-tune `tests/unit/guards.test.ts` for the new numbers: one careful player usually loses to the black island, two usually win.

### 6. Sea: `r3-sea` (2706, 5306)
1. "Create the underwater world now, there shouldn't be too much, but the player should be able to swim underwater." Swimming becomes three-dimensional: C goes down, Space comes up, looking down and swimming goes down too. In the shared step, exact on replay, no snap at the surface, right under the hull and beside a pier. The ship passes over you safely. Carrying the full chest up from the bottom is slow work and possible.
2. About 40 seconds of breath, bubbles, a soft warning, then slow harm, never a sudden death. Breath shows only under water.
3. The look: green and blue depth, shafts of light, drifting specks, the surface seen from below, the hull above you, sound going dull, very dark at night. Sand, rock, weed and coral near islands only, a few shoals of fish, one wreck or two with a coffer or planks inside. Small and good, not large and empty. Off the islands it falls away to darkness. Sunk chests lie there and can be swum down to as well as hauled.
4. "Add very less sharks, not too many": at most two near a crew, often none, more likely by wrecks and blood in the water. Seen before they strike: a fin, a circle, a turn, then a rush you can dodge or meet with a blade. They break off when hurt. They never come into the shallows and never kill in one bite. Sharks go in the room's `targets` list.
5. Budget: under water must cost no more than above it, because what is above can be left out.

### 7. Trade: `r3-trade` (2707, 5307)
1. **Food heals less.** "Food shouldn't increase this much of health." About 15 a bite instead of 40, so a fight is not undone by lunch.
2. **Planks.** Bundles float on the open sea, more after a sinking, lie in wrecks and are sold by the trader. Carried in the arms or hooked from deck, then stowed in the ship's store, which holds few. *Ship* uses them up.
3. "Make it so that trader will trade money for food, repairing planks, gunpowder." Gold finally buys something. Walk to the counter and press F: a simple board of what he buys and sells, prices plain, one press each, usable with keys only. What you buy is handed to you or carried to your ship. Selling must stay as quick as today.
4. "The food and repair planks availability should not be that many." The larder starts with two fruit and holds five. He keeps a small stock that comes back slowly. Little on the islands. A careful crew should feel short now and then, and never be stuck with no way on.
5. One table for all prices, and a short simulated run of ten voyages showing gold, food and planks over time, for a good crew and a poor one. Send that table with your report.
6. Give gold one larger aim: earning the Brig, bought from the trader. `?ship=2` still works for tests. Settle with *Crew* how the choosing screen shows a ship not yet earned: no accounts, so it lasts for this voyage and in the browser's own storage.

### 8. Display: `r3-look` (2708, 5308)
1. "Make the all health bar look rusty, noisy, grainy, and with better design and text, make it have that pirates feeling." Worn iron and old brass frames, rivets, scratches, grain and rust in the metal, a rich uneven fill like old paint or rum in glass, chipped edges. Drawn by us, as one small baked picture sheet, not filters running every frame. The ship, you, each mate, and new ones: hull and water as two readings on one ship bar, breath, ability cooldown, planks.
2. Better lettering that still reads in a storm at 960 wide and at 2560.
3. "Make the food icon better on the bottom left": a proper drawn fruit, and matching ones for planks, gold, powder and barrels, in the look of an old engraving coloured by hand. The owner disliked cartoon icons before, so no flat dots, thick outlines or emoji.
4. The whole display as one set: the compass, prompts, warnings, crew orders wheel (*Mates*), trade board (*Trade*) and choosing screen (*Crew*) should share your frames and letters. Land a small set of CSS classes and the picture sheet early, tell the lead, and polish the others' screens at the end.
5. Nothing may cover the middle of the view, and it must cost next to nothing to draw.

### 9. Flag and stars: `r3-flag` (2709, 5309)
1. "Allow users to customise their flag: colour, logo, design, name." A flag maker reached from the choosing screen and the Esc panel: pattern, two or three colours, a badge from at least twelve of our own (skull, crossed blades, kraken, hourglass and so on), its size and place, and a crew name on it. Live view of the cloth waving. Sensible random button. The captain's flag flies, everyone sees it, it survives a reload.
2. The flag flies from both ships' mastheads with a proper cloth ripple in the true wind, reads at 60 metres, and shows at the title. The server checks the text: short, known values only, name length capped, drawn as text and never as markup. A little of its colour on the sail or pennant is welcome. Raiders get their own flag from the same maker.
3. "Make constellations appear on the night sky linked with line." Six to eight of our own sailors' constellations (an anchor, a kraken, a ship, a hook, a skull and so on), true stars joined by faint fine lines, that fade in as night deepens, turn slowly with the sky, hide behind cloud and storm, and name themselves softly when you look at one for a moment. One always marks true north, so a crew can steer by it. One draw call.

### 10. Music: `r3-music` (2710, 5310)
"Add a background theme song while sailing, and while fighting make an intense theme but not too intense, then when there is no fighting add shanties."
1. All made in code, nothing downloaded: melodies of our own or old public-domain ones, named with their source in `docs/ASSETS.md`. It must sound like instruments, not beeps: a squeezebox, fiddle, plucked strings, low drum, stamping feet and a rough crew of voices singing "oh" and "hey". Spend your time here; judge it by rendering to a file and looking at level, spectrum and rhythm, and say plainly that you cannot hear it.
2. A sailing theme under way, gentle, with room in it. A battle theme with drums and low strings that rises with the danger and never drowns out a cry or a cannon. Shanties once a fight is over and on quiet stretches, starting with the anchor, and stopping dead when a raider is truly in sight. Quiet at night, thin and strange near the black island, dull under water, silent now and then.
3. Changes fall on the beat and never click. Everyone in a crew hears the same tune at the same place, from the shared clock.
4. Volume groups for music, effects and voices, with sliders in the Esc panel, music starting at a modest level. Land these early.
5. Under 1% of a core, made off the main thread or ahead of time. No frame over 20 ms from starting a tune.

### 11. Speed: `r3-speed` (2711, 5311)
Starts now on the game as it is, then again on the merged game.
1. Find where the time goes: a measured list of costs per frame and per system, by scene, in Chrome's own profiler, ordered by size. Then fix the largest first, one commit each, with before and after.
2. The long-known problem: several pages opening at once can take 25 seconds or more. Find the true cause and cut it. Smaller first download (the game code is 1.1 MB), shaders made ready without blocking, nothing loaded before it is needed.
3. The ten-minute check, never yet done: memory, object counts and frame times flat with four players sailing, fighting and sinking.
4. Uneven frames matter more than averages: hunt every frame over 20 ms and name its cause. A slow-laptop run at 4 and 6 times slowdown.
5. A guard others can use: `tools/budget.mjs`, one minute, that fails when a scene goes over its budget.
Do not change how the game looks or plays.

### 12. Server: `r3-server` (2712, 5312)
Starts now on the game as it is, then again on the merged game.
1. Measure the server step by part, with four players, full mates, a raider, guardians and loot. Target under 2 ms for the slowest one in a hundred. Watch the brains and sharks as they land.
2. Send less: do not send what the dark or distance hides (measured before at about 46% less for a lone player), and send what is idle rarely. It must also stop a cheat from seeing it. Nothing may pop in.
3. Bad connections: 150 and 250 ms, uneven delay, 3% loss, a two-second gap, a tab left in the background, a player who reloads mid-fight. List what breaks and fix what is the network's fault.
4. Rough hands: malformed messages, floods of messages, impossible inputs, very long names and flags. The room must survive and nobody else notice.
5. Rooms close and free their memory. A hundred rooms opened and closed leave nothing behind.

## Testers

They wait until the lead wakes them with a commit. Each plays with real keys and mouse, writes down what happened with a picture, fixes clear bugs in small commits on their own branch, and sends the lead a list of anything that would change how the game plays. A failing test gets a cause, never a shrug about a busy Mac. They play first and read the code second.

- **A. Alone at sea, `r3-test-solo` (2721, 5321).** One player, Bo and computer mates, both ships. The owner's 22 points one by one, each marked works, partly or broken with proof. Then a whole evening: sail, raid, sink, swim, dive, trade, black island.
- **B. Four friends, `r3-test-crew` (2722, 5322).** Two to four browsers, good and bad connections, joining and leaving mid-fight, two people grabbing one thing, and every place where two threads' work meets: a keg beside a bailing mate, diving under a sinking ship, selling while someone buys, a hero given up while climbing. Also finish what round 2's testing left: the sea fight with two players.
- **C. A newcomer's eye, `r3-test-feel` (2723, 5323).** Plays as someone who has never seen it and read nothing. What is unclear, ugly, dull, unfair, sickening or slow? Screenshots of every screen and scene judged against the Look section. Ends with the ten changes that would most improve the fun, and makes the small ones.

## Further ideas, only after your own list is done and merged

Two on the capstan raise the anchor faster. A ramrod while the rifle loads. A "look there" ping. A short tally at the end of each voyage: gold, hits, rescues, and one funny honour each. A second raider captain who fights differently. Ladders at the piers. A fishing line. Anything else goes in your report for `LATER.md`.

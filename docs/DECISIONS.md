# Decisions

**Own player uses Colyseus' reconciler; everything else uses our own timeline** (`client/src/timeline.ts`). The installed `Predict` interpolation reads an unsmoothed clock, and it cannot blend someone who moves from ship space to water. Ours plays ship, sea and crew from one smooth clock, so a ship is never drawn against another moment's waves.

**Frames are numbered 0 (ship), 1000 (water) and 2000 (land).** A frame change looks like a jump of 1000 units or more to the reconciler, so it cuts cleanly. The renderer then glides the difference in world space.

**In the water, y is measured from the wave surface.** The swimming step needs no wave or ship data, so it replays exactly. Swimmers bob because the drawing adds the wave back.

**Hands on a station are part of the player.** The wheel angle, sail and anchor live in the player's predicted state while they hold them, so they answer at once. The server copies them to the ship.

**The ship syncs its controls too** (wheel, sail, trim, anchor), beyond the five fields in the brief, because everyone must see them move. Height, pitch, roll and turning are still worked out from the waves and heading.

**Every ship comes from one definition** (`shared/src/ship.ts`). The crew starts on the Cutter (level 1, 14.5 m). The first ship built is kept as the Brig (level 2, 24.5 m) and opens with `?ship=2` until there is a way to earn it. The rules, the mesh and the sea's cut-out all take a definition, so the enemy ship can use them too.

**The ship drives like a car, with Black Flag's rules on top.** W gathers speed while held, S brakes and then goes astern, A and D steer only while held. W lets the sail out and S takes it in, unless a mate is on the sail. Let go and she runs on at a cruise, and Bo takes the wheel. She turns tightest at about half speed. Wind helps or hinders by about a third and never stops her. In third person the wheel gives a wide chase view of the whole ship.

**The drawn wheel turns one and a half times to hard over.** It now gets there in half a second, and more turns than that only blurred.

**Collision eases, it never teleports.** Nothing may move a player more than 10 cm in a step beyond their own walking. A test jumps from 2,500 places on each ship to hold us to it.

**Below deck the third-person camera is kept in a room, not cast along a ray.** Ceilings are too low for a ray: it always ended up inside the player's hat.

**Cannons aim like a mortar.** You place a ring on the sea and the powder is measured to suit, from 14 to 170 metres and 54 degrees to each side. The view rises over the ship's side so distance can be judged, and our own sails are hidden meanwhile. Roll and speed are allowed for, so the ball lands where the ring was. Leading a moving target is still the skill. The raider keeps to 85 metres and a narrower swing.

**Bo steers whenever nobody else does.** T sends him the way you look, holding T stops the ship. He hauls the anchor, trims the sail, passes rocks and, when a raider is near, lies alongside with the guns bearing. An order during a raid means leave her. He uses the same seamanship as the enemy captain (`server/src/pilot.ts`), and takes no crew slot.

**Repairing has its own key (R) and only works from below.** It used to share F and reach through the deck, right beside the cannons.

**Your own gun answers at once; the ball waits for the server.** Recoil, fire and sound play on the click. The ball appears when the server's shot arrives. Hits, splashes and holes are only ever the server's word.

**The enemy lies alongside a moving ship and circles a stopped one.** She keeps up with a ship at full sail, but slows as she floods, so a hurt raider can be left behind. Her first shots go wide and then she finds the range. She hits about four times in ten. In simulated fights a ship nobody tends stays up for at least 50 seconds.

**Water below pumps itself out once every hole is closed.** A separate bailing job would be dull for a crew of one.

**Losing the ship costs time, not the evening.** The crew swim for a few seconds and wake on a new ship in the same place. The raider leaves and another comes in under a minute.

**Health is kept off the player's predicted state.** Otherwise every wound would look like a correction to the smoothness meter.

**Raiders sail a repainted Cutter without a hold.** Nobody can board her yet, so what cannot be seen is not built.

**All sound is made in code** (`client/src/audio.ts`). No files to load or credit.

**No rigging nets.** They hung across the gunners' view. Two plain stays each side sit aft of the last cannon.

**Esc closes the panel but cannot hand the mouse back.** Browsers only allow that on a click or another key, so play resumes at once and the next click or key captures it.

**The correction meter needs `warnOnDivergence`.** Without it the SDK never fills in `lastCorrection`, so our meter read zero whatever happened. Correction figures from before this change mean nothing.

**Barrels and crates have no collision.** They are dressing, and on a small ship they only got in the way.

**The hold is part of the deck step, not a separate space.** Solids have an underside, so cannons on deck do not block someone below. Its lantern light is painted into the wood, which costs nothing to draw.

**The crow's nest sits above the yard**, not below it as first drawn, so the set sail never blocks the lookout's view.

**The sea is blended over what is below it.** Sunk things fade to the water's colour in their own shader (`client/src/scene/water.ts`), so there is no depth pass and no second render. The sky dome's lower half supplies the deep.

**The sea is cut out of the hull in its shader, not with a depth-only lid.** A lid would also hide smoke, spray and players behind it. The cut uses the same hull formula as the mesh.

**The crew are modelled and animated in code for now.** The CC0 pirates checked were 11,000 to 12,600 triangles against a budget of 1,500, and had no steering, climbing or swimming. The islands do use a kit.

**60 steps and inputs a second, 30 state updates a second.** Measured at about 4.6 KB/s down per player with four aboard.

**The server's test commands only exist with `DM_TEST=1`.** The weather key (B) is open to everyone for this prototype and should go when weather becomes part of the voyage.

**Land is a third frame: world x and z, with y measured from the resting sea.** Walking ashore needs no wave or ship data, so it replays exactly, as swimming does. Only the server moves anyone between frames, and the client glides the difference. Water turns to land where you can stand, a little deeper going out than coming in, so wading never flickers. Trees, posts and boxes share one 10 cm budget a step, so the "never teleports" rule holds ashore too.

**One height formula per island does everything.** Walking, the ship going aground, the mesh, the dig sites and where props stand all read `groundHeight`, so what you see is what you stand on.

**The sea is calm near islands.** `shelter` is part of the shared wave formula and of its shader copy, so a ship at a pier, a swimmer and the picture agree. It also makes docking safe in a storm.

**Harbours are havens.** Raiders are not sent within 40 m of an island's shore, and one who follows you there turns away and leaves. So nobody can be trapped at a dock, and the danger is on the crossing. The first raider comes about nine seconds after you leave harbour with a chest aboard; without one, about 75 seconds after leaving.

**Bo knows the islands.** Look at one and press T: he sails there, keeps off rocks and shallows, and lays her alongside. The last few metres are warped in on a fixed curve, because steering a sailing ship to a stop beside a pier was slow and sometimes missed. Pressing T ashore calls the ship to you, so nobody is left behind.

**One rule decides what F does.** `handy` in `shared/src/loot.ts` is what the server acts on and what the prompt is written from, so they cannot disagree. On deck you must face loot to lift it, because levers and guns share the key. Ashore you need not.

**The purse and the larder belong to the crew.** Four purses would mean four people arguing at one counter. Eating is E, takes 1.3 seconds and heals 40.

**The full chest sinks, everything else floats.** Let go of it in deep water, or lose the ship, and it lies on the bottom under gulls and bubbles until it is hauled up from a ship or a swimmer above. Losing the ship therefore costs time, not the chest.

**Each sale gives the next map.** The X moves to another of five spots, and each chest is worth 50 gold more. Gold buys nothing yet.

**The kit's paint is baked into its corners.** Kenney's models share one small colour sheet. Reading it once and warming the colours toward our sunset lets a whole island's props draw in one call each for large and small, with no texture. The reader is forty lines instead of a loader.

**Pinned versions:** see each `package.json`. The dev start uses pnpm and Node's own TypeScript support, so there is no extra runner.

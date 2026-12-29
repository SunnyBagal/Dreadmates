# Decisions

**Own player uses Colyseus' reconciler; everything else uses our own timeline** (`client/src/timeline.ts`). The installed `Predict` interpolation reads an unsmoothed clock, and it cannot blend someone who moves from ship space to water. Ours plays ship, sea and crew from one smooth clock, so a ship is never drawn against another moment's waves.

**Frames are numbered 0 (ship) and 1000 (water).** A frame change looks like a 1000-unit jump to the reconciler, so it cuts cleanly. The renderer then glides the difference in world space.

**In the water, y is measured from the wave surface.** The swimming step needs no wave or ship data, so it replays exactly. Swimmers bob because the drawing adds the wave back.

**Hands on a station are part of the player.** The wheel angle, sail and anchor live in the player's predicted state while they hold them, so they answer at once. The server copies them to the ship.

**The ship syncs its controls too** (wheel, sail, trim, anchor), beyond the five fields in the brief, because everyone must see them move. Height, pitch, roll and turning are still worked out from the waves and heading.

**The sea is cut out of the hull in its shader, not with a depth-only lid.** A lid would also hide smoke, spray and players behind it. The cut uses the same hull formula as the mesh.

**The crew are modelled and animated in code for now.** The CC0 pirates checked were 11,000 to 12,600 triangles against a budget of 1,500, and had no steering, climbing or swimming. Kits are still planned for the islands.

**60 steps and inputs a second, 30 state updates a second.** Measured at about 4.6 KB/s down per player with four aboard.

**The server's test commands only exist with `DM_TEST=1`.** The weather key (B) is open to everyone for this prototype and should go when weather becomes part of the voyage.

**Pinned versions:** see each `package.json`. The dev start uses pnpm and Node's own TypeScript support, so there is no extra runner.

# Decisions

**Own player uses Colyseus' reconciler; everything else uses our own timeline** (`client/src/timeline.ts`). The installed `Predict` interpolation reads an unsmoothed clock, and it cannot blend someone who moves from ship space to water. Ours plays ship, sea and crew from one smooth clock, so a ship is never drawn against another moment's waves.

**Frames are numbered 0 (ship), 1000 (water) and 2000 (land).** A frame change looks like a jump of 1000 units or more to the reconciler, so it cuts cleanly. The renderer then glides the difference in world space.

**In the water, y is measured from the wave surface.** The swimming step needs no wave or ship data, so it replays exactly. Swimmers bob because the drawing adds the wave back.

**Hands on a station are part of the player.** The wheel angle, sail and anchor live in the player's predicted state while they hold them, so they answer at once. The server copies them to the ship.

**The ship syncs its controls too** (wheel, sail, trim, anchor), beyond the five fields in the brief, because everyone must see them move. Height, pitch, roll and turning are still worked out from the waves and heading.

**Every ship comes from one definition** (`shared/src/ship.ts`). A new crew starts on the Sloop (level 4). The Cutter (level 1, 14.5 m) and the Brig (level 2, 24.5 m) are free as well, and the Galleon (level 3, 32 m, thick oak, slow to turn) is what gold is for. `?ship=1` to `?ship=4` open them for tests. The rules, the mesh and the sea's cut-out all take a definition, so the enemy ship can use them too.

**The ship drives like a car, with Black Flag's rules on top.** W gathers speed while held, S brakes and then goes astern, A and D steer only while held. W lets the sail out and S takes it in, unless a mate is on the sail. Let go and she runs on at a cruise, and Bo takes the wheel. She turns tightest at about half speed. Wind helps or hinders by about a third and never stops her. In third person the wheel gives a wide chase view of the whole ship.

**The drawn wheel turns one and a half times to hard over.** It now gets there in half a second, and more turns than that only blurred.

**Collision eases, it never teleports.** Nothing may move a player more than 10 cm in a step beyond their own walking. A test jumps from 2,500 places on each ship to hold us to it.

**Below deck the third-person camera is kept in a room, not cast along a ray.** Ceilings are too low for a ray: it always ended up inside the player's hat.

**Cannons fire straight along the barrel.** The ball leaves at 75 m/s and drops in a shallow arc, so you look down the gun and hold it higher for distance. The aim stays level with the horizon while the ship rolls, and the ball keeps the ship's own way, so only the difference between the two ships has to be led. Loading takes 1.3 seconds. The old aiming, a ring placed on the sea, is kept for mortars (`kind: 'mortar'`), which no ship carries yet.

**A click up to 0.12 seconds before a gun is loaded still counts,** and the wait is added to the next load, so network delay does not swallow shots.

**Bo steers whenever nobody else does.** T sends him the way you look, holding T stops the ship. He hauls the anchor, trims the sail, passes rocks and, when a raider is near, lies alongside with the guns bearing. An order during a raid means leave her. He uses the same seamanship as the enemy captain (`server/src/pilot.ts`), and takes no crew slot.

**Bo works the guns when somebody else steers.** He walks to the gun that bears (`server/src/mate.ts`), aims well but not perfectly, and leaves the crew any gun they are on. A person comes first at every station.

**Repairing has its own key (R) and only works from below.** It used to share F and reach through the deck, right beside the cannons.

**Your own gun answers at once; the ball waits for the server.** Recoil, fire and sound play on the click. The ball appears when the server's shot arrives. Hits, splashes and holes are only ever the server's word.

**The enemy lies alongside a moving ship and circles a stopped one.** She keeps up with a ship at full sail, but slows as she floods, so a hurt raider can be left behind. Her first shots go wide and then she finds the range. She hits about four times in ten. In simulated fights a ship nobody tends stays up for at least 50 seconds.

**Hull and water are two things.** A hit costs hull by its size, and the damage lasts. Patching stops a leak, only planks bring the hull back. Below a quarter a tight ship pumps herself dry. Above it someone must bail, and each bucket takes out an eighth. The prompt counts what is left.

**A lost ship is ridden down, not left by force.** Stay aboard and the water closes over you, or swim out. The view follows less of the tilt as she sinks, for comfort. The next ship lies in open water nearby. Bo and hired mates always wake aboard, or nobody could fetch the rest. Going back to a ship that is far off is one press of F and happens at once, as the owner asked (fixes 1). What you carry stays behind: in the sea with the same press, ashore with one of its own. It heals nobody. The raider that sinks us sails off.

**Health is kept off the player's predicted state.** Otherwise every wound would look like a correction to the smoothness meter.

**Raiders sail a repainted Cutter.** (Since round 6 she has a hold and four men, and shoots faster; see the end.) Her deck can be boarded. Her captain and two musketeers are synced as one byte. How often her guns fire and what a ball does is in `RAID`, `server/src/battle.ts`.

**All sound is made in code** (`client/src/audio.ts`). No files to load or credit.

**No rigging nets.** They hung across the gunners' view. Two plain stays each side sit aft of the last cannon.

**Esc closes the panel but cannot hand the mouse back.** Browsers only allow that on a click or another key, so play resumes at once and the next click or key captures it.

**The correction meter needs `warnOnDivergence`.** Without it the SDK never fills in `lastCorrection`, so our meter read zero whatever happened. Correction figures from before this change mean nothing.

**Barrels and crates have no collision.** They are dressing, and on a small ship they only got in the way.

**The hold is part of the deck step, not a separate space.** Solids have an underside, so cannons on deck do not block someone below. Its lantern light is painted into the wood, which costs nothing to draw.

**The crow's nest sits above the yard**, not below it as first drawn, so the set sail never blocks the lookout's view.

**The sea is blended over what is below it.** Sunk things fade to the water's colour in their own shader (`client/src/scene/water.ts`), so there is no depth pass and no second render. The sky dome's lower half supplies the deep.

**The sea is cut out of the hull in its shader, not with a depth-only lid.** A lid would also hide smoke, spray and players behind it. The cut uses the same hull formula as the mesh.

**The crew are modelled and animated in code.** The CC0 pirates checked were 11,000 to 12,600 triangles against a budget of 1,500, and had no steering, climbing or swimming. Hands are one skin with one shape for each hold. The islands do use a kit.

**60 steps and inputs a second, 30 state updates a second.** Measured at about 4.6 KB/s down per player with four aboard.

**The server's test commands only exist with `DM_TEST=1`.** The weather key (B) is open to everyone for this prototype and should go when weather becomes part of the voyage.

**Land is a third frame: world x and z, with y measured from the resting sea.** Walking ashore needs no wave or ship data, so it replays exactly, as swimming does. Only the server moves anyone between frames, and the client glides the difference. Water turns to land where you can stand, a little deeper going out than coming in, so wading never flickers. Trees, posts and boxes share one 10 cm budget a step, so the "never teleports" rule holds ashore too.

**One height formula per island does everything.** Walking, the ship going aground, the mesh, the dig sites and where props stand all read `groundHeight`, so what you see is what you stand on.

**The sea is calm near islands.** `shelter` is part of the shared wave formula and of its shader copy, so a ship at a pier, a swimmer and the picture agree. It also makes docking safe in a storm.

**Harbours are havens.** Raiders are not sent within 40 m of an island's shore, and one who follows you there turns away and leaves. So nobody can be trapped at a dock, and the danger is on the crossing. The first raider comes about nine seconds after you leave harbour with a chest aboard; without one, after about 75 seconds of open sea, and the next 150 seconds after a raid (round 7).

**Bo knows the islands.** Look at one and press T: he sails there, keeps off rocks and shallows, and lays her alongside. The last few metres are warped in on a fixed curve, because steering a sailing ship to a stop beside a pier was slow and sometimes missed. Pressing T ashore calls the ship to you, so nobody is left behind.

**One rule decides what F does.** `handy` in `shared/src/loot.ts` is what the server acts on and what the prompt is written from, so they cannot disagree. On deck you must face loot to lift it, because levers and guns share the key. Ashore you need not.

**Climbing the hull is a station in the shared step.** Only the server grants it, when a swimmer pushes at the hull or holds Space, so it is predicted like everything else and never snaps.

**Carrying costs a tenth of your speed.** The owner found the old pace a chore. The hoard is heavier, at three quarters.

**Weapons are part of the predicted player,** counted in whole steps, so client and server cannot drift. Your own hand answers at once. The server judges a hit at the moment the shooter saw, at most half a second back. Crewmates cannot be hurt.

**Everything that can be hurt is in one list** (`VoyageRoom.targets`, `server/src/targets.ts`). Blades, guns, cannonballs and powder all read it, so a new enemy needs adding once.

**One pit holds three finds,** dug top down in one hold of F with a short pause at each.

**Kegs have a 1.8 second fuse,** so there is time to run, and blasts can chain.

**The trader keeps a small open-fronted stall of weathered timber and sailcloth,** in keeping with about 1800. The owner chose the size and ruled out fairground colours. He fetches everything but the great chest and the hoard, so a full hold takes one press to sell.

**The black island is on no chart.** It is marked once the crew has been near it. The Bellwarden is meant to beat most crews: about 1 in 20 excellent players win alone, 1 in 4 good pairs, half of threes, 7 in 10 fours, checked by simulation. Rerun `tests/unit/guards*.test.ts` after any change to weapons, health or healing. Two Skullbacks fight beside him as a pair. Every blow has a warning, though some are feints and some hang. Out of reach, guardians fold up and heal, so shooting from safety never wins.

**Never spread a room input.** `{ ...input }` loses its fields and gave a knocked-out player a position that was not a number.

**The purse and the larder belong to the crew.** Four purses would mean four people arguing at one counter. Eating is E, takes 1.3 seconds and heals 15, so food helps after a fight and does not win one.

**The full chest sinks, everything else floats.** Let go of it in deep water, or lose the ship, and it lies on the bottom under gulls and bubbles until it is hauled up from a ship or a swimmer above. Losing the ship therefore costs time, not the chest.

**Each sale gives the next map.** The X moves to another of five spots, and each chest is worth 50 gold more. Gold buys fruit, planks, powder and, once, the Galleon, for 3900. She is earned, and the browser remembers it. The guardians' hoard is worth eight chests: a crew that beats him may have her early.

**A day is 720 seconds of the shared clock,** half a minute an hour, full dark from 22:00 to 04:00. Nothing extra is sent. The sun hands over to the moon while neither lights anything, so one shadow light is enough. Two lamps are real lights; other lamplight is worked out once per corner when a mesh is built.

**Haze sets how far you see (`env.sight`), and everything asks it before being drawn.** Things fade out before they are skipped. Raiders sail dark and open their lanterns from about 120 metres.

**The sea is sorted into slices,** so only the part in view is drawn. This saved the most triangles.

**On a slow machine the game gives up sharpness or shadow refresh,** whichever is the brake.

**The display uses plain words, a bronze compass and carved health bars with percentages.** The task note shows for 4 seconds, warnings for as long as they matter. A raider leaves the display when dark or haze hides her, except for 6 seconds after she fires.

**The compass by the wheel turns its card, not a needle.** The letter at the top is where you are heading. No hands are drawn on the wheel: the owner's picture was for the compass only.

**Cmd lends the mouse back.** While the page holds the mouse, the Mac's screenshot crosshair cannot move. Cmd lets go without pausing, and only a click takes it back. The Mac does not report keys released while Cmd is held, so all are forgotten.

**The title is our own ship in an evening that does not pass.** `client/src/sunset.ts` swaps a few of the numbers a frame is drawn from and puts them back before the next, so the voyage, the server and the other players never notice. The ship, her flag and the friends on her deck are the real ones. A black flag hangs over it while the shaders are met, and burns away from the skull outwards (`client/src/burn.ts`). The title used to stop drawing once it was ready. Now it goes on, so it holds its last picture for whoever asks for less movement, and on a machine that is slow even at the lowest sharpness. See [assets](ASSETS.md).

**The first time on deck, the camera comes down to you.** `client/src/descent.ts` flies it in from off the quarter and ends behind your own eyes. It starts once the pirate is chosen, not at "Come aboard", as the choosing screen would cut it in two. You are in play all the while, so it never holds anyone up in a fight: a key cuts it short and does what it always does, a click only cuts it short. It is left out below deck, ashore or in the water, where there is no open way in, and for whoever asks for less movement. Tests ask for it with `fly=1`.

**The chooser keeps each target still.** The roster, 3D portrait and details each have their own space. Keyboard focus and pointer entry preview a hero until the next preview, while the server confirms who is picked. A portrait selects the pirate you play. The plus sign adds a mate and the cross in their crew seat removes them. Each seat follows its server slot so the other crosses stay in place. We capture the portraits from the game models once during warm-up.

**Crews stay in separate rooms for now.** A shared sea of 100 costs 105 KB/s a player if everyone hears everything. Sending only what is near brings that to about 8 while ships are spread out, but saves nothing when they all meet. Cheap distant ships must come first. See [HUNDRED_PLAYERS.md](HUNDRED_PLAYERS.md).

**The kit's paint is baked into its corners.** Kenney's models share one small colour sheet. Reading it once and warming the colours toward our sunset lets a whole island's props draw in one call each for large and small, with no texture. The reader is forty lines instead of a loader.

**The server conducts the band.** It says which tune begins when, and every client plays it from the shared clock, so a crew hears the same bar together and a late joiner drops into it. Changes are told half a second ahead and fall on a beat. The one exception is a raider coming into sight, which silences the band at once.

**Music is made in a worker, a few seconds at a time, from code** (`client/src/music`). Each part rings on over the next, so no join is a cut. The same code runs in Node, so a tune can be rendered and measured without the game.

**Music goes round the effects' compressor.** Through it, every cannon would make the band gasp.

**Orders at the counter are taken one at a time,** so nobody pays for nothing. He never buys back what he sold.

**Changing ships takes the damage along.** Otherwise swapping at a pier was a free repair. Only a Galleon fresh from the trader is sound.

**F goes to what you look at most squarely.** What drifts past loses a near tie, so a barrel cannot steal the key from a gun or a lever.

**One of each hero to a crew.** The rest can be hired as mates. A mate minds a dropped friend's body for two minutes, and the captaincy returns with its owner. The captain may change ship during a voyage.

**Abilities run in the shared step, or by the server's word.** A hook flies for at least 14 steps, so on a slow line the word still arrives before the pull. A grapple or a burst is faster than walking on purpose.

**Mates play through the same inputs as people.** They walk, aim and carry like us, so whatever holds for a player holds for them. Alone, Bo wins about half his raids in 150 seconds and seldom loses the ship. A player on a gun makes the clear difference. Mates never wake the guardians by lifting the hoard.

**Fight means board, Guns means stand off.** On Fight, Bo lays us alongside, the mates leave her captain to the boarders and their cannons fall silent near her, so there is still a ship to take. Bo never sheers off while a friend is on her deck.

**Killing her crew takes the raider.** She strikes her colours, the cargo is ours, and she sinks, unless somebody sails her. **A person's hand on her wheel, sail or guns makes her ours** (`foe.ours`): she keeps her place among the raiders and her own deck, floats while one of us is aboard, and is no longer counted as a raid, so the next comes. Whoever is aboard when she sinks, or is knocked out on her, is back on our own ship. She cannot be patched, and mates do not serve on her.

**Each stroke of the blade has one path, shared by server and client.** The server's hit is where you saw the steel. The pistol does 15 and finishes or spoils an aim, but steel wins. Under water only steel works. Q is the ability, so the guard is on the right button only.

**The sights say what the gun does, never whether it would hit.** The ball goes straight along the barrel. Marks show where it will be every 25 m, and the line ends where it meets the sea. The gunner judges the range and the lead. We tried a ring that held its range and glowed for a hit; the owner preferred this. A shot is asked for until the server confirms it, and never so long that one click fires twice.

**What the spyglass marks is checked by the server.** Marks are pale blue, last 20 seconds, and must be there and in range.

**A flag is a line of numbers and a name.** It is valid only if writing it out again gives the same text, and the lists only grow at the end, so old flags stay good. It is never markup. Raiders change theirs with each voyage.

**The owner's skulls are traced, not drawn in code.** `node tools/skulls/trace.mjs` makes `client/src/skulls.ts`, which is never edited by hand, and `tools/skulls/sheet.mjs` puts each beside its picture. The page only fetches them when one is flown or the flag maker opens. Eight are drawings in line. With an ink lighter than the cloth they are turned about, or the bone would be dark and the eyes light.

**Every night has the same sky.** The stars turn about true north, and constellations name themselves above the figure, because the prompts sit below.

**The HUD sprites are baked from code.** `node tools/ui/bake.mjs` writes the sheets in `client/public/ui` and the rules in `client/src/sheet.css`. New screens use the classes listed at the top of `client/src/look.css`, and `client/look.html` shows them all. The line at the bottom names only the most used keys.

**The buckets carry no highlight,** at the owner's request. The red note and the F prompt point to them.

**How long a key is held is counted in drawn frames.** By the clock, a page that stalled during a tap on T told Bo to stop.

**A late snapshot or a busy page never stops the ship.** She sails on at her last course and speed. The clock is only set afresh on joining or reconnecting, because that may leap.

**Coral is mostly dull, with one warm piece in four or five,** and small things are drawn only close by.

**Each player is sent only what they could see.** The raider, her crew, the guardians and loot adrift are held back until shortly before they could come into view. That saves data and leaves a cheat nothing to find. Whoever reads them on the client must allow for their being missing.

**A silent line:** the world sails on for half a second, then waits. After about nine seconds the page starts coming back by itself.

**Late inputs are caught up gently,** at most four a step and only after a long wait, so nobody sees a mate dart.

**A new player chooses a pirate while the rest is made ready.** The big shaders halt a frame for 50 to 90 ms each however little they draw, so they are met first, behind the flag. Then Come aboard opens. The small ones are met one to a frame behind the choosing screen, and Go aboard waits for the last. Whoever comes back to their place, and every test, goes straight on deck and so waits for everything.

**The flag is visible while shaders warm up.** Once ready, the game skips drawing the hidden sea until the player leaves the title. All common surfaces share one shader and differ only in numbers, because each new shader costs a first visitor 0.05 to 0.1 seconds. New surfaces go through `surface()` or `submerge()` in `client/src/scene/water.ts`.

**The sound card is opened before play and stays silent until the first click or key.** Opening it on that click stopped the page for a quarter of a second.

**Pinned versions:** see each `package.json`. The dev start uses pnpm and Node's own TypeScript support, so there is no extra runner.

**The ships of round 5, asked for by the owner.** In order: the Sloop (2 guns, a crew's first ship), the Cutter (4), the Brig (6, evenly spaced) and the Galleon (6 on deck, 4 below, and a mortar behind the wheel). `LINEUP` is the order they are shown in; `level` is only a number, so the Sloop is 4 and saved games keep their ship. Bigger ships take more shot (`stout`), carry more water (`roomy`) and can have more holes open at once (`holes`).

**The decks are kept clear.** No barrels, coils, posts round the hatch, mast in the hold or jib. What stands on deck is there to be used.

**The anchor is one press.** A lever at the rail lets it go or brings it up in a quarter of a second, and nobody stays at it. Holding W at the wheel also brings it up. The old capstan is kept in `client/src/scene/capstan.ts`, which nothing imports.

**There is a room under the quarterdeck of the Brig and the Galleon.** The step up is a real wall with a doorway, and the stairs are solid and reach the ship's side. Before, a player could walk through beside them.

**With a person at the wheel and a raider about, one mate keeps the guns even while she leaks.** The owner asked for it. Bo alone may lose the ship that way.

**The newest order counts.** T always calls Bo to the wheel, whatever he was told before. One mate always minds the ship while she is under way. Patching takes two in peace, one in a fight, two if she is about to sink.

**Mates carry and sell one thing at a time.** Only a person sells the lot in one press.

**Mates use their Q by themselves, but an ultimate only when told.** They fill one as people do. Hold G, then Q or X.

**On the black island hurt mates fight on only while a person there is fighting too,** so they cannot win it for someone who watches. One who is knocked down rests 6 s aboard. A good player with three mates wins about 1 in 6, an excellent one about 1 in 3.

**A head hit does double harm and turns the dot red,** on the server's word. Far off, a person's trunk is drawn stouter, never arms or height, so sight and hits stay together. Whoever fires shows through dark and haze.

**A cut that meets wood goes through its swing.** Only enemies stop a blade.

**Sponsor slots are empty boxes,** outlined only with `?ads=1`, and left out where the window is too small.

**There may be two raiders, never more.** Pairs come only to a crew that has sold a few chests, or one if they sail the Galleon. **One player** meets a pair in about 1 raid of 7, never twice running and never right after a lost ship; the second ship is green and hangs back about 95 m until the first is beaten or 90 s have gone, and Bo says so. The first raider of a voyage is gentle. They mend, pump, duck and board, and a sunk one leaves one barrel for certain, the rest by luck.

**Some captains have one trick:** smoke, red-hot shot or a boarding hook. Each is seen coming and stopped by hurting the man at it. Hot shot opens a second hole and singes those near it, but sets nothing on fire.

**Raid balance is judged on 100 raids or more, on fresh seeds** (`tests/unit/crews.ts`, and `tests/unit/powers.ts` for what each of their powers comes to): sets of 24 to 40 were off by 15 points. At the second chest, with Bo aboard, one player without a hero wins about half, one with a hero up to about three quarters.

**Every hero has a Q with charges and an ultimate that fills by helping.** Both act on enemies through a few plain verbs (hold, blind, pull, burn, push), and each enemy says how much of each it feels. The great monster shrugs most off, and a straw man fools him once per part.

**Any pair the manual names can be done by its two heroes alone.** The choosing screen names the pairs, the manual says how. Friends whose heroes make a pair are told once, in a calm moment, as is what Q and X do.

**How raiders answer the heroes:** they cut Rook's lines one at a time, and nobody on a ship held by Nix's chain can cut his hook's rope. A side held under cannot be mended. A shot from a ship they are not watching counts double. They cannot ride the great wave.

**Whoever of ours steers keeps her stern to Gale's great wave,** or her bow if there is no time to come round. A person at the wheel is never overruled. On our own deck her Q is a gust only when a raider aboard is before her.

**A guardian's blow is judged against the moment the player was looking at,** up to half a second back, and the pull of wind and chain uses the same moment on both sides. Our own screen shows the sting at once, but not for a blow Tully's oak takes; health changes only when the server says so. Felled near a guardian, you are seen from outside.

**The band's clock counts half a ping,** so a crew hears the shanties together. All three are sung; the owner chose every take.

**Browser tests close their pages and run one at a time.** Left open, the ships of earlier tests sailed on in the same browser, and a start took up to 27 s.

**An ultimate that is aimed follows the eyes for as long as it runs.** `Ables.hear` passes every input on to the hero.

**What felled you is kept for a second,** because the word of it can arrive before the fall is seen.

**T on a raider means after her as well as fire at her.** Bo gives chase as far as she can be seen, until a newer order. A ship in no state to fight is mended first.

**Within a minute of the berth he was sent to, Bo passes loose cargo by,** but not a treasure chest.

**Bo is the ship's guardian and her helmsman, as the owner asked in round 6.** He keeps the wheel until somebody takes it with F. He leaves it by himself only for boarders, a friend's life, the anchor, or a ship that is going down. When a person steers he mans the gun that bears. He does not patch earlier than 45 s from sinking: 60 raids each at 45, 90 and 150 s showed no clear gain.

**Nobody follows unless told, and an order belongs to whoever gave it.** It goes when they leave the game. Bo stays aboard when we go ashore. A tap on E with nothing to do gives no order.

**T once marks her and keeps gun range, T twice brings us alongside.** Both must come from the same person, except when Bo has asked for a second word.

**While any of ours is aboard a raider, Bo lies alongside her and waits.** The captain's stop, a course and a hand on the wheel still win.

**A raider's goods lie in her hold.** They can be lifted only there and only when her crew are beaten; she floats up to 100 s. Mates fetch them when told to loot. Sunk without being boarded, she leaves the usual cargo. What is let go of on a sinking raider lies in the sea.

(Round 6; round 7 made raiders harder, see the end.) **A practised player alone with Bo should lose two or three fights in ten to a pair of raiders, a beginner at most one first raid in twenty.** Measured at the end of round 6: 27% alone, 23% with four, 2% for a beginner. The people in these trials stay at their guns.

**E gives orders, G eats, F or Tab trades.** The ring has eight places, and the powers of the mates are two of them.

**Room codes come from the server.** Whoever has the code or the link is let in.

**Only the captain sets a course on the map.** Everybody can read it.

**A ship asked for at sea waits at the next pier.**

**One queue for everything heavy on the Mac** (`tools/turn.sh`). A landing goes first, and a unit run may use the room a waiting browser cannot. `share` is for browsers and pictures, `unit` for fights and unit tests, `model` for whatever needs several GB, `alone` only for frame times, since everybody waits while the Mac empties. Have one job waiting at a time, see that it ends by itself (a room's timer keeps Node alive: `process.exit`), and while you work run only the test files you touch. The landing runs them all.

**The unit tests are imported by Node itself, not by Vite** (`vitest.config.ts`). `tests/unit/vite.mjs` stands in for the little the client's code wants from Vite. So test helpers may import only what Node can: whole file names, no folders.

**The fights stay on the processor.** They are long chains of small decisions, each resting on the last, which a graphics chip is no good at. To see whether something is faster, compare processor seconds, old and new side by side: the clock moves more with the Mac's load than with most changes.

**Wick is Smoke since round 7,** still number 10, so saved choices hold.

**A chest that is carried is shut,** so whoever bears it sees over it. It is open where it stands.

**The server alone decides where a thing comes to lie:** the nearest clear spot, so that no two overlap. Cargo goes below, from the foot of the stairs outward; chests and the hoard stay on deck, where they can be seen. A change of ships stows loose cargo the same way. There is room for 36 things in the state.

**The rifle does 30, double to the head, and loads in 2 s.** Four to the body or two to the head fell anybody of 91 to 120 health. The pistol is the better gun within 8 m, the rifle beyond 25 m. What a rifle ball does to guardians (82) was set by whole fights, so the black island is as hard as it was.

**The anchor's lever stands by the wheel on every ship,** and C works it from the wheel. Only a person's order lowers it, or a new ship coming to fetch somebody left ashore. A mate at the lever never undoes a person's press.

**The bowsprit is a place for people,** never for mates or boarders. Rigging nearer than about a metre to the eye is not drawn.

**Each island hides one kind of treasure,** dealt by the server from the voyage's seed and told to nobody before they land. Voyages start from safe places only, never in sight of the black island. Seeded and test voyages stay as they were unless they ask for the draw.

**Tollwater's tide takes 300 s:** high 115, falling 40, low 100, rising 45, and the bell rings 20 s before it rises. It is worked out from the clock in the shared rules, so server and page always agree.

**Every rock from Cinderhorn is announced by a mark where it will land.** A hit costs 34, a near miss 12. The fire opal is worth 450, wakes the mountain for 65 s and burns its bearer after 11 s. Whoever takes it over from somebody else has at least 7 s, so it can be passed round. Mates leave it to people.

**First-person hands have a lens of their own, 54 degrees,** and really grip what they hold: weapons, wheel, bucket, loads, shovel and fruit. Chests have handles. Hands are among the things the owner cares about most. Each hangs on a whole arm of a man's length, from a shoulder below the picture, with an elbow. In a cut the arm comes first: the blade keeps the server's path exactly, and only the way its edge faces gives way to spare the wrist.

**The pirates' shapes are the owner's choice:** Ember a man of fire, Nix a hammerhead, Smoke a lantern in a hood, Rook with nothing on his back. Saffron and Juno are charming grown women, always dressed; the others look strong or scary.

**Badges may be retired from the flag maker but never from the list,** so old flags still fly. Leaving the flag maker keeps unflown changes in the browser and says so.

**T on a raider steps through three distances:** gun range, side by side, rail to rail, then from the start. A raider we lie beside holds her own course and does not try our stern while we match her. Rubbing hulls lose only the difference in their speeds.

**Raiders' men have 110 health and their captain 120,** and still fall to four rifle balls in the body or two in the head.

**A pirate's shown name is written once, in `shared/src/heroes.ts`;** other texts ask for it with `called(HERO.X)`. The ids stay: `HERO.GALE` is Squall (Tempest in round 7), `HERO.SILK` Nightshade and `HERO.MARLOW` Harrow.

**Voices may take 5.5 MB in all,** at 56 kbit/s. The screams are fetched first, each pirate's talk only when that pirate is about, and nothing before the first picture stands.

**Every man of a raider plays a hero,** and at least three of them use their Q. A raider has one ultimate a fight, always with a warning, and a hit stops it. Two raiders share one clock: never two ultimates at once, 2.5 s between big things, they take turns, and an ultimate that is due goes first.

**Raiders use a power when it will do something** (`worth` in `server/src/aces.ts`): hot shot only when her broadside bears and is near, Figs only for loaded guns, smoke when her own guns have just gone off or she runs, a mend only for holes. Each waits for its best moment, takes a fair one after a few seconds, and waits no longer once she is losing. They see what the others have done by how we lie, so one sets up the next. A man with our rifle on him would rather not begin.

**Her captain carries an ultimate,** because gunners fell before they could call theirs. Any hero of hers who has one may call it, whoever has the best moment. For Gale's wave she keeps 66 m off for a while; stay beside her and it cannot be called.

**A hole in the sea is a `Pit` in `shared/src/funnel.ts`;** the rules and the shader share the formula. A raider's anchor does not spare her from the whirlpool, ours helps us.

**Whoever sees the great wave or the whirlpool needs a moment to grasp it,** different each time: 45 to 100 m for the wave, 1.4 to 2.8 s for the whirlpool. Some raiders save themselves and some do not.

**A dazed man cannot start a power,** a raider's hero included. A dazed person keeps the mouse, and reduced motion turns the swaying off.

**At most 70 shader programs** (was 60, set before the islands, storms, hands and pirates of round 7). What it protects is the first visit.

**An ordinary raid is a little more likely lost than won, as the owner asked in fixes 1** (in round 7 it was even). A raider that runs and leaves her cargo counts as won. Raiders are made harder by skill and powers, never by more health. Measured over 150 simulated raids a row, before and after on the same seeds: alone 50% and now 41%, two 59% and 42%, three 63% and 50%, four 50% and 42%; a pair against one 51% and 33%, two 53% and 45%, three 65% and 45%, four 47% and 44%. Before the first chest is sold 41% and 33%, and most of the rest are let go by her. The very first raid stays as it was, near 90%.

**A new crew's very first raider is gentler:** one power, no ultimate, the old gunnery and mending.

**A haven counts only once we have put in:** at anchor, at a berth, or lying still for 4 s. Sailing past an island saves nobody.

**No raid goes on for ever.** At 270 s hull, water and men are compared: the raider who is worse off runs and throws her cargo over, the one who is better off comes in for good. By 340 s it is over for everybody, also with people aboard the other ship, and nobody vanishes with a ship. A ship with nobody left alive strikes after 20 s. A raider who beats us takes common goods only, at most half, and names them.

**A raider's guns can be dodged.** Her first broadside mostly misses. After it about 85% hit under 30 m, 58% at 30 to 50 m and a third beyond; a hard helm, big seas, smoke and a hurt gunner spoil her aim. She loads in 6.8 s at first and in 1.55 s after 150 s. Every raider but the very first opens below par and grows better over 150 s. A ship slowed by their own line or lull does not spoil their aim. About 2 crews in 100 that fight back lose their ship before 75 s, and Bo alone keeps her afloat for 120 s.

**A hurt boarder goes home** and does not board again in that fight, and one man of hers stays at the guns.

**Raiders' men have a red outline,** drawn in the shader of their bodies. It must never shine through smoke or fog.

**A tornado comes only in a storm,** one at a time, in 0.55 of storms. It pulls within 80 m and takes a ship within 25 m; outside 50 m full sail beats it. It costs the crew 35 and never kills. The cargo lies in a ring 40 to 90 m out. It keeps 52 m from the side of every rock, and clear of islands, havens and the edge.

**Whoever is thrown falls no faster than 9 m/s,** so they come up in about 7 s. A page pushes swimmers only from ships the server says are still there.

**Once it has broken our ship, a tornado thins away in about 10 s,** so Bo can come. What it holds always breaks, even if she runs or is full of water. Her men on our deck go over the side when it takes her.

**Smoke's bomb is 8.4 m across and lands where it is aimed; in the great fog nothing is seen past about 70 m,** for raiders lie at 25 to 60 m and one must still be able to aim from inside.

**A helm put hard over at once always gets clear of the whirlpool.** Its eye opens off the ship's own beam, on the side away from whoever called it.

**The great fog is drawn 1.7 times as wide from outside as its rule,** with a thin edge; who is hidden still goes by the rule. It hides smoke, lightning and the tornado, never fire.

**In the whirlpool our pumps are no use;** a full ride leaves any sound ship of ours about a fifth full. A raider takes twice that.

**Bo lies beside a beaten raider until she sinks,** unless told otherwise, a friend is in the sea, another raider fights us, or our own ship is going down. Fetching her goods still needs the order.

**T straight at the gold mark means that island, at any distance.** Anywhere else T takes the nearest island within 900 m, and the one she is moored at hides none behind it.

**With half her men down a raider mends at about a third of the speed,** so that beating her crew helps to sink her.

**About one raid a voyage.** More of them take too much: at 1.7 raids a lone player lost the ship in 70% of voyages, at one in 44%. That was reckoned in round 7, when the fights were even; they are harder since fixes 1, and it has not been reckoned again. Good hands alone afford the Galleon by voyage 6, poor hands in 85% of cases within ten.

**A charmed man is a raider's man with other eyes, nothing more.** Juno's heart and her "Fight Over Me" only change whom he goes for (`server/src/charm.ts`). He uses his own blade or musket, his blows go through the same door as ours, and what he kills counts for Juno's crew: looting, taking the ship and her ultimate all follow from that.
- He picks the nearest living mate on his own deck. With none there, he shoots at one on another deck. With nobody left, or nothing to shoot with, he stands dazed.
- The mate he goes for gives ground and raises his guard, but does not strike back, or one heart would do the work of two.
- Her captain is free again after 0.6 of the time, and nobody has the wheel meanwhile. A charmed man does not board, mend, serve a gun or cut a line. With a whole crew charmed, no gun of hers fires.
- On the island the two Skullbacks fight each other, and the one struck does fight back. The Bellwarden is only held for a second, and not again for 12. Nobody asleep is woken by it, and sharks do not feel it.
- The heart does not bend and it costs the wait even when it misses. The words by the key allow for the way of his ship, so they tell the truth about a throw made now.
- An enemy Juno still sends Figs to wet our powder.

# Round 7: strong raiders, a wilder sea, pirates you know by voice

The owner played round 6 and asked for 23 things. Five threads build, one tests and speeds up, one lead merges. This page says who owns what, in which order it lands, and when a piece is done. The rules for every thread in [round 4](ROUND_4.md) hold (worktrees, tests, ports, our own designs, no filler commits), except where this page differs. If something here is wrong, tell the lead. Do not quietly do it differently.

Lines marked *Found* are what the code said before the round began. Check them first.

## How the owner's words were read

Where two wishes pull apart, or one can be read two ways, this is the reading. Each is easy to change later.

| Words | Reading |
|---|---|
| Wick's Q "should blind the enemy, only make them visible for a split second, also affect monsters", and later "instead of a flare it throws a smoke bomb" | The later one wins: Q is a smoke bomb. What was asked of the flare moves into it: whoever is caught is blind for a few seconds, sees us only in split-second glimpses, and guardians and sharks feel it too |
| "Change Wick's name to Smoke and make him kinda black and scary" | Clothes and presence: soot-black coat, deep hood or mask, embers, smoke trailing off him. His menace comes from the costume and the way he moves, never from skin colour or features |
| Rifle: "4 shot, and 2 headshots" | Anybody on foot, ours or theirs, falls to 4 body shots or 2 to the head. One number does it: 30 damage, double to the head, against 91 to 120 health |
| Raiders' health "a little higher than a real player" | Men 110, captain 120, ours 100. Guardians keep their health, and the rifle keeps its old worth against them, or the black island breaks |
| "50% chance of defeating one" | One practised player with Bo, and also crews of two to four, win about 5 ordinary raids in 10 (45 to 55). This replaces the 27% of round 6. Only the very first raid of a crew that has never sold a chest stays kind, about 8 in 10, so friends are not lost in the first ten minutes |
| "Make 2 raiders appear sometime" | They exist already, in 45 to 75% of raids. Each raider alone is now as hard as a pair was, so pairs become the exception: about one raid in four, never the first, and won about 4 times in 10 |
| "After lifting it up, unless lowered, keep it above" | A raised anchor stays up until a person lowers it, or a person sends Bo to a berth or tells him to stop |
| T once, twice, three times | Once: as today. Twice: parallel, close enough that every Q and X reaches. Three times: against her side, so we can step over |
| "Make the spawn and treasure random also" | The crew starts at a different place each voyage, and which island holds what, how much and where is drawn anew each voyage. The islands themselves stay where they are, because the chart, the sea's shader and the workers are built on them |
| Voices | Every pirate has a voice of their own: a scream for the ultimate, heard by friend and foe, short words for Q, and the lookout's calls |

## Added by the owner while the round ran

- Rook: a better face, and nothing on his back.
- Gale, Silk and Marlow remade to Ember's standard, scary and strong, with harder names: **Tempest**, **Nightshade** and **Harrow**. Shown words only; the ids in the code stay.
- Saffron and Juno keep their names and characters, in the new detail: charming, stylish grown women, always dressed.

Looks makes the bodies, one commit each, after the hands and the first five. Voices changes the names, after the choosing screen has landed.

## The plan, gone over three times

**First pass: by subject.** Pirates, Bo, raiders, world, islands. That gave one thread 11 points and another 2.

**Second pass: by file, so nobody waits for a merge.** Bodies and hands are one craft (*Looks*). Powers and weapon numbers are one set of rules (*Powers*). Sounds and screens meet nobody else (*Voices*). Bo, raiders, loot in the hold and the orders ring all live in `server/src/brain` and `battle.ts` (*Foes*). Ship stations, islands and weather all live in `shared` and are read by everyone (*World*).

**Third pass: what waits for what.** The balance of raiders depends on the rifle, the powers and their health, so it is done once, last. The rename from Wick to Smoke touches 25 files, so it lands first and alone. Voices need the final names and shouts, so the words are settled below. A whirlpool and a tornado both bend the sea, so one makes the tool and the other uses it.

## The queue of pieces

Take your pieces from the top. Report each as soon as it is done, then start the next without waiting. "After" names pieces that must be on `r7-merge` first; if one is missing, take your next piece and come back.

| Wave | Looks | Powers | Voices | Foes | World | Test |
|---|---|---|---|---|---|---|
| **1. Small, lands within the first hour or so** | L1 chest lid | P1 rename to Smoke, **first of all** · P2 rifle | V1 bottom bar and name · V2 flag maker | F1 no stacks, stow amidships | W1 anchor by the wheel · W2 walk the bowsprit | T1 baseline |
| **2. Large** | L2 hands · L3 Smoke (after P1) · L4 Rook, Ember, Nix, Tully | P3 smoke bomb and the great fog · P4 whirlpool · P5 Gale · P6 Marlow | V3 choose the voice model · V4 ten voices and ultimates · V5 lookout calls | F2 T once, twice, three times · F3 T on loot, "carry and follow" · F4 names and health (after P2) · F5 raiders full of powers (after P3 to P6) | W3 treasure and start drawn anew · W4 island five · W5 island six · W6 storm and thunder · W7 tornado (after P4) | T2 each merge · T3 speed |
| **3. Together** | Small corrections | Small corrections | V6 raiders' shouts (after F5) | F6 balance at 50% (after everything that hurts) | Small corrections | T4 whole game, five rounds at most |

**Landing order when several are ready:** P1, then whatever others wait for (P2, P4, W3), then the smallest first. The lead lands one at a time, in the order reported otherwise.

## Sharing one Mac: 10 cores, 16 GB, one graphics chip

Everything heavy goes through `tools/turn.sh`. New this round:

- **Worktrees take turns.** Five waiting jobs of one thread no longer hold up one job of another.
- **`model` is a new kind,** for the voice model: about 6 GB, beside one unit run at most and no browser.
- **Every turn ends by itself:** `share` and `alone` after 8 minutes, `unit` 12, `model` 6. `DM_LONG=<minutes>` asks for more; only *Test* and the lead should need it.
- **Nothing new starts beside other work with under 12% of memory free.**
- `tools/turn.sh stats` shows where the time went. *Test* reads it and tells the lead who is starved.

| Kind | For | At once |
|---|---|---|
| `share` | Browser tests, pictures | 2 |
| `unit` | Simulations. `vitest run` queues by itself | 3, or 2 beside a browser |
| `model` | Voice model | 1 |
| `alone` | Frame times | 1, and nothing else |

- Prove rules in unit tests first. They need no browser. While you work run only the files you touch, all units once before you report. The lead runs them all again on landing. Only *Test* runs every browser test.
- Keep one job waiting, in the background, and go on with other work. No polling, no foreground `sleep`.
- A big set of simulations: 24 raids to steer by, 100 or more only to prove a final number.
- At most one dev server and one page for each thread, only while you use them. Close every browser you open.

| Thread | Branch | Server | Client |
|---|---|---|---|
| Lead | `r7-merge` | 3100 | 5700 |
| Looks | `r7-looks` | 3101 | 5701 |
| Powers | `r7-powers` | 3102 | 5702 |
| Voices | `r7-voices` | 3103 | 5703 |
| Foes | `r7-foes` | 3104 | 5704 |
| World | `r7-world` | 3105 | 5705 |
| Test | `r7-test` | 3106 | 5706 |

Ports 5173 and 2567 are the owner's game. Only the lead touches them, and never while somebody is connected.

## Merging

- One piece, one report to the lead: branch, commit, what it is, lines for the change list (what the owner will notice, how it was checked, how to undo it), lines for DECISIONS. Merge `r7-merge` into your branch before each report.
- Only the lead merges into `r7-merge`, pushes, and writes `DECISIONS.md`, `LATER.md`, `README.md`, `CHANGES_ROUND_7.md` and this page.
- Many small commits that each mean something and pass types and their own tests.
- Never weaken a test to pass. When a rule changes on purpose, change its test and say so.
- Three different attempts at one problem without success: stop, write down what you learned, tell the lead.
- Nobody asks the owner anything. Ask the lead, and go on with your next piece meanwhile. Nobody buys anything, makes an account or puts anything on a public server.

## Settled between threads

**Who owns which file.** Others ask, or make one small, local addition and say so.

| Thread | Owns |
|---|---|
| Looks | `client/src/scene/crew.ts`, `newcomers.ts`, `arms.ts`, `models/*`, the chest in `loot.ts` |
| Powers | `shared/src/moves.ts`, `able.ts`, `weapons.ts`, `heads.ts`, `heroes/*` on all three sides |
| Voices | `client/src/audio.ts`, `calls.ts`, `choose.*`, `flagmaker.*`, `client/public/voices`, `tools/voices` |
| Foes | `server/src/brain/*`, `pilot.ts`, `battle.ts`, `aces.ts`, `fencers.ts`, `shared/src/orders.ts`, `client/src/orders.*`, `scene/names.ts` |
| World | `shared/src/ship.ts`, `islands.ts`, `waves.ts`, `client/src/scene/env.ts`, `ocean.ts`, `islands.ts`, `land.ts` |

**The name.** `HERO.WICK` becomes `HERO.SMOKE`, still number 10, so saved choices hold. "Smoke, the Shadow". Files `wick.ts` become `smoke.ts`.

**What they scream.** Powers may improve a shout until P3 to P6 are reported; after that it is fixed, for Voices records it.

| Pirate | Ultimate | Shout |
|---|---|---|
| Rook | All Aboard! | "All aboard!" |
| Ember | Hell's Choir | "Sing, my beauties!" |
| Nix | The Maw (whirlpool) | "Down, you devil!" |
| Tully | Not Today! | "Not today!" |
| Gale | Ride the Monster | "Hold on to something!" |
| Silk | Dead Men's Fleet | "Count us now!" |
| Saffron | Devil's Supper | "Eat up!" |
| Juno | The Whole Family | "Everybody, dinner!" |
| Marlow | There She Blows! | "There she blows!" |
| Smoke | Dead Reckoning (the great fog) | "Now you see nothing!" |

**A voice has one door.** Voices lands early `say(who, line, at)` on the client: who speaks, which line, and where in the world, or nowhere. It plays the recording if it is there and stays silent if not. Foes and Powers call it and need no recordings to work.

**A hole in the sea.** Powers makes the whirlpool's funnel the way Gale's wave is made (`shared/src/swell.ts`): one formula, shared by the rules and the sea's shader. World uses the same for the foot of the tornado.

**Everything that lifts, throws or drags a person** goes through the shared step or the server's word, as DECISIONS says. Nothing else moves a player more than 10 cm a step.

**Budget,** at 1080p with four players: p95 ≤ 17.5 ms, ≤ 150 draw calls, ≤ 500k triangles, ≤ 15 MB before play. The round starts at about 9.2 ms, 119 calls, 381k triangles. Measured by *Test* on the Galleon, that leaves 26 draw calls and 100k triangles for everything new, shared so: weather and tornado 6 calls and 15k, two islands 4 and 20k (only one near at a time), fog, bomb and whirlpool 5 and 10k, raiders' heroes and names 5 and 30k, new bodies and hands 0 and 15k, 6 calls and 10k kept back. Whoever needs more asks the lead or saves it elsewhere. Voices are fetched after play begins and count apart: 3 MB at most.

---

# The briefs

## 1. Looks: `r7-looks`

You sculpt. The owner finds five of the ten pirates weak and the first-person hands "really like slop". You have the time to make them good. Judge by pictures, never by code.

**L1. The chest from the black island shuts when lifted.** *Owner:* "right now if I pick it up, because of its open top, the visibility is near 0." The lid closes as it is picked up, in hand and on the back of others, and may open again where it stands. Carried, it sits low enough to see the horizon, the crosshair and a man at 10 m. Do the same check for every other thing one can carry. *Done when* a picture from the eyes of the carrier shows at least the upper two thirds of the view free for each kind of loot.

**L2. The hands.** This is the piece the owner cares about most: "spend time on this because this is important."
*Found:* `models/hand.ts` builds them from melted-together bones. In the owner's picture (path in your prompt) the thumb is a sausage thicker than two fingers, the fingers are fat tubes with no knuckles, the nails are pale flat tiles, the left wrist bends like rubber, the right forearm is a grey slab that fills a quarter of the screen, and the sleeves are bare tubes with rings.
1. Study first: how good stylised first-person games handle hands (proportion, silhouette, how much arm is shown, camera distance, field of view for the hands alone). Write ten lines on what makes them good, and what ours do wrong.
2. Choose between three ways, by a quick trial of each beside the others in `client/look.html` or a bench page: (a) a sculpt in code with true proportions, planes and creases; (b) a CC0 or MIT rigged hand, repainted and posed for each hold, licence checked at its source and noted in `docs/ASSETS.md`; (c) gloves, wraps and rings that carry the style and hide what is hard. Mixing is fine. The hand must suit our chunky, flat-lit pirates; a realistic hand on them is wrong too.
3. Every hold: hilt, pistol, rifle, fore-end, rod, open, bucket, wheel, loot. Fingers wrap what they hold with no gap and no cutting through. Wrists bend as wrists do. The arm leaves the screen at a corner, and never covers more than about an eighth of it. Each pirate has own skin, cuff and one mark of their own (Ember's burns, Tully's tar, Marlow's scars, Smoke's black wraps).
4. Movement: a little life at rest, a firm grip in recoil and reload, no popping between holds.
*Done when* pictures of every hold for at least four pirates, by day, dusk and night, stand beside the owner's picture and you would show them on a store page. Send the lead the sheet before you report.

**L3 and L4. Five new pirates: Smoke, Rook, Ember, Nix, Tully.** *Owner:* "make them better, to be honest create a whole new design for each one of those 5." Not repairs: new designs. Gale, Silk, Saffron, Juno and Marlow are the level to beat.
1. For each, before modelling: one sentence of who they are, a silhouette nobody else has, three shapes at most that carry it, two colours and an accent, a face with a mood, one thing that moves. Draw the five side by side in black: each must be named at a glance at 40 m.
2. Leads, better ones welcome. **Rook** the Boarder: lean, coiled, hook and rope worn as a harness, a coat cut for swinging. **Ember** the Gunner: broad, scorched leather apron, powder horns, hair like a fuse. **Nix** the Diver: a brass-collared diving dress or sealskin, wet, webbed, something of the deep about them. **Tully** the Shipwright: a barrel of a man built out of his trade, tools, planks, a beard full of shavings. **Smoke** the Shadow: soot-black coat, deep hood or a bone-pale mask, coals for eyes, smoke curling from him; frightening through costume and stillness.
3. The portrait and the card in the choosing screen, first-person sleeves, and raiders in their red tint all come from the same body.
4. Same animations, same triangle budget for the crew, no new draw call for a hero who is not aboard, hitboxes unchanged.
*Done when* a sheet shows all ten at 3, 15 and 40 m, in the choosing screen and in action, and the five new ones hold their own.

## 2. Powers: `r7-powers`

You own what each pirate does and what a weapon does. The server judges, it feels right at 150 ms, everything has a warning and an answer.

**P1. Wick becomes Smoke.** Name, number 10 as before, every file, test and text; body and powers as they are for now. Land it within minutes. Nobody else can start on Smoke before.

**P2. The rifle.** *Owner:* "Pirates should not be one shot with rifle, they should be 4 shot with rifle and 2 headshots." *Found:* `RIFLE.damage` is 95 and a head doubles it, so one head shot fells anybody. Make it 30, and check it for our pirates, mates, Bo, raiders, boarders, their captain (120) and heroes among them: exactly 4 and 2, from full health, for each. Four shots at 2.7 s of loading each would make the rifle useless beside the pistol, so shorten the loading until it is clearly the better gun beyond 25 m and the worse one within 8, and say what you chose. Against guardians and sharks it does what it did. Correct the comments that promise otherwise. Rerun the guardians' trials.

**P3. Smoke's powers.**
- **Q, Smoke Bomb.** Thrown as the flare is. It bursts into a thick, dark ball about 5 m wide that stands for some 6 s. Any enemy within is blind for a few seconds: he cannot aim, swings at nothing, and glimpses us only for a split second now and then. Guardians and sharks too, for less time, once for each bomb. Our own crew can hide in it and sees outlines. Look at `VERB.BLIND`, which each enemy already answers.
- **X, Dead Reckoning.** *Owner:* "a big mist of cloud from all around the ship, make it big enough so that no one can recognise where that ship is." After the shout, fog rolls out over the sea from our ship, at least 60 m across and higher than the mast. Raiders lose us: their guns fire at where they last saw us, their boarders stop, and T from us still works. From outside one sees a wall of cloud and no ship at all, masts included. From within we see enough to sail and fight. It rides with us and thins at the end. Each gun of ours gives a glow for a moment. The answer: sail into it, or fire at the glow.
- Fog is the classic way to ruin a frame. A few large soft shapes, no stack of a hundred see-through sheets. Measure with `tools/budget.mjs` before you report.
- Mend the pairs that named the flare and the beacon ("Short fuse!", "Flash powder!") so they make sense with smoke.

**P4. Nix's ultimate is a whirlpool.** *Owner:* "make it whirlpool instead of chains." A funnel opens under or beside a raider within 90 m: the sea truly sinks in a spiral, she is dragged round and in, her guns cannot bear, water comes over her side, and she is spat out hurt. Swimmers and loose cargo go round too. It pulls our ship as well if we are close, so it can be misused. Her answer: hard over and full sail in the first two seconds lets her skirt the rim. The chain and everything about it goes, pairs included ("Hook, line and sinker!", "Down the hatch!"): give them whirlpool meanings. Land the funnel in the sea early and tell World.

**P5. Gale's ultimate throws people off.** *Owner:* "throws people off the ships who are on the edges, but still make it throw at least 1 person guarantee unless all are underdeck." When the great wave strikes a ship, everyone within about 1.2 m of the rail goes over the side; if nobody is, the one nearest to it does; whoever is below deck is safe, and if all are, nobody goes. It holds for every ship it strikes as it does now, ours too when caught side on. The captain at his wheel counts. Those thrown swim and climb back, or stay out of the fight for a while.

**P6. Marlow's whale hurts.** *Owner:* "should damage the ship a little and make them concussion." Besides the throw, the ship takes one or two holes and a little hull. Everyone aboard is concussed for about 4 s: slow, swaying, poor aim, no Q; a person caught in it sees double, hears a ringing, and loses no control of the view. Keep it mild for people who get seasick, and off with reduced motion.

*Every power is done when* it has unit tests, was played at 0 and 150 ms, has a picture of what the victim and the caller see, its text in `moves.ts` is true, and mates use it sensibly.

## 3. Voices: `r7-voices`

You make the pirates heard, and put two screens right.

**V1. The choosing screen.** The owner likes the picture, the cards and the text. Not the strip along the bottom (crew, code, invite link, Go aboard) nor the top right (ship and name). *What is wrong, as the pictures show:* five boxes of the same weight in one row, the code and the link are two boxes for one purpose, the crew's cards are small and cramped, "Your ship Brig" is a loose label that looks dead, and the name field is a bare form box. Aim: the crew as four proper seats with faces, an empty one that invites; one quiet place for "Bring friends" with the code large and one button that copies the link; one main button. At the top right a name plate that reads as who you are, with the ship as something to press that leads to Ships. Keep the look of the rest. Check at 1280×720, 1440×900, 1920×1080 and a narrow window, with one to four in the crew, and as someone who is not the captain.

**V2. The flag maker.** *Owner:* "merge badge and skulls together and reduce badges few designs, the broken crown, key, lantern, moon and bottle. Fix the buttons and the layout, it's hard to find close button and fly it button, also add a cross button on top."
- One section, "Badge", skulls first. Crown, key, lantern, moon and bottle are no longer offered, nor drawn by "Surprise me". They keep their numbers, for the list may only grow at its end: a flag made with one still flies.
- A cross at the top right, large and always visible. Esc closes too. "Fly it" and "Close" stay in view at every size, whatever is scrolled. "Fly it" is the plain first choice. Leaving with changes unflown must not lose them silently.
- Group the choices so that nothing needs a search: cloth, badge, shape. It should fit 1280×720 without scrolling if at all possible.
- It should look like the same game as the choosing screen.

**V3. Choose how voices are made.** On this Mac, free, and with a licence for code *and* weights that lets us ship what it makes (Apache 2.0, MIT or the like). A voice made from a description suits us: look first at Qwen3-TTS VoiceDesign (said to be Apache 2.0, runs on Apple chips), then at what `mlx-audio` offers. Read each licence at its source. No voice may copy or be named after a real person, an actor or another game's character. Not the voices built into macOS, whose terms do not clearly allow it. Everything lives outside the repo in a new folder, `/Users/sunny/dreadmates-speech`. Never delete or change `/Users/sunny/dreadmates-voices`. 51 GB of disk are free: use 15 at most. Run it with `tools/turn.sh model`. First land `say(who, line, at)` with one placeholder, so others can call it.

**V4. Ten voices.** For each pirate a written voice: age, pitch, accent, temper, one habit of speech. Ten that are told apart with closed eyes. The accents are a pirate crew from many seas, drawn with respect and never as a joke about a people.
- **The ultimate is screamed,** as in Valorant: everyone near hears it, friend and foe, at once, from where the caller stands, and louder than the guns. It begins with the warning (`warn` in `moves.ts`), so there is time to dodge or to stop it. Allies and enemies are told apart: ours clear, an enemy's harder, with another line if that helps ("friend" and "foe" versions are worth trying). A shout spoken calmly is a failure: try several takes, push the level, add grit and distance in code.
- Then short lines, two or three takes each: Q, picked in the choosing screen, hurt, felled, thanks, a chest found, a raider sunk. Bo has a voice too.
- Never two at once from one mouth, never the same take twice running, and rest between small lines. A volume of its own in Esc.
- Small files (mono, about 64 kbit/s), fetched after play begins, ultimates first. A missing one falls back to the written word.
- Check every take by machine (Whisper hears the words, loudness, no clipping), then make a page or a sheet for the owner with all of them to play and to veto. Write `docs/VOICES.md` as `SHANTIES.md` is written: model, licence, settings, seeds.

**V5. The lookout speaks.** *Owner:* "instead of just appearing text on the screen that raiders on the left, the agent on the left side should say 'captain, I see a boat on the left'." The mate who stands on that side and could see her says it, in their own voice, from where they stand: "Captain! Ship to the left!", "Ship dead ahead!", "Behind us!", "Two of them!", and also monster, storm, tornado, land and treasure. Say left and right, not port and starboard. If nobody is on that side, whoever sees her best; alone, Bo. The side is as the *ship* points. A short line with the speaker's name and face shows with it, for those who play without sound. Not more than one call for each raider until she is lost from sight.

**V6. Raiders' shouts,** once Foes has given them ultimates.

## 4. Foes: `r7-foes`

You own the enemy's strength and our own mates' wits.

**F1. Loot in order.** *Owner:* "there were 9 barrels on top of each other, all on a single spot, kept by the AI mates. Also they keep the loot in the far back of the ship in the underdeck: keep it in the middle or start." *Found:* `berth()` in `brain/jobs-loot.ts` looks for a free spot within 0.62 m, but starts at the far end of the hold, and its last resort (`putDown`, `haul.clearing`) may drop anywhere; nothing remembers a spot that another mate is already walking to. No two things may ever lie in one place, whoever sets them down, player or mate, on deck, below, ashore and on a raider: the server finds the nearest clear spot, and a full ship says so. Mates fill the hold from the middle and the foot of the stairs outward, in neat rows, never on the stairs or before a gun. *Done when* a test stows 24 barrels with four mates on each of the four ships and no two are nearer than their width.

**F2. T once, twice, three times.** *Owner:* once "do what it does now"; twice "make our ship parallel to the enemy boat so that abilities land on them"; three times "come so close that we can board". *Found:* today twice means close alongside.
- Twice: parallel, same heading, broadside to broadside, at a distance where every Q and X of our heroes reaches (look up their reaches; about 25 to 35 m). Keep it while she turns, runs or stops.
- Three times: against her side, as twice does today, "Stand by to board!", and he holds there.
- The screen says at once which of the three it is, and a fourth press goes back to the first. How long between presses still counts as the next step, and Bo's warning when the ship is sinking, are yours to settle. Holding T still stops the ship.
- *Done when* 60 simulated cases of each (still, running, circling, with rocks, a storm, two raiders) hold the right distance and angle nine times in ten within a minute.

**F3. T on loot, and "Carry and follow".** *Owner:* "with me on the island and there is this loot, allow me to aim at loot and press T so that the bot carries it to the ship. Also add carry the loot and follow me in the E wheel." T while looking at loot within reach of the eyes: the nearest free mate says so, picks up *that* piece and takes it aboard, then comes back to you. The piece is outlined and the display names what T would do. In the ring: "Carry and follow", they pick up what lies near you and carry it behind you, and set it down when you say stay, or aboard when you go aboard. Nine places in the ring must still be readable: regroup if they are not. Bo leaves the ship for this only if he is ashore already or nobody else is there.

**F4. Raiders look like people.** *Owner:* health "a little higher than a real player", and "just like real players they should have a name hovering above their head. Make the names random so that new players think our bots are another real player." Men 110, captain 120. Names of the kind people choose for themselves in games, a few hundred parts to combine, no real person's or streamer's name, nothing rude, none twice in a raid. Drawn exactly as our own names are (`scene/names.ts`), in the enemy's colour, hidden by wood and distance. Their health as ours is shown. The room code, the crew list and the log must never count them as people.

**F5. Raiders full of powers.** *Owner:* "make them so strong and ability heavy." *Found:* two heroes aboard each, six of the ten allowed, Q only, one of them at a time. Now: every man of a raider plays a hero, at least three of them with their Q, all ten heroes allowed if each has a fair form (Nix, Juno, Marlow, Smoke: find one). And each raider has **one ultimate** in a fight, screamed with its warning, from those that make a good fight on the receiving end. Each can be dodged or stopped, as ours can. They move, dodge, take cover, use the rifle and steel like people, and work together: smoke before boarding, the harpoon before the broadside. No two enemy ultimates at once, never a stun after a stun, and two seconds at least between big things.

**F6. Half and half.** Once everything that hurts has landed. The table at the top says the targets. Count at least 100 raids on fresh seeds for each line: one player, two, three and four, one raider and two, first raid. Say what a simulated player does not do. A lost fight must feel earned. If powers make luck decide, lower the luck and not the number. Then the leftover from `LATER.md`: a beaten raider that slips away while Bo saves the ship.

## 5. World: `r7-world`

You make the sea worth sailing.

**W1. The anchor by the wheel.** *Owner:* "Add the anchor lever behind the driving wheel, not in the front, because it takes too much time. And after lifting it up, unless lowered, keep it above." The lever stands within a step of the helmsman on all four ships, aft of the wheel, and one press works it without losing the wheel for more than a moment. Once up it stays up: see the reading at the top. Find everything that lowers it by itself, Bo first, and tell Foes what you changed in his files. *Done when* a test leaves harbour, stops at sea, fights and sinks a raider and the anchor never goes down unasked.

**W2. Walk the bowsprit.** *Owner:* "allow the user to walk on that long wooden plank." Every ship with one. Narrow, a little slow, one can step off either side into the sea, jump from its end, and be knocked off. Swell and roll must feel right and nothing may jerk: the 10 cm rule holds, and its test covers it. Ropes and headsails do not block the eye or the feet. Mates and boarders do not wander on to it.

**W3. Drawn anew each voyage.** *Owner:* "each has different treasure type and amount of treasure, and make the spawn and treasure random also." *Found:* one island holds the chest, at one of five spots; the others hold little. Give all six their own kind of treasure and their own amount, drawn within bounds from the voyage's seed by the server and kept from the client until found: say, spice, pearls, silver, relics, rum, the hoard. Things worth carrying differently: heavy, fragile, two-handed, floating. What the trader pays follows. The crew's first place is drawn too, out of several safe ones, never within sight of the black island. Maps, clues, goals, Bo and the chart must all follow. Land this before the new islands.

**W4 and W5. Two new islands.** *Owner:* "make 6 islands", with a "new gimmick" for the two new ones. Each gets one idea that changes how one plays there, unlike dig, trade or fight. Leads, better ones welcome:
- **A tide island.** Every few minutes the sea falls and bares a causeway, a wreck and the mouth of a cave full of treasure, then comes back in. A bell warns. Whoever stays too long swims, and the ship may lie aground.
- **A fire island.** It rumbles, smokes and throws glowing rock into the sea, each with a shadow and seconds of warning. The best treasure lies nearest to the crater, and lifting it wakes the mountain: run.
Judge each by one question: would a friend tell another about it? They need their own shape on the horizon, a safe berth, places for Bo and mates, a name on the chart, and must play fair alone and with four. A place between two voyages' ways, at least 250 m from any other. The surf, lee and chart code are lists over `ISLANDS`: check what six cost the sea's shader.

**W6. Storm and thunder.** *Owner:* "Add thundering and storm weather." *Found:* `storm` from 0 to 1 already drives waves, wind and haze, but nothing brings it except the B key. The weather becomes part of the voyage: it builds over minutes, is seen coming on the horizon, and passes. Dark cloud, rain in sheets and on the deck, lightning that lights the whole sea for an instant, thunder that follows as sound does, gusts that push the ship. Lightning may strike a mast, rarely, with a warning, for a little harm. Flashes are soft and rare with reduced motion, and never faster than three a second for anyone. Rain costs one or two draw calls. Bo sails in it. B stays only with `DM_TEST`.

**W7. The tornado.** *Owner:* "a massive tornado which lifts whoever closes in and destroys their ship, and throws the destroyed ship's loot somewhere around it in the ocean." Now and then, only in a storm, one at a time. Seen from 400 m as a leaning column from cloud to sea, heard before it is near, wandering slowly, never over an island or within a haven. Within about 80 m it pulls; within about 25 m it takes a ship, raiders too: she turns, rises, breaks, and everybody aboard is carried round, up and thrown clear, alive but hurt, into the sea. Her cargo rains down in a ring of 40 to 90 m, afloat and worth fetching; the full chest sinks there as chests do. Then a new ship comes as after any loss. One who sails away in time always escapes: full sail beats the pull outside 50 m. Bo keeps clear of it by himself and shouts. Luring a raider into it should work and be glorious. Everything that moves a player goes through the server's word and the shared step, smooth at 150 ms, with a view that does not make people sick.

## 6. Test: `r7-test`

You are the friend who breaks things, and you keep it fast.

**T1. Where we start.** On today's `main`: frame budget over the heaviest scenes, first and later visit, server step, bytes a second, all by the tools there are, so round 6 and 7 compare. Then prepare a list with one line for each of the owner's 23 wishes: how you will prove it in the real game with real keys. Send it to the lead.

**T2. Every landing.** The lead names a commit. Run the browser tests that its changes touch, play the new piece as the owner would, alone and at 150 ms, look at pictures, and say *yes* or exactly what is wrong and how to see it again. Mend clear small faults yourself. Send the rest to the thread that owns them. One browser test for each new thing that could silently break, no more: the suite must not grow by more than 15.

**T3. Speed.** Measure after each large landing and name who spent what. Then win it back: *Looks*' new bodies, six islands instead of four, fog, rain, tornado and two raiders full of heroes at once is the scene to fear, so build that scene in `tools/budget.mjs` early. Look at the sea's shader over six islands, see-through layers, shaders built in the middle of play (each costs 50 to 100 ms), garbage, the server's step with eight clever raiders, and data sent. Read `tools/turn.sh stats` now and then and tell the lead what holds everyone up.

**T4. The whole game,** once wave 3 has landed: all browser and unit tests, the budget, a voyage alone, one with four pages, both at 150 ms, a storm, a tornado, both new islands, a lost ship, two friends boarding at once. Five rounds at most. Say when a round finds nothing worth mending: then we stop.

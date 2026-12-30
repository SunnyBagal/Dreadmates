# Round 4: what the owner found while playing round 3

Six threads build at once, each in its own worktree, and two testers follow. One lead merges. This page says who owns what. If something here is wrong, tell the lead. Do not quietly do it differently.

The owner's own words are quoted. "Found" lines are what a reading of the code showed before the round began: a head start, not a verdict. Check them first.

## Rules for every thread

- Read first: `docs/DECISIONS.md`, `docs/BUILD_PROMPT.md`, this page. The brief's architecture rules hold. Its "out of scope" list no longer covers ultimates, monsters, crew, shops or weapons.
- Smooth first, then feel, then looks, then number of features. Targets at 1080p with four players: p95 ≤ 17.5 ms, p99 < 33.4 ms, ≤ 150 draw calls, ≤ 500k triangles, ≤ 15 MB before play. Create nothing per frame in hot paths. New surfaces go through `surface()` or `submerge()`.
- The server decides movement, hits, damage, loot and gold. `shared` stays plain rules. Nothing moves a player more than 10 cm a step beyond their own walking, except the abilities that do so on purpose in the shared step. What a player's own hand does answers at once. Everything must feel good at 150 ms.
- Put the substance in files of your own. In shared files (`main.ts`, `VoyageRoom.ts`, `battle.ts`, `fight.ts`, `hud.ts`, `schema.ts`, `player.ts`, `index.html`, `style.css`) make small, local additions. Do not reformat or reorder what you are not changing.
- Many small, meaningful commits on your own branch, author as set in git config. Each passes `pnpm typecheck` and `pnpm test`. No filler commits. Never weaken a test to make it pass; when a rule changes on purpose, change its test and say so. **Do not push. Do not merge into `main`.** The lead merges.
- Merge `r4-merge` into your branch before you report, and whenever the lead says something you need has landed.
- Never use ports 5173 and 2567 or the checkout at `/Users/sunny/.t3/projects/pirate-king`: the owner plays there. Run your own server with `DM_TEST=1 PORT=<yours> node --watch server/src/main.ts` and client with `pnpm --filter @dreadmates/client exec vite --port <yours> --strictPort`, and open the page with `&port=<server port>`. Stop only processes you started, and stop them when you finish.
- Our own designs, names, music and sounds only. Record any asset or font and its licence in `docs/ASSETS.md`. No downloaded recordings.
- Do not write to `docs/DECISIONS.md`, `README.md`, `docs/LATER.md` or this page. Put the lines you would add in your report.
- `?test=1` still lands on deck with one press. Anything new before the deck has good defaults and is skipped in tests unless asked for.
- Do not start more threads or agents.
- Look at screenshots of your work (`tools/shoot.mjs`, add shots) and improve what looks poor before you report.
- If one problem resists three different attempts, stop, write down what you learned, and tell the lead.
- **When done, send the lead one message** with `t3_thread_send` (thread id in your prompt): branch and last commit, what works, what you measured, what is not done, tests you changed and why, lines for DECISIONS, README and LATER, and anything another thread must know. Then end your turn. The lead may wake you with follow-ups.

### Sharing one Mac

Waiting for the browser cost more last round than the work did.

- Run only the browser tests your change touches, once, before you report. Only the lead runs the full suite.
- Leave the long adventure test to the lead, unless your change affects that voyage.
- Every browser test, screenshot batch and frame measurement goes through `tools/turn.sh alone <command>`, for three minutes at most. The lead will say when `share` has proved safe for tests and pictures. Frame times always run `alone`.
- Never use a foreground `sleep` or a polling loop to wait. Run the job in the background and carry on with other work.
- Prove rules in unit tests and simulated voyages first. They need no browser.
- At most five threads do browser work at a time. Each keeps at most one job in the queue.

## Settled between threads

**In the code already.** `HERO.GALE`, `SILK`, `SAFFRON`, `JUNO` (5 to 8), and `HANDS.ULT` (2). `buttons` is full, so the ultimate travels in `hands`.

**Keys.** Q ability, **X** ultimate, T as below, everything else as it was.

**Charge.** *Heroes* adds `players[].ult`, 0 to 100, server only, kept off prediction as health is.

**T.** Looking at an enemy ship, T marks her as the one to shoot. Anywhere else T means what it means today. *Mates* owns it.

**More than one raider.** The owner speaks of "multiple ships attacking". Today the state holds one `enemy`. *Raiders* turns this into a short list, two at most, and lands it early. Until then *Mates* asks for enemies through one function that returns a list, so the change is small.

**Enemy ships mend, and headshots exist.** *Raiders* owns every number about raiders and their loot; *Feel* owns the head hit and what it multiplies; *Monsters* owns the guardians. Whoever changes a weapon number tells the other two and reruns `guards.test.ts` and the raid simulation.

**Hurting and helping.** Abilities act on enemies only through `VoyageRoom.targets` and a few plain verbs *Heroes* lands early, such as hold, blind, pull, burn and push, each with a strength and a time. Each enemy says how much of each it feels. The great monster shrugs most of them off. *Raiders* and *Monsters* fill in their side.

**Ships.** *Feel* replaces the `brig` flag with whichever ships a crew may sail.

## Who does what

### Lead: `r4-merge` (ports 2800, 5400)
Merges, keeps the game running, settles questions, wakes the testers, reports to the owner. Builds nothing large.
1. Check what round 3 left unmerged and bring in what is finished: `r3-flag` (1 commit), `r3-speed` (1), `r3-music` (3). Songs with voices wait until the owner has approved them.
2. While the builders are still reading: split `tests/e2e/adventure.spec.ts` in three. *Sail*: cast off and come alongside. *Dig*: start at the island, dig up and load all three finds. *Sell*: start by the trader with cargo aboard, which needs a new test command.
3. Prove `tools/turn.sh share`. One test failed only when two runs shared the Mac, so find which and why, and repeat the side-by-side run at least five times. Tell everyone if it holds. If not, `alone` stays.
4. `.github/workflows/check.yml` is in. It runs only once something is pushed, and pushing needs the owner's yes.
5. Give the owner something to play early: put finished steps on http://localhost:5173 as they land, never while they are playing.
6. Full suite, frame budget and the ten-minute soak on the merged game before calling it done.

### 1. Mates: `r4-mates` (2801, 5401)
1. "When raiders appear and I am driving, Bo should go and handle the cannon and shoot. And if the enemies hit us and there are holes Bo shouldn't leave the cannon unless I leave the driving and handle the cannon." So with a person at the wheel and an enemy about, one mate stays on the guns, holes or not. He moves between guns as she changes sides. When a person takes a gun, or leaves the wheel for one, he is free to mend and bail. Other mates mend meanwhile. An order on G still wins.
   *Found:* `MEND` in `server/src/brain/jobs-ship.ts` scores 53 in a fight and up to 91 as water rises, `CANNON` only 57, so the first bad hole pulls him off. Settle by rule, not by nudging numbers. If he is the only mate and she is truly going down, he shouts how long is left and stays, as the owner asked.
2. "Allow me to press T at the enemy where Bo should aim and shoot those ships." T on an enemy marks her for all gunners: a small mark over her that the crew can see, a word from Bo, and every mate's gun that can bear goes for her until she sinks, leaves or another is marked. With no mark they take the most dangerous. T works from the wheel, on foot, at a gun and through the spyglass, and forgives a near miss at long range.
3. "If a real player wants a cannon Bo is handling, those bots should leave the cannon and pick a different cannon, and if no cannon go to driving or repairing." Pressing F at a gun a mate holds, or walking up to it with nothing else in reach, gives it to you at once, at 150 ms too. He goes to the next gun that bears, else the wheel if it is free, else mending, else bailing. The same courtesy at the wheel, sail and capstan.
4. "Bo while collecting barrels and treasure somehow collects all of them in a single dive, and similarly sells all of the barrels to the trader at the same time. Make it so that he carries a single item at once." One thing in his arms at a time, seen being carried: out to it, back with it, down it goes, then the next. The same at the trader: one barrel over the counter, one sale, back for the next. All mates.
   *Found:* `HOOK` in `jobs-loot.ts` presses F for anything the hook can reach, and `SELL` uses `sellall` (`haul.ts`). Find out how several come aboard in one dive before fixing it. Keep a person's own one-press sale: only the mates change. Then make it worth watching: two mates share the work, and a full hold is sold in a sensible time.
5. Teach mates every hero's Q as *Heroes* and *New heroes* land them. Mates do not use ultimates.
6. Prove it with simulated voyages: a person at the wheel under fire, with holes; two raiders with a mark on one; a person taking each gun in turn; ten barrels afloat, then sold. Count trips, and seconds with no one on a gun.

### 2. Feel: `r4-feel` (2802, 5402)
Fighting feel, names, the Esc panel and the ships.
1. "There should be no animation when we hit a wooden object. There should be no animation hitting any object." A cut that meets a thing (ship, mast, rock, crate, wall) goes through its full swing: no stop, no sparks, no splinters, no shake. A quiet knock is allowed. Cutting an enemy keeps its bite, and a raised blade keeps its clash.
   *Found:* the last part of `update` in `client/src/steel.ts` holds the swing and throws sparks for `wood`.
2. "The gun headshot bullets should do more damage, and when hit the crosshair dot should become red indicating headshot/critical damage." Pistol and rifle, on raiders and guardians, judged by the server at the moment the shooter saw. A head is a shape of its own that moves with the body. Start at double. A body hit keeps today's mark. A head hit turns the dot red for about a third of a second, with its own short sound. Only on the server's word.
   *Found:* no head hit exists: every target is one upright cylinder in `targets.sweep`. The rifle does 95 and a raider has 60, so it matters only once *Raiders* makes them tougher. Agree the numbers with them.
3. "When a player appears in the distance he should be visible. The raiders at a certain distance weren't visible, and because of that I wasn't able to hit them with any of my guns. And they were close enough though." Anyone within rifle range (120 m) in clear air is drawn, stands out from the ship behind, and can be hit where he is drawn. That covers raiders, mates, players, guardians and swimmers.
   *Found:* nothing obvious hides them. Look at `fight.men`, `hidden()` in `main.ts`, the veil in `server/src/veil.ts`, haze, tone against a dark deck, and size on screen. Get a picture at 20, 40, 60, 80 and 120 m by day, dusk, night and storm, and a hit test at each, before and after. Raiders' own muskets reach 48 m. Dark and storm may still hide people, but never someone who is shooting at you.
4. "The name above the players is a little too above, make it appear a little below, above the head." Just over the hat at every distance, standing, swimming, climbing, sitting and down. *Found:* 2.12 m above the feet in `drawNames`, and never smaller than 25 pixels, so it seems to climb as they get further off. The overlap lift adds more.
5. "I want [the Esc menu] to be more simple like normal, no pirate theme, and a bit translucent. When I run paid ads, above and on the right and left there should be space and area to display the sponsors' ads." A plain, modern panel: system letters, flat translucent dark ground, thin lines, clear focus, no wood, no brass, no logo picture. Everything in it today stays. A compact column in the middle, with room kept free at the top (970×90, or 728×90 when narrow) and at each side (300×600, or 160×600), and no ad room where the window is too small for the panel and ads both. Build named empty slots that take no clicks and show nothing, with `?ads=1` outlining them. **No ad code, no outside scripts, no tracking.** Only this panel changes: the rest of the display keeps its look. *New heroes* gives you the words for the ability list; make it short per hero.
6. "Right now there are 2 ships only. And I wasn't able to try the big ship." *Found:* the Brig is locked until 4,000 gold. Make her free to choose from the first voyage, in the choosing screen and at a pier. Check her properly, since the owner has never sailed her: boarding, the hold, holes, bailing, the cannons, Bo, docking at both islands, sinking.
7. Then a third and larger ship from the same `design()` in `shared/src/ship.ts`, with more guns, as the thing gold is for, replacing the Brig on the trader's board. Slow to turn, strong, and more than one person can handle well. Settle her price with *Raiders*, whose loot pays for it.

### 3. Heroes: `r4-heroes` (2803, 5403)
Abilities and ultimates, and the four we have. "Their abilities didn't impress me that much and there isn't any counter to those abilities, also where is the characters' ultimate move? Different abilities like Valorant agents. Except for the one with the grappling gun, and maybe the surfer, I didn't like the other 2." "Don't allow the abilities to spam that much, but to compensate make their Q ability a little more strong."
The first plans are in `docs/GAME_PLAN.md`, "Choose your pirate". Use them as a start, not as law. Tall-tale sailors, not wizards.
1. **Land the ground first, in the first stretch of work, and tell the lead:** the charge, X, the verbs in "Hurting and helping", a table that gives each hero a Q and an ultimate in a file of its own, the display for both (Q's wait, the ultimate's charge, a clear "ready"), and a warning everyone sees and hears when one is let loose. *New heroes* builds on it.
2. **Charge** comes from helping: hits, repairs, bailing, rescues, treasure brought in, a slow trickle otherwise. About one ultimate in each good fight, never two in a row. One per crew at a time.
3. **Q is stronger and rarer.** Roughly 20 to 40 seconds for most, set by what each does. Rook's hook is how he moves, so give it two or three charges that come back slowly in place of today's 3.5 seconds.
4. **Rook and Nix** stay, better: keep what the owner liked, add weight and an ultimate each.
5. **Ember and Tully** are to be thought out again, because the owner did not like them. A skipping ball and a thrown patch are small and unseen. Give each a Q that changes what the crew does for the next ten seconds and that everybody notices. Keep their trades: powder, and timber.
6. **Ultimates that make a story,** each with a shout, a light and a sound of its own, that reads at once to four players and looks grand within the budget.
7. **An answer to everything.** Each Q and ultimate has a cost or an opening, and an enemy who really uses it: they duck the volley, cut the line, brace, scatter, douse the fire. Write the answers in a table and see with *Raiders* and *Monsters* that they happen. Where a raider captain has an ability of his own, the crew must have an answer too.
8. **Together.** Name at least eight pairs across all eight heroes that do more together than apart, build them on purpose with *New heroes*, and show a small word when one comes off. Two friends should find one by accident in their first voyage.
9. Simulate: no hero should carry a raid alone, and any two should clearly beat either one twice.

### 4. New heroes: `r4-newheroes` (2804, 5404)
"Create more characters with amazing abilities which have better synergy and synchronisation."
Four more: **Gale** the Navigator (wind), **Silk** the Trickster (deceit), **Saffron** the Cook (feeding, fire and brews), **Juno** and her thieving monkey. `GAME_PLAN.md` has first ideas for the first two and a line on the others. Better ideas are welcome.
1. **Before building, send the lead and *Heroes* one page:** for each, a Q, an ultimate, its cost, its answer and its partners. A player should want each for a reason of their own. Judge every ability by one question: would a friend watching say "do that again"? The lead answers quickly. Do not wait: start on the bodies.
2. Bodies of their own in our art: told apart by outline at 40 metres, each moving with some character. Within the crew's triangle budget. The monkey is a small creature with a life of his own, on Juno's shoulder when idle.
3. The Q's and ultimates on *Heroes*' ground, in files of your own, server-judged and right at 150 ms. Until it lands, write the plain rules and their tests.
4. Eight in the choosing screen: it still reads at 960 wide, shows both moves in one plain line each with a small moving picture or pose, and says who works well with whom. One of each to a crew still holds, and any of the eight can be hired as a mate.
5. The help text for all eight heroes, for *Feel*'s panel.
Suggestions only: Gale's wall of wind turns balls aside and fills our sail, her rogue wave carries us and rolls them. Silk leaves a false self that draws fire, and false ships that split a raider's guns. Saffron's pot on deck heals who stands by it and sets pistol and blade alight. Juno's monkey steals a gunner's match, or fetches a barrel.

### 5. Monsters: `r4-monsters` (2805, 5405)
"Defeating the monsters is easy, they attack too slow and I single-handedly defeated all 3 of them. They don't attack when I go in the water, so that was one reason I was able to take them out. The boss's attack is strong but dodging is too easy. I want a monster where defeating him takes time and is very difficult, near impossible if solo."
1. **The water is no refuge.** *Found:* `prey()` in `server/src/guards.ts` counts only people on land above the shore line, and a guardian that cannot reach you gives up and heals, but one that is still hunting takes full harm from a swimmer's gun. They now wade to the waist, throw into the shallows, and the lesser ones swim or leap out. Beyond their reach they take cover and heal fast. Firing from the ship, the sea, a rock or a roof must not win.
2. **Quicker and less readable.** *Found:* warnings of 0.5 to 1.05 seconds, long rests, and they stop turning before every blow. Give them chains of blows, a feint, changes of rhythm, a closing rush for those who back away, and a sweep for those who circle. Each blow still has a fair warning that can be learned: hard, never cheap. The two lesser ones work as a pair and guard their master.
3. **"Add more moves to the main monster, like holding his weapon and swinging it rampagingly. And a move like the Evo and hero Valkyrie from Clash Royale."** So: the *Rampage*, anchor in both hands, stamping after you with swing upon swing, that must be outrun, broken or hidden from. And the *Maelstrom*, whirling with the chain out, a wind that drags everyone near towards him and flings loose things about, and a last blow that throws them. Draw both our own way: no copied looks, names or sounds. Then a leap that lands where you were, a pull with the chain, and a ring along the ground to jump over.
4. **A fight in three parts.** More health. At two thirds and at one third he changes: new moves, faster, his bell cracked and burning. He cannot be staggered twice in quick succession. His weak place shows only after his great moves, and there a head shot counts for much. Two people opening him for each other is the way to win. With more people he has more health and turns on each in turn, so numbers alone do not melt him.
5. **How hard.** Rewrite the simulated fights for players better than today's "careful" one, since the owner beat all three where the simulation said they would usually lose. First play the old fight as the owner did and find every trick, water above all, then close it. Targets: one excellent player wins at most 1 in 20, two good ones about 1 in 4, three about half, four about 7 in 10. The fight with him lasts 3 to 6 minutes. Mates count as a little less than good players.
6. A bar with his name while you fight him, music that rises with each part, and a hoard worth it. Losing costs time, not the evening: say what felled you.
7. Show him by strips of pictures (`tools/strip.mjs`) so each move reads at a glance, and keep inside the budget with four players and every effect on.

### 6. Raiders: `r4-raiders` (2806, 5406)
"Defeating them is easy and they drop a lot of loot, make them drop less. Make the raiders smart as well, they don't repair their ships and thus drown easily with few hits and time. Make them medium strong."
1. **Land the list of raiders first** and tell the lead, since everyone reads `enemy`: at most two, each with her own hull, crew, guns, deck to board and flag. Two at once only for a crew that has sold a few chests or sails a bigger ship. Everything that read the one ship (timeline, veil, hook, boarding, spyglass, names, music, mates, sinking, prize) must read the list. Drawing two fighting ships stays in budget.
2. **They mend.** *Found:* `foeHoles` in `server/src/battle.ts` only grows, and each hole leaks for ever. Now her crew patch and pump, one hole at a time, seen doing it, and whoever mends is not shooting. Kill the mender or hit faster than she mends. She has hull as we have, so damage lasts and she cannot mend for ever.
3. **They think.** They keep their broadside on you and cross your stern, fire together, close in when you are weak, turn away to mend when hurt and come back, board you when you are short-handed or stopped, cut a grapple line, take cover from aimed rifles, fetch a dropped man's gun, and work as a pair when they are two: one on each side. They are people, not marksmen: first shots still go wide.
4. **Medium strong.** *Found:* three men of 60 health, a gun every 9 seconds, about four hits in ten, 0.026 per hit on us. Targets, by simulation: one good player with Bo wins about 7 in 10, in 2 to 3 minutes, and sails away needing planks; Bo alone wins about 1 in 4; two players win 9 in 10. The first raider of a voyage is gentler, and they grow harder with each chest sold. Never hopeless: you can always run.
5. **Less loot.** *Found:* `CARGO` in `shared/src/trade.ts` floats up three sure barrels and more, and a prize gives the whole table. Cut a sunk raider to about a third in worth, and a taken one to about double that, so boarding is the braver and better choice. Rerun the ten-voyage table so gold, food and planks still come out short but never stuck, with *Feel*'s new ship as the goal.
6. **Captains with a trick,** after the rest: some raiders have a captain with one ability of his own, plain to see coming, such as smoke, red-hot shot or a boarding hook. This is where our heroes' answers matter. Agree with *Heroes*.

## Testers

They wait until the lead wakes them with a commit, after all building has merged. Each plays with real keys and mouse, plays first and reads the code second, writes down what happened with a picture, fixes clear bugs in small commits on their own branch, and sends the lead a list of anything that would change how the game plays. A failing test gets a cause, never a shrug about a busy Mac.

- **A. Alone, `r4-test-solo` (2821, 5421).** One player, Bo and mates, all ships. Every point the owner made in this round, one by one, marked works, partly or broken with proof. Then all eight heroes, two full voyages, and honest tries to cheat the monster.
- **B. Friends, `r4-test-crew` (2822, 5422).** Two to four browsers, good and bad connections. Every pair of heroes that should work together, all ultimates, two raiders at once, the monster with two, three and four, taking a gun from a mate, joining and leaving mid-fight. Then as a newcomer: what is unclear, ugly, unfair or slow?

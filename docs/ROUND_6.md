# Round 6: ready for friends

The next milestone is a playtest with friends. The owner played round 5 and asked for thirteen things first. Six threads work at once and one lead merges. This page says who owns what. The rules for every thread in [round 4](ROUND_4.md) still hold (worktrees, tests, ports, our own designs, no filler commits), except where this page differs.

**The owner is asleep.** Nobody asks the owner anything. Decide, write the decision and its reason in your report, and make it easy to undo. Nobody buys anything, makes an account or puts the game on a public server.

## What good looks like in the morning

1. Four friends can join with a code, understand the game without help, and lose now and then.
2. Raiders are a real fight. Bo helps and never sails off for no reason.
3. The ships look like ships in a sea story, not toys.
4. It runs clearly faster, on weak machines above all, with before and after measured the same way.
5. `docs/CHANGES_ROUND_6.md` tells the owner what changed, why, and what is not done.

## The plan, gone over three times

**First pass: split by subject.** Thirteen points became four building threads, one for speed and one for testing.

**Second pass: where would they collide?** This changed:
- E is taken: it eats, and it opens the trader's list. Eating moves to **G**, and at the trader **F** opens the list. One thread, *Deck*, owns every key.
- Raiders who are our heroes need the heroes' bodies and powers. *Foes* does not wait for the two new heroes: it uses the eight there are.
- Ships and Speed would both cut triangles. *Ships* owns everything built on a hull. *Speed* owns the rest of the world and the frame itself.
- More raiders at once need room in the budget, so *Speed* lands its cheap wins early.
- Saffron must heal less, yet both testers found her weak alone. So her healing goes down and her fire, today hidden inside the man she faces, is mended.

**Third pass: what could go wrong tonight?** This changed:
- The Mac is on battery and nobody can plug it in. So: small merges, early and often, and `main` is pushed after every green merge. Nothing valuable lives only in a worktree for more than an hour.
- Last round waited more than it worked. There is now one fair queue, `tools/turn.sh`, for browsers, simulations and frame times.
- The game already runs at about 9 ms a frame on this Mac, so "ten times faster" cannot show in frames per second on a 60 or 120 Hz screen. The gain is to be found, and measured, in time on the graphics chip, time on the processor, the first visit (about 11 s on a slow computer), the server's step, and the data sent. We report what we measure, even if it is not ten.
- "Make the Sloop available": the code already allows her. So first find out, by playing, why the owner could not take her.
- Harder raiders and a smarter Bo pull against each other. Both belong to one thread, *Foes*, and one simulation judges them together.

## Sharing one Mac: 10 cores, 16 GB, one graphics chip

- Everything heavy goes through the queue: `tools/turn.sh share` for browser tests and pictures (two at once), `tools/turn.sh unit` for long simulations (`vitest run` queues by itself), `tools/turn.sh alone` for frame times. `tools/turn.sh status` shows who runs and who waits. First come, first served.
- Keep a turn short: at most three minutes for `share`, five for `alone`. Split long work and let others in between.
- One waiting job per thread. Put it in the background and go on with other work. No polling and no foreground `sleep`.
- Run only the unit files your change touches while you work, and all of them once before you report. Only *Test* runs every browser test.
- Memory: at most one dev server and one client per thread, and only while you use them. Close every browser you open.

| Thread | Branch | Server | Client |
|---|---|---|---|
| Lead | `r6-merge` | 2900 | 5500 |
| Ships | `r6-ships` | 2901 | 5501 |
| Deck | `r6-deck` | 2902 | 5502 |
| Foes | `r6-foes` | 2903 | 5503 |
| Heroes | `r6-heroes` | 2904 | 5504 |
| Speed | `r6-speed` | 2905 | 5505 |
| Test | `r6-test` | 2906 | 5506 |

Ports 5173 and 2567 are the owner's game. Only the lead touches them.

## Merging

- Report as soon as **one piece** is finished and its tests pass: branch, commit, one line on what it is. Then go on with the next piece. The lead merges it within minutes. Do not save everything for the end.
- Merge `r6-merge` into your branch before each report.
- Nobody but the lead merges into `r6-merge` or pushes.
- Commits are small and each means something. That is also what the owner wants to see on GitHub.
- With each piece, send the lines for the change list: what the owner will notice, why, how it was checked, how to undo it.

## Settled between threads

**Keys.** Hold **E**: orders. Tap **E**: the one order that makes most sense now. **G**: eat. **F** at the trader: his list. **M**: the map. Q, X, T, R, V and the rest stay. `BTN.EAT` keeps its name and only its key changes.

**Hero numbers.** The two new heroes are 9 and 10. *Heroes* lands their numbers, names and plain bodies first, so nobody else trips over a list of eight.

**Raiders.** *Foes* owns `FOE_MEN`, every number of the raiders, and Bo. If the crew of a raider grows, that lands first, by itself.

**Sizes.** Nobody changes the shape people walk on: decks, rails, ladders, hatches, guns and masts stay where they are for the feet and for the shots. *Ships* changes what is seen.

**Budget for the whole game,** at 1080p with four players: p95 ≤ 17.5 ms, ≤ 150 draw calls, ≤ 500k triangles, ≤ 15 MB. The round starts at 9.3 ms, 131 calls and 426k. We want to end **below** the triangles we started with.

## Who does what

### 1. Ships: `r6-ships`
Points 11, 12 and part of 4. "Make the sail cloth better, remove that kiddish logo from its center, make it like blackish greyish just like Black Flag Resynced." "Look at these ships, make the sail and boat something like this." The owner's pictures are in `/Users/sunny/.t3/worktrees/pirate-king/r6-refs`: `sail-today.jpg` is ours, `ship1` to `ship5` are what the owner likes. Look at all of them first. They show a mood. Copy no emblem, name or exact design from them.
1. **The cloth.** The mark in the middle and the stitched cartoon patches go. Weathered canvas in charcoal and ash grey, with narrow seams from head to foot, creases, stains, salt at the foot, light that comes through when the sun is behind it. Raiders must still be told from us at 200 m.
2. **The rig.** The pictures live from many sails that each belly out: topsails above the main sail, staysails and a jib out to the bowsprit, shrouds with ratlines, crow's nest, blocks and lines. Bigger ships carry more. Sails still furl, and torn sails show damage if that is cheap.
3. **The hull.** Darker, tarred and worn wood, a carved stern with lit windows on the greater ships, gold trim used sparingly, a raked bow, a wet line at the water. Each of the four ships gets her own character.
4. **Pay for it.** Take away what nobody sees: details under the gun carriages, windows on hidden sides, nails, the backs of things. Simpler versions for ships far away. A normal map or a painted shade beats triangles. Report triangles and draw calls for each ship, near and far, before and after.
5. Pictures from the deck, from the wheel, from the sea and at 200 m, at noon, dusk, night and in storm. Judge them beside the owner's pictures. The sail must not block the helmsman's view more than today.

### 2. Deck: `r6-deck`
Points 1, 2, 6 and 13: getting aboard, keys, orders, the map.
1. **The Sloop.** Play as a newcomer and as someone coming back with saved things. Find why she could not be taken, and mend the cause. She is the ship a crew starts with, and it must be plain how to change ships and why a choice is closed.
2. **Room codes.** A short code, five letters without those easily mixed up, shown on the title, in the choosing screen and in Esc, with a button to copy it. A "Join with a code" field on the title: small letters, spaces and a whole pasted link all work. Clear words for a wrong code, a full ship and a ship that is gone. The link still works. The server makes codes and never gives the same one twice at a time.
3. **Orders on E.** Eleven around one ring are too many. Start from this, and improve it: tap E for the order that makes most sense now, and say first in small letters what it would be. Hold E for a ring of six at most: *Guns*, *Board her*, *Save the ship* (mend and bail as needed), *Loot*, *With me / stay here*, *As you see fit*. Q and X while E is held ask for a mate's powers. The numbers 1 to 4 choose the mate, with his face, what he is doing now, and his health. T already calls the ship, so *Fetch me* leaves the ring. Settle what each does in `shared/src/orders.ts` with *Foes*, who owns the mates' heads.
4. Change every place that names a key: prompts, Esc, the first voyage's advice, README lines, tests.
5. **The map, on M.** A sea chart on old parchment: islands with names, us with our heading, crew and friends, the X once we know it, the trader, loot and raiders only while we can see them, marks from the spyglass, wind and north. The captain can click a place and Bo sails there. It must not give away what the server holds back. It stays usable while the ship sails, closes with M or Esc, and costs nothing when shut and next to nothing when open.
6. Then sit down as a friend who has never played: from link to deck to first fight. Mend what confuses.

### 3. Foes: `r6-foes`
Points 7 and 8: strong raiders, and a clever Bo.
1. **Two of our own heroes sail with every raider,** drawn from the eight, never one who is in our crew. They use their Q, come back quicker than ours, and look and sound like themselves with a raider's colours. The rest of her crew fight as Bo does. Every power they use has a warning and an answer. Choose for each hero what his Q means in an enemy's hands, and leave out any that would only annoy.
2. **More than one, often.** The first raid of a voyage is one ship. After that two at once are common, more so with more friends aboard, and they work as a pair. Three only if the frame budget holds, and only against three or four people.
3. **Strong enough to be proud of beating.** Judge by simulation (`tests/unit/crews.ts`, `raid.ts`), with the number of people aboard deciding how hard they are. Targets for ordinary raids: one person with Bo wins about 5 in 10, two people 6 in 10, three or four 6 to 7 in 10. The first raid of a voyage is kinder, about 8 in 10. A loss must feel earned: no hits out of nowhere, always a way to run, and rewards that fit the risk.
4. **Bo goes where he is sent.** "When I press T when I see an enemy ship Bo doesn't always try to close the gap or go towards it to fight it, sometimes runs away somewhere else." Round 5 mended part of it (36857f2). Try T at every distance, bearing and state of ship, with islands between, two raiders, damage, water in the hold, an order still standing. Write each case as a test. When marked, he closes. If the ship would truly sink he says so out loud and asks, and a second T sends him in anyway.
5. **Smarter mates.** Look at what they do in ten whole simulated voyages, with `tools/mates/watch.ts`, and list the ten most foolish things. Mend them, most harmful first. Ideas: the right job before being told, no two on one job, lead the target, swing the ship to bring guns to bear, get clear of a burning keg, come aboard the raider with you and never be left there, buy planks and fruit when short.
6. Fights must stay readable: who is on us, from where, and what they are about to do.

### 4. Heroes: `r6-heroes`
Points 5 and 9: ten heroes.
1. **Land the numbers 9 and 10** with names and plain bodies, everything that counts heroes, and the choosing screen for ten. Tell the lead at once.
2. **Saffron's Q heals too much.** *Found:* `POT` heals 6 health a second for 12 seconds to everyone within 3.5 m, 72 each. Cut it to well under half in all, so it steadies a crew and does not undo a fight. Then mend her fire, which is hidden inside the man she faces at arm's length, so she is not simply weaker.
3. **Two new heroes, each with a Q and an ultimate** and a trade nobody has. First ideas, better ones welcome: *Marlow the Harpooner*, whose Q pins a man or drags loot in on a line, and whose ultimate calls up a whale that breaches under a raider. *Wick the Lamplighter*, whose Q throws a flare that dazzles and shows who hides, and whose ultimate lights a false beacon that draws raiders and their shot away. Judge each by one question: would a friend watching say "do that again"?
4. As in round 4: bodies told apart at 40 m, server-judged, right at 150 ms, an answer to everything, partners among the other eight, mates who can use the Q, help text, sounds of our own.
5. Then the balance of all ten against *Foes*' new raiders. Nobody carries a raid alone. Juno, too, was found weak alone. Lift those who lag.
6. No hero adds a draw call when not aboard. Bodies stay within the crew's triangles.

### 5. Speed: `r6-speed`
Points 3, 4 and 10. "My cracked engineer friend said there is a 10x improvement to be made on the performance. Help me find it and implement it."
1. **Measure before touching anything,** and keep the tool: time on the graphics chip by pass (shadows, sea, sky, ship, islands, effects), our script by system, a frame's garbage, the first visit cold and warm, server step for one and for 25 rooms, bytes a player a second. At 1080p, at the owner's own screen (3.7 million pixels), and as a weak laptop (processor slowed 4 and 6 times). Send the lead the table, and a list of what could be won, largest first.
2. **Then take them in that order.** Look hard at: pixels the sea and sky cost, things painted over many times, shadows drawn again when nothing moved, islands and gardens drawn whole when far or behind us, one mesh for many alike, matrices worked out for things that never move, work done each frame that could be done ten times a second, shaders built late, one large script where the title needs a small one, pictures that could be smaller, the server sending and working out what did not change.
3. **Fewer triangles where nobody looks,** as the owner suggests: fewer and simpler things on the islands, less on the far side. Nothing on a hull: that is *Ships*. Compare pictures with `tools/looks.mjs`. If a person would notice, it is not a saving.
4. Quality steps for weak machines that keep the game pretty, chosen by itself, and a setting in Esc.
5. Land each win by itself with its number before and after. Report plainly what did not help.
6. Later, each time the lead calls: measure the merged game and take back what the others spent.

### 6. Test: `r6-test`
Points 4 and 10. Nothing is merged at first, so:
1. **The playtest kit.** One command that builds the game and serves client and server from one port, so a private server or a tunnel needs one address. A small Dockerfile, not put anywhere. A page `docs/PLAYTEST.md`: how to host it, what each choice costs, a short script for the evening, what to watch, ten questions for friends, and how to tell whether step 1's gate in `GAME_PLAN.md` is met. A quiet log on the server's own disk of how each voyage went (length, sinkings, chests, powers used, joins and drops), with no names and no addresses.
2. **Then the loop, five times at most.** The lead names a commit. Run every browser test in two halves, all unit tests, the frame budget, and play it with real keys: alone, and with two to four browsers at 0 and 150 ms. Mend clear faults yourself in small commits. Send the rest to the thread that owns it, with the way to repeat it. Say when a loop finds nothing worth mending: then we stop early.
3. A failing test gets a cause, never a shrug about a busy Mac. Never weaken one to make it pass.

## The loop

| Step | Who |
|---|---|
| Merge what is ready, check types and units, push `main` | Lead |
| Play it and run everything | Test |
| Measure it and take time back | Speed |
| Mend what was found | Whoever owns it |
| Put it on localhost:5173, write the change list | Lead |

At most five times round. It ends early when a round finds nothing that matters.

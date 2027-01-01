# Fixes 1

Changes on the branch `fixes-1`, from `04ec1d9` (the end of round 7). One commit each. To undo one, run `git log --oneline main..fixes-1`, find it by its title, and `git revert` it.

## A raider you have beaten is yours to sail

**What you will notice.** When her crew is down, go to her wheel, her sail or one of her guns and press F. The ship is yours: your flag goes up, W A S D sails her, C works her anchor, and her guns fire for you. Friends can take her other places. She stays afloat for as long as one of you is aboard. Leave her and she fills and sinks after a minute and a bit, as before.

If you are knocked out aboard her you wake on your own ship. If she sinks under you, you are on your own ship at once. To go back yourself, jump over the side and press F. New raiders still come while you sail her, and go for whichever of your two ships is nearer. They only mean to sink her, never to board her. Bo keeps your own ship beside her, or fights the next raider with it.

This was not a fault but something the game never had: a beaten ship could only be looted. Nobody can patch her. Her own pumps keep up with about two holes, not with ten.

**How it was checked.** Ten unit tests in `tests/unit/prize.test.ts`. Played in Chrome by two friends with real keys and the mouse: her wheel, her anchor, one of her guns, over the side and home with F, and home again when she sinks (`tools/proofs/sailprize.mjs`).

**Undo.** Revert `A raider you have beaten is yours to sail`.

## F takes you back to your ship at once

**What you will notice.** Far from the ship, in the water or ashore, the line at the bottom of the screen says **F  Return to your ship**. One press and you stand on her deck. There is nothing to hold. It is always your own ship, never one you have taken. With no ship above water it says **Return on the next ship**, and you are aboard as soon as she comes.

What you carry stays behind. In the sea the same press lets go of it. Ashore the first press sets it down, and you step away from it and press again: otherwise nobody could put a chest down far from the ship. Going back heals nobody. The old hold of 2 seconds gave full health.

**How it was checked.** Unit tests for one press, for health, for close by the ship, for something in the arms, and for a ship that is under water. Two browser tests press F from the water and read where you are.

**Undo.** Revert `One press of F takes you back to your own ship`.

## Tempest is now Squall

**What you will notice.** The Navigator is called Squall everywhere you read or hear the name. A squall is a sudden, violent wind, which is what she brings. It is short, like Harrow and Smoke. Vane was tried first, but spoken aloud "I am Vane" is heard as "I am vain". The one line she says her name in was spoken again in her own voice. Nothing else about her changed.

**How it was checked.** A machine heard the new line word for word in all six takes, and the clearest pause was chosen. Nobody has listened to it yet. Unit tests, and the browser tests that choose her and name her.

**Undo.** Revert `Call the Navigator Squall`.

## Your arm has an elbow, and the cutlass sounds like one

**What you will notice.** The hand stays on an arm through every cut, and nothing flies across the screen. The arm is thicker, and it bends at an elbow that you see when you wind up, in the heavy cut, when you load a gun and at the wheel. At rest the elbow is just below the picture. Each cut now swells and fades as the blade goes by, and is fuller and about a quarter louder.

The sleeve used to be one stiff cone of 60 cm fixed to the wrist. When the wrist reached the end of its bend, the cone swung off the shoulder and across the picture. Who is hit, how far you reach, the timing and the damage have not changed.

**What it costs.** Nothing that could be measured. The elbow is two bones in an arm that was already drawn: 262,604 triangles before and after, 68 draw calls before and after, and 95 frames in 100 took 9.3 ms or less while swinging, against 9.2 to 9.3 before.

**How it was checked.** Unit tests for the arm's limits in every cut, for the blade keeping the server's line and for the timing of the sound. Swung with real mouse clicks in a browser on the old build and the new, and the pictures compared. The sound was measured, not listened to.

**Undo.** Revert `An arm with an elbow swings the cutlass, and the blade is heard to pass`.

## Raiders fight with their heads

**What you will notice.** Raiders hold their powers for the right moment. Hot shot and harpoons come just before a broadside that will hit, smoke comes when their own guns have just fired, and one power sets up the next. Nearly every raid against one or two of you now has an ultimate in it. The captain carries one too, so he is often the man to shoot when it is called. It is still one a fight, with the same warning, and one hit still stops it. Staying close beside her stops Squall's wave. Her gunners get better as a fight goes on against two or more of you. Nobody has more health.

A warning that one of them is about to use a power now stays up for three seconds. "We are holed!" used to take its place at once, and waits its turn instead.

Their ultimate used to go unused in a third to a half of raids, mostly because the man who had it was already dead.

**How hard it is now.** Raids won by a practised crew, in 150 simulated raids a row on the same seeds. Chance alone moves a row by about 8.

| Crew | Before | Now |
|---|---|---|
| Alone | 50% | 41% |
| Two | 59% | 42% |
| Three | 63% | 50% |
| Four | 50% | 42% |
| Alone against a pair | 51% | 33% |
| Two against a pair | 53% | 45% |
| Three against a pair | 65% | 45% |
| Four against a pair | 47% | 44% |
| Before your first chest | 41% | 33% |

The very first raid of all is still easy: 89% won, against 93%, measured just before the last small changes.

**How it was checked.** The simulated raids above (`tests/unit/powers.ts` runs them again), unit tests, and the raider and battle browser tests. About two minutes of one raid were played in a browser.

**Undo.** Revert `Raiders choose the moment for their powers, and win a little more often than they lose`.

## Juno breaks hearts

**What you will notice.** Juno looks different: black hair with a straight fringe, drawn up through a golden clasp into a high ponytail, a new face, deep red and black clothes with leather straps, a small heart at her throat, and one hand on her hip. Figs still sits on her shoulder. Her hands in first person match.

Both her powers are new. They replace "Fetch!" and "The Whole Family".
- **Q, Heartbreaker.** A heart flies dead straight where you aim, up to 46 metres, and everybody sees it. The first enemy it meets turns pink, gets a heart over his head, and for 7 seconds fights his nearest shipmate. His blows are real and can kill. It can miss, and it stops at wood, rock and water. Aim a little ahead of a moving ship: the words **Turn his head** by the key show when it would hit. The wait is 24 seconds.
- **X, Fight Over Me.** Every man of every raider within 80 metres does the same for 8 seconds, and none of their guns fire.

While it lasts they leave you alone. What they kill counts as yours, so you can loot or take the ship as usual. Mates who play Juno use both. Three of her lines and her shout are new, and so are her two pairs: with Nightshade's straw man one heart turns two heads, and in Nix's whirlpool it holds half as long again.

**How it was checked.** Sixteen unit tests in `tests/unit/juno.test.ts`. Played in Chrome by two friends with real keys, on a good line and at 150 ms (`tools/proofs/hearts.mjs`). In 16 simulated fights with one player alone, Juno won 44%. The six others measured the same way won between 38% and 63%. A machine heard every new line word for word. Nobody has listened to them yet.

**Undo.** Revert `Juno breaks hearts`.

## Ember speaks as the man he is

**What you will notice.** Ember is a huge bearded man, but he had been given a young woman's voice. Now he has a deep, rough, gleeful man's voice, still Irish. Every line is new: his shouts, his small talk and all ten calls of the watch. The words are the same.

**How it was checked.** A machine heard all 28 takes word for word. The middle pitch of his file fell from 539 to 208 Hz, and to between 100 and 141 Hz where he only talks. By the ear of the voice model all 28 are nearer to the other men than to the women. Nobody has listened to them yet.

**Undo.** Revert `Give Ember a man's voice`.

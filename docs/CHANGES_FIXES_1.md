# Fixes 1

Five fixes on the branch `fixes-1`, from `04ec1d9` (the end of round 7). One commit each. To undo one, run `git log --oneline main..fixes-1`, find it by its title, and `git revert` it.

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

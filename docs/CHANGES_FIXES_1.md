# Fixes 1

Five fixes on the branch `fixes-1`, from `04ec1d9` (the end of round 7). One commit each. To undo one, run `git log --oneline main..fixes-1`, find it by its title, and `git revert` it.

## F takes you back to your ship at once

**What you will notice.** Far from the ship, in the water or ashore, the line at the bottom of the screen says **F  Return to your ship**. One press and you stand on her deck. There is nothing to hold. It is always your own ship, never one you have taken. With no ship above water it says **Return on the next ship**, and you are aboard as soon as she comes.

What you carry stays behind. In the sea the same press lets go of it. Ashore the first press sets it down, and you step away from it and press again: otherwise nobody could put a chest down far from the ship. Going back heals nobody. The old hold of 2 seconds gave full health.

**How it was checked.** Unit tests for one press, for health, for close by the ship, for something in the arms, and for a ship that is under water. Two browser tests press F from the water and read where you are.

**Undo.** Revert `One press of F takes you back to your own ship`.

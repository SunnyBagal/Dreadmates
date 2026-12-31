# What changed in round 6

Written as it happens, newest at the bottom of each table. "Checked" says how we know. "Undo" is the merge to revert.

## Your thirteen points

| # | You asked for | State | Where |
|---|---|---|---|
| 8 | T on a raider: Bo goes for her | Done | Before, he never raised the anchor, ignored T in harbour, sailed past her if you looked a little to one side, and drifted off when he went below to patch. Now he closes from anywhere. If the ship would sink of it he says so and asks; a second T sends him in anyway. To stop the ship, hold T while looking away from any raider. **Checked:** about 50 cases in `node tests/unit/sent.ts`, all closing to 80 m. **Undo:** revert 38fe042 and the commit before it |
| 5 | Saffron's pot heals less | Done | 27 health in all, was 72. Her fire bites harder in return, and can now be seen on the man she faces. **Checked:** unit tests, and 40 simulated raids: she wins 70% before and after, against 50% with no hero. **Undo:** revert 1829f90 |
| 1 | The Sloop can be taken | Done | At sea every ship was closed, with only a small note, and at anchor away from a pier her card said "Press to sail her" while the server silently said no. Now the captain may ask for any ship anywhere: at a pier she comes at once, otherwise she waits at the next one, or replaces ours if she sinks. A closed choice says why. **Checked:** played as a newcomer and with four kinds of saved game, unit and browser tests. **Undo:** revert 28e06df |
| 11 | New sail cloth | Done | The crew's mark and the cartoon patches are gone. Weathered charcoal and ash canvas with narrow seams, reef bands, creases, stains and pale salt at the foot; the sun shines through it. Raiders carry blood-red sails with ragged feet. About 1,000 triangles fewer. **Checked:** pictures from the deck, the wheel, the sea, against the sun and beside a raider. **Undo:** revert the merge of 24c76da |
| 2 | Room codes | Done | Every ship has a five-letter code, with no vowels and no letters that look alike. It is on the title, in the choosing screen and in Esc, with a copy button. "Join with a code" takes small letters, spaces or a whole pasted link, and says plainly when a code is wrong, a ship is full or gone. The link still works. **Checked:** unit tests and a browser test with a full crew. **Undo:** revert the merge of 449acd3 |
| 3 | Smooth sooner on weak computers | Done | A computer that cannot keep up now gives up sharpness in one jump, not one step every three seconds, and remembers it for the next visit. **Checked:** simulated on a pretend 60 Hz machine: first 60 a second after 6 s, was 12 s, and at once on the next visit. Not tried on a real weak graphics chip. **Undo:** revert de96ef9. All numbers are in `docs/SPEED.md` |

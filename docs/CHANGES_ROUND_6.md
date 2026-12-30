# What changed in round 6

Written as it happens, newest at the bottom of each table. "Checked" says how we know. "Undo" is the merge to revert.

## Your thirteen points

| # | You asked for | State | Where |
|---|---|---|---|
| 8 | T on a raider: Bo goes for her | Done | Before, he never raised the anchor, ignored T in harbour, sailed past her if you looked a little to one side, and drifted off when he went below to patch. Now he closes from anywhere. If the ship would sink of it he says so and asks; a second T sends him in anyway. To stop the ship, hold T while looking away from any raider. **Checked:** about 50 cases in `node tests/unit/sent.ts`, all closing to 80 m. **Undo:** revert 38fe042 and the commit before it |
| 5 | Saffron's pot heals less | Done | 27 health in all, was 72. Her fire bites harder in return, and can now be seen on the man she faces. **Checked:** unit tests, and 40 simulated raids: she wins 70% before and after, against 50% with no hero. **Undo:** revert 1829f90 |

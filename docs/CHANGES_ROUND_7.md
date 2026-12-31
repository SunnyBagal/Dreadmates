# What changed in round 7

Written as it lands, newest at the bottom. "Checked" says how we know. "Undo" is what to revert. The plan is in [ROUND_7.md](ROUND_7.md).

| Piece | What you will notice | Checked | Undo |
|---|---|---|---|
| P1 | The tenth pirate is "Smoke, the Shadow". Body and powers follow | All unit tests. Not yet in a browser | `d2b3069` |
| L1 | A chest shuts when you lift it, in your hands and in a mate's, and opens where it is put down. With any load the horizon and the crosshair stay clear | Pictures of all six kinds of loot, unit tests | `0903d0b` |
| F1 | No two things ever lie in one place, whoever puts them down. Mates fill the hold in rows from the foot of the stairs outward, never on the stairs or before a gun. With no room, the game says so | Simulated on all four ships: four mates stowed 24 of 24 barrels, none touching. Not yet seen in a browser | `da166d9 151aef3` |
| P2 | Nobody falls to one rifle shot: four to the body or two to the head, for anybody on foot, their captain too. It loads in 2 s, was 2.7. The pistol now bites harder within 8 m (24 a ball) and less beyond 25 m (12), so each gun has its place. The black island is as hard as it was | Unit tests count the shots. 45 whole fights on the black island with the old rifle and 45 with the new: 10 and 11 won. Not yet played in a browser | The four commits d1fee88 to f50f024 |

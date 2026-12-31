# What changed in round 7

Written as it lands, newest at the bottom. "Checked" says how we know. "Undo" is what to revert. The plan is in [ROUND_7.md](ROUND_7.md).

| Piece | What you will notice | Checked | Undo |
|---|---|---|---|
| P1 | The tenth pirate is "Smoke, the Shadow". Body and powers follow | All unit tests. Not yet in a browser | `d2b3069` |
| L1 | A chest shuts when you lift it, in your hands and in a mate's, and opens where it is put down. With any load the horizon and the crosshair stay clear | Played in a browser with real keys, on a quick line and at 150 ms, with eleven kinds of loot, by the bearer and a friend looking on: all 66 steps right | `0903d0b` |
| F1 | No two things ever lie in one place, whoever puts them down. Mates fill the hold in rows from the foot of the stairs outward, never on the stairs or before a gun. With no room, the game says so | Simulated on all four ships: four mates stowed 24 of 24 barrels, none touching. Not yet seen in a browser | `da166d9 151aef3` |
| P2 | Nobody falls to one rifle shot: four to the body or two to the head, for anybody on foot, their captain too. It loads in 2 s, was 2.7. The pistol now bites harder within 8 m (24 a ball) and less beyond 25 m (12), so each gun has its place. The black island is still seldom won, though a shade easier | Unit tests count the shots. 85 whole fights on the black island with each rifle: 16 won with the old, 22 with the new, which may be luck. Nobody won alone. Not yet played in a browser | The four commits d1fee88 to f50f024 |
| W1 | The anchor's lever stands a step from the wheel on all four ships, and C works it while you steer. Once up it stays up until a person lowers it or sends Bo to a berth | Unit tests, pictures by day, night and in storm. Not yet played with real keys | `5c0a762`, `a822d0b` |
| W2 | You can walk out along the bowsprit, step off it, jump from its end or be knocked off. The Brig's foremast stands 2 m further aft for it | Unit tests, pictures. Not walked at 150 ms yet | `c327cdb` |
| W3 | Every voyage starts at one of four places, and each island hides something else in another amount: rum, spice that spoils in the sea, heavy silver, sunken pearls, idols that break. The chart keeps count once you have landed | Unit tests, pictures. Earning is simulated only: a good crew buys the Galleon on voyage 4 if it searches one island a voyage, on 3 if it searches two, and on 5 if none | `90c6ef4 e370d23 62c8852 a21e845` |

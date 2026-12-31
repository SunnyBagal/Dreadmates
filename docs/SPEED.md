# How fast is it, and where does the time go?

Before and after stand side by side here, measured the same way and in the same turn. Before is `e164ce2`, the start of round 6. All on an M1 Pro on battery, with other work on the Mac kept out by `tools/turn.sh alone`.

**Can it be ten times faster?** Not the frame on this Mac. It takes about 5 ms of the 16.7 ms a 60 Hz screen allows, so nobody would see the difference. What can be won is in the first visit and on weak computers.

## The frame, at 1920x1080

Time on the graphics chip in ms. A still frame is drawn and waited for, with parts left out in turn: what a part costs is what the frame saves without it. The browser's clock counts in steps of 0.1 ms, so small numbers are rough, and the parts need not add up.

| Before | All | Shadows and corners | Pixels | Shadows | Sea | Sky | Our ship | Raiders | Islands |
|---|---|---|---|---|---|---|---|---|---|
| Fight in a storm | 2.7 | 1.0 | 1.7 | 0.3 | 1.0 | 0.1 | 0.3 | 0.4 | 0.2 |
| Chase at noon | 2.8 | 0.9 | 1.9 | 0.3 | 1.5 | 0.2 | 0.3 | 0.4 | 0.1 |
| Harbour | 2.1 | 0.6 | 1.5 | 0.3 | 0.5 | 0.1 | 0 | 0.1 | 0.1 |

Our own script, ms a frame while looking all the way round, the middle frame and the slowest in twenty:

| Before | This Mac | Processor 4 times slower | 6 times slower |
|---|---|---|---|
| Fight in a storm | 1.8 / 2.8 | 4.6 / 5.5 | 6.9 / 8.9 |
| Chase at noon | 2.1 / 3.0 | 4.5 / 5.5 | 7.1 / 8.6 |
| Harbour | 2.3 / 3.2 | 3.8 / 4.5 | 5.6 / 6.6 |

Slowing the processor does not slow the graphics chip, and we have no weak one to try. What a weak one gains is worked out, not measured.

## The first visit

Until you can board, in ms, one run each.

| Before | Picture | Ready |
|---|---|---|
| First visit, this Mac | 3,804 | 5,304 |
| First visit, processor 4 times slower | 7,759 | 9,738 |
| Later visit, 4 times slower | 5,460 | 6,383 |

**After** the islands, the gardens under the sea, the hands and the blades' sounds went to workers, and the mesh builder was mended. Processor 4 times slower, before and after in the same turn, at 05:35 on a battery at about 52% with other work going on (load 11 to 13), so the Mac may have been slowed: trust the difference more than the numbers. The hands came after this run and are not in it.

| | Before | After |
|---|---|---|
| First visit, ready, two runs each | 10,201 and 10,173 | 7,254 and 7,388 |
| Later visit, ready, one run each | 6,473 | 3,725 |

**Then** the page began to ask for the shaders it knows of before it joins the crew, not after. Measured the same way against `ac504bb`, which has all of the above, two runs each in one turn, battery about 32%, load 6 to 9:

| | Before | After |
|---|---|---|
| First visit, ready | 7,103 and 7,085 | 6,578 and 6,479 |
| Later visit, ready | 3,620 and 3,647 | 3,592 and 3,618: no real change |

### A page held to 30 pictures a second

To save the battery a browser may show only 30 pictures a second. The game took the long wait between frames for hard work: it drew one new thing a frame behind the title, and later blurred the picture to half its sharpness and remembered that. Now it times the drawing itself. Before is `8ff26fe`, after is `a44d4ac`, which also has the shorter first visit below. In one turn, battery 96% and charging, load 7 to 15. The hold goes by the clock, and every run showed 33.3 or 33.4 ms between pictures. (An older hold left out every second frame, which is 60 on a 120 Hz screen. Its later visits agree with these; its one first visit before was 12,845.) The two rows at 60 are from that older turn, before the shorter first visit:

| Until you can board, ms | Before | After |
|---|---|---|
| 30 a second, later visit, two runs each | 10,077 and 10,253 | 1,737 and 1,725 |
| 30 a second, first visit, one run each | 10,810 | 4,757 |
| 60 a second, later visit, two runs each | 1,380 and 1,381 | 1,381 and 1,401: no real change |
| 60 a second, first visit, one run each | 4,795 | 4,906: one run cannot tell this from noise |

| Sharpness after 16 s of play, held to 30 | Before | After |
|---|---|---|
| New player | 0.5 | 1 |
| Blurred to 0.72 on an earlier visit | 0.5 | 0.85, and on its way back |

**With no graphics chip at all** (`tools/paced.mjs <address> chip`, 640x360) every frame was so long that it passed for a stall, and relief came late or never. Now three long frames running count. One run each: sharpness came down after 6.8 s of play, not 32.7, and the 40 s ran at 5.4 pictures a second, not 4.1. Still not playable, but the game does what it can.

That a weak chip on a held page is still eased off is tested with pretend machines only; we have no weak one.

### Where a first visit goes at 60 pictures a second, processor at full speed

Into shaders, nearly all of it, and most of that is the graphics chip's own compiler, which works on a shader at its first draw. One thing stood out: the wait for the title. Its shaders were ready, and then the first picture halted one to two seconds. `compile` leaves out the shaders that draw shadows, so four were built one after another in the middle of it, and everything on show had its first draw there too. Now shadows and wakes are asked for with the rest, and finished shaders have their first draw while the title waits for the others.

`node tools/firstvisit.mjs`, which itself slows the page by about a second, three runs each by turns, battery 73% and charging, load 6 to 12:

| First visit, ms | Before (`743bae8`) | After |
|---|---|---|
| Title has its picture | 4,346, 4,745, 4,334 | 3,679, 3,324, 3,417 |
| Ready to board | 6,082, 6,441, 6,094 | 5,364, 4,995, 5,073 |

Later visits did not change: 1,623 and 1,570 before, 1,628 and 1,569 after.

What is left: about 1.7 s to load, join and build; about 1.7 s for the title's shaders; and about 1.7 s behind the title, where the first draw of some thirty shaders takes most of the time. Only fewer kinds of shader would shorten that, and that means giving up looks. So we stop here.

## The server

One room: a step takes 0.07 to 0.19 ms (middle) of the 16.7 it has. With 100 players in 25 rooms: middle 0.22, slowest in a hundred 0.36 ms, no late steps, 47% of one core, and 5.7 KB/s to each player. Light enough that we left it alone.

## Where round 7 starts

The round 6 game (`4bed7c0`), measured on 31 December, 17:59 to 18:34, on mains power. The Mac was never quiet: the load stood between 8 and 77 and another program had a core to itself. So trust draw calls, triangles and bytes, then graphics-chip time, and script and start times least.

| Allowed: 150 calls, 500k triangles, p95 17.5 ms | Most calls | Most triangles | p95, worst scene | Load |
|---|---|---|---|---|
| Galleon, 20 scenes | 124 (`moves`) | 398k (`pair`) | 9.4 ms | 13 to 77 |
| Brig, 4 scenes | 115 (`chart`) | 364k (`chart`) | 9.3 ms | 19 to 21 |
| Cutter, 2 scenes | 112 (`chart`) | 343k (`chart`) | 9.3 ms | 27 to 31 |
| **`feared`, Galleon** | 114 | 395k | 9.3 ms | 23 |
| **`shrouded`, Galleon** | 120 | 381k | 9.3 ms | 19 |

`feared` and `shrouded` are for this round: a storm between two islands, two raiders with heroes, and Nix's or Smoke's ultimate. Today they hold no tornado, whirlpool, fog or new islands, and the tool says so. All scenes made 57 shaders at the start and none in play, and fetched 2.3 to 2.5 MB before play.

| | |
|---|---|
| Graphics chip, whole frame | fight 3.3 ms, chase 3.3, harbour 2.2 (load 22) |
| Our script, middle and slowest in twenty | fight 1.7 / 2.9 ms, chase 1.6 / 4.3, harbour 1.2 / 4.0 |
| First visit, ready, two runs | 4,320 and 4,279 ms (load 8 to 11) |
| Later visit, ready, two runs | 1,450 and 1,391 ms (load 16 to 18) |
| First visit, processor 4 times slower, one run | 6,825 ms (load 23) |
| A step of the server, middle and slowest in a hundred | 0.21 / 0.32 ms with four and Bo boarding with abilities, the dearest of nine scenes (load 20) |
| Sent to each player | 8.1 KB/s in that scene, 5.7 with 100 players in 25 rooms |
| 100 players | step 0.22 / 0.80 ms, 0.05% of steps late, half of one core (load 18 to 19) |

**One long frame is not explained:** 58 ms once, in an earlier make of `feared` with Marlow's whale in it, at the end of a full run. No shader was made there. It did not come back in the scene as it is now, but the whale is no longer in that one.

## Both ships' powers at once

The owner felt a halt when our ship and a raider used their powers together. Played with real keys at the owner's size, 2526x1464 at 120 Hz (8.3 ms a beat), sound on, our key going down as her warning begins. A quiet Mac unless it says otherwise.

| | Longest frame | |
|---|---|---|
| Chrome, all ten heroes | 18 ms | our script at most 5 ms, the server's step 13 ms. In some plays a power did not go off, and those were not played again |
| Chrome, shaders never compiled before | 17 ms | all 138 changed for the run |
| Chrome beside two whole unit runs | 18 ms | load 10 to 12. On the night of the halt it was 60 to 100 |
| Chrome beside two 1920x1080 test pages and four small ones | 26 to 32 ms | about 134 missed beats a scene; 95 in 100 frames within 17 ms, as in the owner's five bad minutes |
| Brave, first use after opening, Smoke against Gale | **300, 66 and 50 ms in 3 of 39** | the other 36 at most 18 ms. None on a second use, and none in 204 quiet seconds |

**The halts in Brave are not explained.** None of the 17 runs that were recorded had one. Known of the three: they fell as a power was called or took hold, our script had taken 1 to 2 ms, the page was not busy, and no shader of ours was made.

**It is not the words over the game, as far as one beat can tell.** Nearly every first use misses one beat (15 to 18 ms) as the shout comes up, and the longest single job in the graphics process just then is the browser painting it with the gauges about it (11 ms), then another as the ultimate takes hold (11 ms). With a small layer kept for the shout, the dial and the notes, and the shout tried out unseen on coming aboard, those jobs fell to 5 ms and to nothing. The beat was still missed: in 7 of 8 first uses before and 8 of 8 after, taking turns in Brave. In the records of both the late picture had slipped before the painting began, and afterwards nothing long was at work in the page or the graphics process. So it was taken out again. What the beat waits for is not known. Whether shorter paint jobs would prevent a halt cannot be told either, as none has been recorded.

The log now has a line `halt` for each picture over 100 ms, with the powers on in both ships (`node tools/evening.mjs --story`).

## Measure it again

```
URL=http://localhost:<client> PORT=<server> tools/turn.sh alone node tools/frame.mjs fight harbour     (B=http://localhost:<another build> puts two side by side)
FRESH=1 SLOW=4 URL=... PORT=... tools/turn.sh alone node tools/cold.mjs 1 1
HZ=30 URL=... PORT=... tools/turn.sh alone node tools/cold.mjs 1 2     a page held to 30 pictures a second
PORT=... tools/turn.sh alone node tools/held.mjs        whether such a page is blurred for nothing
SHIP=4 PORT=... CLIENT=... tools/turn.sh alone tools/with.sh node tools/together.mjs smoke.qx+gale.x        both ships' powers at once (`vite build --minify false` first; BRAVE=1, TRACE=<folder>)
URL=... PORT=... tools/turn.sh share node tools/startup.mjs        what our script does before play, by function
tools/turn.sh alone node tools/server/step.mjs --seconds 6 --warm 3 --again 2
tools/turn.sh alone node tools/load.mjs --players 100 --seconds 10 --warm 4 --port 2915
```

## What did not help

- **Coarser reading of the sea's ripples and noise** (anisotropy 8 down to 4, 2 and 1). The battery was running low and the chip gave about twice the times it gave earlier, so no gain stood clear of the noise. Left as it was.
- **Three.js's check of each new shader** seems to take a second of a first visit (`getProgramInfoLog`). It only waits for the chip: with the check off the wait moved elsewhere, the total was no shorter and one frame halted for 0.7 s. It stays on, and finds mistakes.
- **No smoothing of edges** saved about a sixth of a frame at 1920x1080, in one noisy run. Ropes and rails turn jagged, so it is not worth it.
- **Working out less in the sea and sky** where it comes to nothing (no storm, no surf, no haze). The picture was the same to the eye, and 30 paired turns at 2526x1464 gave 0.0 ms in a storm and at night, and 0.1 ms worse by day, of about 4.7.
- **A step down in sharpness when a 120 Hz screen gets only 60.** Beside heavy test pages 0.85 does bring the missed beats from about 134 to 45 a scene. But the rule for it never acted there, and to weigh the drawing it waits for the chip, which took 40 to 66 ms each time. So it made halts of its own. The easing that is in the game weighs in the same way once frames are long; whether that hurts a slow machine was not measured.

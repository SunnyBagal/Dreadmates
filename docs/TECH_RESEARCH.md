# Dreadmates: technical research

Checked 29 December 2026. **Verified** means read in official docs, a published package or a primary paper. **Reported** means one third-party source. **Our design** means our own reasoning, to be proven in the prototype.

## Decisions

| Area | Decision | Why |
|---|---|---|
| Renderer | Three.js r188, `WebGLRenderer` | WebGPURenderer's per-object cost issue is still open and marked high priority (verified) |
| Server | Colyseus 0.18 | Now includes client prediction, reconciliation, interpolation and lag compensation (verified) |
| Transport | WebSocket | Colyseus calls its WebTransport support not battle tested (verified) |
| Collision | Small custom code shared by client and server | Same result on both sides, no physics engine to download (our design) |
| Ocean | Up to 8 Gerstner waves shared by shader, client and server | Cheap, and every ship floats on the same sea |
| Ship | Generated from one definition in code | Visual hull, deck and colliders always match. Blender is not installed here (our design) |

## The three hard problems

### 1. Walking on a moving ship
Colyseus docs have **no guidance** for a player riding another moving object. Its prediction rule is that the movement step must depend only on the player's state and inputs.

**Our design:** store and predict the player in **ship-local coordinates**, on a deck that is flat and still in that space. The step never reads the ship's world position, so replaying it always gives the same answer. The ship's motion is applied only when drawing. Changing frame (jumping off, climbing on) is decided by the server, converted through world space, and visually smoothed.

### 2. The ship and the sea must agree
Remote objects are drawn about 100 ms in the past. If the ship is drawn in the past but waves are drawn now, the ship visibly floats wrong.

**Our design:** send only the ship's x, z, heading, speed and flood level. Each client works out height, pitch and roll from the wave formula, using **one render time for both ship and sea**.

### 3. Water inside the hull
Draw an invisible, depth-only lid over the hull interior before drawing the water. The sea then fails the depth test inside the ship. This technique is used in several engines (reported); a more complex Three.js version uses a mask render target.

## Water
- Gerstner points move sideways as well as up. To find the height at a position, start there, displace, subtract the sideways error, and repeat 4 times. Keep total steepness below 1 (reported).
- Sample several hull points, then fit height and tilt, with damping (reported).
- **Rare's approach in Sea of Thieves** (verified, SIGGRAPH 2018): blend deep and sub-surface colour using view angle, sun direction and a wave-peak mask; put foam on peaks and around objects; blend foam with hand-made textures; use more foam in storms. They use FFT waves. We can take the look without the FFT.
- Rare draws clouds as simple lit geometry in a blurred low-resolution buffer, not ray marching. Ropes are curves bent in the vertex shader (verified).

## Three.js r188 traps (verified in release notes and migration guide)
- `Water2`, `Refractor`, SSR, TAA and the older GTAO, SAO and SSAO passes were removed. Many tutorials still use them.
- Ambient and hemisphere lights now add reflections on standard materials, so old lighting values look different.
- `BatchedMesh` needs its maximum sizes set up front.
- `compileAsync` only helps when compiled for the same render target and lights as the real frame. First texture and geometry uploads also cause freezes (reported), so draw every effect once while loading.

## Colyseus 0.18 (names checked in published packages)
- Client package is `@colyseus/sdk`. The older `colyseus.js` is still at 0.16.
- Server: `defineInput`, `setFixedTimestep`, `allowRewindState`, `rewind.lastSeenBy`, `simulateLatency`. Core needs Node 22 or later.
- Client: `Predict.get(room)`, `attachAll`, `reconciler`, `sim`, `spawns`, `value`, `tick`.
- Exactly one input per fixed step. Each frame: tick, send, then read.
- `COLYSEUS_LATENCY=150` adds a 150 ms round trip. It is a steady delay, not jitter or packet loss.
- `@colyseus/loadtest` runs fake players.
- Docs disagree in places: `PREDICTION.md` shows `smoothing`, while the published types use `smoothMs`. Trust the installed types.

## Assets
| Source | Licence | Notes |
|---|---|---|
| [Kenney Pirate Kit](https://kenney.nl/assets/pirate-kit) | CC0 | 70 assets, tagged boat, ship, island, character |
| [Quaternius Pirate Kit](https://quaternius.com/packs/piratekit.html) | CC0 | 71 models including animated characters; includes glTF |
| [Poly Haven](https://polyhaven.com/license), [ambientCG](https://ambientcg.com) | CC0 | Textures and skies |

Kits suit islands, props and characters. Ships, cannons and chests need more detail than kits usually give.

## Ships 3D and Salty Seas
- Familiar controls worth keeping: WASD, mouse, F to interact, V to change camera, click to fire.
- Salty Seas has separate sail-power and sail-angle stations. A sinking ship goes down slowly, leaving time to board.
- Neither publishes its engine or performance notes. Ships 3D's description mentions a helper bot for solo players.

## Building with an AI agent
Reported by practitioner guides: pin exact versions, check installed types rather than memory, keep game rules separate from drawing, use a seed and test hook, read game state instead of guessing from pixels, and fail tests on any console error. Software-rendered headless browsers are fine for checking behaviour but **meaningless for frame rate**.

## Sources
- [Three.js r188](https://github.com/mrdoob/three.js/releases/tag/r188), [migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide), [WebGPU issue 30560](https://github.com/mrdoob/three.js/issues/30560), [BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html)
- [Colyseus 0.18](https://colyseus.io/blog/colyseus-018-is-here/), [prediction](https://docs.colyseus.io/netcode/client-prediction), [determinism](https://docs.colyseus.io/netcode/determinism), [lag compensation](https://docs.colyseus.io/netcode/lag-compensation), [recipes](https://docs.colyseus.io/netcode/recipes), [server input](https://docs.colyseus.io/netcode/server-input)
- [The Technical Art of Sea of Thieves](https://history.siggraph.org/wp-content/uploads/2022/09/2018-Talks-Ang_The-Technical-Art-of-Sea-of-Thieves.pdf)
- [Gerstner waves and buoyancy](https://www.shanebrumback.com/tutorials/threejs-gerstner-waves-buoyancy.html), [boat water masking](https://discourse.threejs.org/t/parametric-boat-with-dynamic-water-masking/88150), [first-render freezes](https://discourse.threejs.org/t/reduce-first-render-lag-renderer-compileasync-is-not-doing-anything/86191)
- [Three.js with AI agents](https://gamesbyai.win/guides/threejs-with-ai-agents/), [AI playtesting](https://gamesbyai.win/guides/playtesting-games-with-ai/)
- [Salty Seas how to play](https://saltyseas.io/how-to-play.html), [Ships 3D](https://www.crazygames.com/game/ships-3d)

// Takes screenshots of a running dev game: node tools/shoot.mjs [shot ...]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { ACT, DAY, TIDE_ROUND, whenHour, COUNTER_AT, GUARD_POSTS, HOARD_AT, ISLANDS, LAIR, SHIPS, groundHeight, TRADER, TREASURE, TRADER_AT, WRECKS, anchorLever, berthOf, digSite, inland, seaBed, spritRoot, spritTip, spritTop, wreckToWorld } from '../shared/src/index.ts';
const OUT = process.env.OUT ?? new URL('../.shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const ship = (from, to) => ({ ship: true, from: { x: from[0], y: from[1], z: from[2] }, to: { x: to[0], y: to[1], z: to[2] } });
// On the black island: a camera `far` metres in front of a guardian, `turn` round it, looking at it, and that guardian held in an act.
const guard = (i, act, age, far, turn = 0.5, up = 1.7, look = 1.2, more = {}) => { const g = GUARD_POSTS[i], a = g.yaw + turn, y = groundHeight(g.x, g.z); return { at: 'lair', storm: 0, wait: 2500, pose: act === undefined ? [] : [{ i, act, age, ...more }], cam: { from: { x: g.x + Math.sin(a) * far, y: y + up, z: g.z + Math.cos(a) * far }, to: { x: g.x, y: y + look, z: g.z } } }; };
const lair = (from, to) => ({ at: 'lair', storm: 0, wait: 2500, cam: { from: { x: LAIR.x + from[0], y: from[1], z: LAIR.z + from[2] }, to: { x: LAIR.x + to[0], y: to[1], z: LAIR.z + to[2] } } });
// Under water. A spot `out` metres off an island's waterline in direction `g`, `up` metres above the bed; and one in a wreck's own space.
const off = (i, g, out, up) => { const o = ISLANDS[i], e = inland(o, o.x + Math.sin(g), o.z + Math.cos(g)) + 1 + out, x = o.x + Math.sin(g) * e, z = o.z + Math.cos(g) * e; return { x, y: seaBed(x, z) + up, z }; };
// Off the end of the first pier: so far out to sea, so high, so far along.
const byPier = (out, y, z) => { const o = ISLANDS.find((i) => i.pier); return { x: o.quay.x + o.side * out, y, z: o.quay.z + z }; };
const byWreck = (n, x, y, z) => { const p = { x: 0, z: 0 }; wreckToWorld(WRECKS[n], x, z, p); return { x: p.x, y: WRECKS[n].y + y, z: p.z }; };
// The same on the first raider, as she sails; and one of her captains at his trick: `play` 1 for the warning and 2 for the thing itself.
const hers = (from, to) => ({ ...ship(from, to), foe: true });
const trick = (kind, play, still, cam) => ({ storm: 0, hour: 11, wait: 200, foe: { far: 20, bearing: 1.57, heading: 0 }, test: { anchor: 1, holdFire: true, trick: kind }, until: `(__dm.net().voyage.foes[0].trick >> 2 & 3) === ${play}`, still, cam });
const sea = (from, to, more = {}) => ({ storm: 0, wait: 2500, cam: { from, to }, ...more });
const v = (x, y, z) => ({ x, y, z });
const onDeck = { storm: 0, wait: 1500, place: [0, 1.5, 3.6], yaw: 0.25, pitch: -0.05 };
const boarded = { storm: 0, wait: 1200, item: 1, hour: 11, test: { holdFire: true }, foe: { far: 26, bearing: 1.57, heading: 0 }, after2: { aboard: [0.3, -1.2] } };
const crab = GUARD_POSTS.find((g) => g.kind === 0), byCrab = { at: 'lair', storm: 0, wait: 2500, land: [crab.x + Math.sin(crab.yaw) * 2.7, crab.z + Math.cos(crab.yaw) * 2.7], yaw: (crab.yaw + Math.PI) % (Math.PI * 2), pitch: -0.25, pose: [{ i: GUARD_POSTS.indexOf(crab), act: ACT.HUNTING, age: 1 }] };
// Cameras are placed for the cutter. Shots starting with "brig" sail the second ship.
const SHOTS = {
  menu: { storm: 0 },
  side: { storm: 0, sail: 1, wait: 5000, cam: ship([-15, 4, 9], [0, 3.4, 0]) },
  stern: { storm: 0, sail: 1, wait: 5000, cam: ship([7, 4.5, -17], [0, 3, 2]) },
  above: { storm: 0, sail: 1, wait: 5000, cam: ship([10, 22, -20], [0, 0, -4]) },
  deck: { storm: 0, wait: 2000, cam: ship([-1, 4.4, -6.2], [0.1, 1.6, 2.5]) },
  bow: { storm: 0, wait: 2000, cam: ship([0.5, 3.4, 6.4], [0, 1.6, -2]) },
  cannon: { storm: 0, wait: 1500, cam: ship([-0.5, 3.1, -0.6], [2.1, 1.8, 0.9]) },
  broadside: { storm: 0, wait: 1500, cam: ship([6, 2.6, 3.5], [1.8, 1.5, -0.6]) },
  stairs: { storm: 0, wait: 1500, cam: ship([0, 3.2, 0.4], [0, 1.9, -4]) },
  stairside: { storm: 0, wait: 1500, cam: ship([-0.7, 2.9, -1.6], [1.5, 1.7, -3.3]) },
  compass: { storm: 0, wait: 1500, cam: ship([-0.45, 3.85, -5.5], [-0.78, 3.5, -4.7]) },
  // The compass from behind the wheel: under way, after a turn to port, looking down, and the same on the brig.
  helmturn: { storm: 0, sail: 1, wait: 2000, station: 1, key: 'KeyA', hold: 3500 },
  helmdown: { storm: 0, sail: 1, wait: 3000, station: 1, yaw: 0, pitch: -0.65 },
  helmside: { storm: 0, wait: 1500, cam: ship([-2.1, 3.9, -6.4], [-0.3, 3, -4.6]) },
  brighelm: { level: 2, storm: 0, sail: 1, wait: 4000, station: 1 },
  // The display in bright sun, a dark storm and at night, on a big, a small and a middling screen.
  displayday: { storm: 0, hour: 11, wait: 1500, size: [2560, 1440], item: 2, test: { breach: 2, flood: 0.3, hurt: 36 } },
  displaystorm: { storm: 1, hour: 15, sail: 0.7, wait: 1500, station: 1, size: [960, 540] },
  displaynight: { storm: 0, hour: 1, wait: 1500, station: 10, foe: [60, 40], size: [1440, 900], crew: 1 },
  alarm: { storm: 0, wait: 1500, test: { breach: 3, flood: 0.3 } },
  helm: { storm: 0, sail: 1, wait: 4000, station: 1 },
  hold: { storm: 0, wait: 1500, cam: ship([0.1, 1.05, 1.1], [-0.1, 0.4, -3.4]) },
  holdstairs: { storm: 0, wait: 1500, cam: ship([-0.4, 1.0, -3], [0.1, 0.5, 2.4]) },
  cabin: { storm: 0, wait: 1500, cam: ship([0.55, 1.25, -2.4], [-0.1, 0.1, -6.2]) },
  cabinback: { storm: 0, wait: 1500, cam: ship([-0.9, 1.4, -6.1], [0.5, 0.3, -2.4]) },
  winch: { storm: 0, sail: 0.6, wait: 1500, cam: ship([-1.7, 3.1, -2.2], [0, 2.1, 0]) },
  brigcabin: { level: 2, storm: 0, wait: 1500, cam: ship([0.7, 1.9, -4.9], [-0.2, 0.3, -11]) },
  brigwinch: { level: 2, storm: 0, wait: 1500, cam: ship([-2.2, 4.2, -1.6], [0, 3, 1.2]) },
  hatch: { storm: 0, wait: 1500, cam: ship([-1.2, 3.6, 5.3], [0, 0.6, 1.8]) },
  nest: { storm: 0, sail: 1, wait: 3000, place: [0, 10.5, 0.85], yaw: 0.5, pitch: -0.25 },
  nestup: { storm: 0, wait: 2000, cam: ship([-1.6, 3, -3.6], [0, 9.5, 0.2]) },
  water: { storm: 0, wait: 2500, swim: true, cam: ship([9.5, 4, 3], [2.4, -1, 0]) },
  rock: { storm: 0, wait: 2000, cam: { ship: false, from: { x: 62, y: 9, z: 150 }, to: { x: 100, y: 9, z: 196 } } },
  reef: { storm: 0, wait: 2000, cam: { ship: false, from: { x: 74, y: 9, z: 166 }, to: { x: 88, y: -3, z: 180 } } },
  crew: { storm: 0, wait: 1500, crew: 3, cam: ship([0.4, 3.6, -4.6], [0, 2.3, 0.2]) },
  storm: { storm: 1, sail: 0.7, wait: 5000, cam: ship([-17, 5, 8], [0, 4, 0]) },
  stormhelm: { storm: 1, sail: 0.7, wait: 5000, station: 1 },
  third: { storm: 0, sail: 1, wait: 4000, station: 1, third: true },
  chase: { storm: 0, sail: 1, wait: 4000, station: 1, third: true, yaw: 0, pitch: -0.12 },
  tholdaft: { storm: 0, wait: 1500, third: true, place: [0, -0.45, 0.9], yaw: 3.14, pitch: -0.1 },
  tholdfore: { storm: 0, wait: 1500, third: true, place: [0.6, -0.45, -1], yaw: 0, pitch: -0.1 },
  tcabin: { storm: 0, wait: 1500, third: true, place: [0, -0.45, -3.4], yaw: 3.14, pitch: -0.15 },
  tstairs: { storm: 0, wait: 1500, third: true, place: [0, 0.6, 2.6], yaw: 3.14, pitch: -0.2 },
  tdoor: { storm: 0, wait: 1500, third: true, place: [0, -0.45, -2], yaw: 1.2, pitch: 0 },
  aim: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.06, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  aimfar: { storm: 1, wait: 2600, station: 12, yaw: 1.2, pitch: 0.17, foe: { far: 90, bearing: 1.2, heading: 0 }, test: { holdFire: true } },
  gunout: { storm: 0, wait: 1500, station: 12, yaw: 2.1, pitch: 0.2, cam: ship([-0.4, 3.6, -1.2], [2.3, 2, 1]) },
  bogun: { storm: 0, sail: 1, wait: 5500, station: 1, yaw: 0.6, pitch: -0.2, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  bogunside: { storm: 0, sail: 1, wait: 5500, station: 1, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true }, cam: ship([-1.2, 3.5, 1.6], [1.4, 2.2, -1.4]) },
  holes: { storm: 0, wait: 1500, test: { breach: 4, flood: 0.12 }, cam: ship([0.1, 1.05, 1.1], [-0.1, 0.2, -3.4]) },
  drowned: { storm: 0, wait: 1500, test: { breach: 4, flood: 0.62 }, cam: ship([0.1, 1.2, 1.1], [-0.1, 0.1, -3.4]) },
  bailcall: { storm: 0, wait: 1500, place: [0.9, 1.5, 4.8], yaw: 3.3, pitch: -0.15, test: { flood: 0.6 } },
  bailcallbelow: { storm: 0, wait: 1500, place: [0.6, -0.45, -1.4], yaw: 0, pitch: 0.35, test: { flood: 0.4 } },
  bailfill: { storm: 0, wait: 1500, place: [1.2, 1.5, -0.6], yaw: -0.3, pitch: -0.35, test: { flood: 0.5, bucket: 1 } },
  bailfillbelow: { storm: 0, wait: 1500, place: [0.8, -0.45, 0.9], yaw: 3.3, pitch: -0.25, test: { flood: 0.4, bucket: 1 } },
  bailthrow: { storm: 0, wait: 1500, place: [0.3, 1.5, -1.2], yaw: 0.9, pitch: -0.25, test: { flood: 0.5, bucket: 2 } },
  planking: { storm: 0, wait: 1500, place: [1.2, -0.45, -1], yaw: 1.4, pitch: -0.2, test: { hull: 0.6, planks: 3 }, key: 'KeyR', hold: 1200 },
  hook: { storm: 0, wait: 1500, place: [0.9, 1.5, 2.2], yaw: 3.6, pitch: -0.15, test: { flood: 0.5 } },
  pail: { storm: 0, wait: 1500, place: [1.2, 1.5, 1.4], yaw: 1.57, pitch: -0.1, test: { flood: 0.5, bucket: 2 } },
  pour: { storm: 0, wait: 1500, place: [1.2, 1.5, 1.4], yaw: 1.57, pitch: -0.1, test: { flood: 0.5, bucket: 2 }, click: 170 },
  pailthird: { storm: 0, wait: 1500, third: true, place: [0.9, 1.5, 2.2], yaw: 2.6, pitch: -0.15, test: { flood: 0.5, bucket: 2 } },
  gun: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: -0.12, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  gunfire: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: -0.12, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true }, click: 120 },
  hits: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: -0.17, foe: { far: 38, bearing: 1.55, heading: 0 }, test: { holdFire: true }, click: 1150 },
  gunfar: { storm: 0, wait: 2600, station: 12, yaw: 1.1, pitch: 0.4, foe: { far: 130, bearing: 1.1, heading: 0 }, test: { holdFire: true } },
  // No ship carries a mortar yet, so this lends her one, on our screen only.

  // As a gunner who judges her well: held on her, loading, and as the ball goes home.
  g_on: { storm: 0, sail: 1, wait: 3000, station: 12, yaw: 1.3, pitch: 0.1, foe: { far: 75, bearing: 1.3, heading: 0 }, test: { holdFire: true }, chase: true },
  g_onstorm: { storm: 1, sail: 1, wait: 3000, station: 12, yaw: 1.3, pitch: 0.1, foe: { far: 60, bearing: 1.3, heading: 0 }, test: { holdFire: true }, chase: true },
  g_loading: { storm: 0, sail: 1, wait: 3000, station: 12, yaw: 1.3, pitch: 0.1, foe: { far: 60, bearing: 1.3, heading: 0 }, test: { holdFire: true }, chase: true, click: 420 },
  g_struck: { storm: 0, sail: 1, wait: 3000, station: 12, yaw: 1.3, pitch: 0.1, foe: { far: 60, bearing: 1.3, heading: 0 }, test: { holdFire: true }, chase: true, struck: true },
  g_splash: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.1, click: 60, after: 1500 },
  g_near: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: -0.02, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  g_mid: { storm: 0, sail: 1, wait: 3000, station: 12, yaw: 1.3, pitch: 0.1, foe: { far: 95, bearing: 1.3, heading: 0 }, test: { holdFire: true } },
  g_storm: { storm: 1, sail: 1, wait: 3000, station: 12, yaw: 1.3, pitch: 0.08, foe: { far: 80, bearing: 1.3, heading: 0 }, test: { holdFire: true } },
  g_right: { storm: 0, wait: 2600, station: 11, yaw: -1.4, pitch: 0.05, foe: { far: 60, bearing: -1.4, heading: 0 }, test: { holdFire: true } },
  g_night: { hour: 23, storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.04, foe: { far: 60, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  g_brig: { level: 2, storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.03, foe: { far: 65, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  g_brigright: { level: 2, storm: 0, wait: 2600, station: 13, yaw: -1.7, pitch: 0.2, foe: { far: 130, bearing: -1.7, heading: 0 }, test: { holdFire: true } },
  g_empty: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.12 },
  g_far: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.3 },
  mortar: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: -0.25, foe: { far: 60, bearing: 1.5, heading: 0 }, test: { holdFire: true }, mortar: true },
  bo: { storm: 0, wait: 2500, cam: ship([1.9, 4.6, -3.2], [0, 3.1, -5.9]) },
  gunthird: { storm: 0, wait: 2600, station: 12, yaw: 1.6, pitch: -0.05, third: true, foe: { far: 45, bearing: 1.5, heading: 0 }, test: { holdFire: true }, click: 60 },
  volley: { storm: 0, wait: 2600, station: 10, yaw: 1.5, pitch: 0.05, foe: { far: 40, bearing: 1.5, heading: 0 }, test: { holdFire: true }, click: 120, cam: ship([8, 3.4, 3], [3, 1.6, -2]) },
  enemy: { storm: 0, wait: 3000, foe: { far: 26, bearing: 1.5, heading: 0 }, test: { holdFire: true }, cam: ship([10, 3.5, 8], [24, 3, 2]) },
  enemypair: { storm: 0, hour: 11, wait: 3000, foe: { far: 34, bearing: 0.5, heading: 0 }, test: { holdFire: true, foe2: { far: 44, bearing: -0.3, heading: 0.4 } }, cam: ship([-4, 9, -20], [4, 2, 20]) },
  // Her crew at work, from close by her own rail.
  mending: { storm: 0, hour: 11, wait: 200, foe: { far: 20, bearing: 1.5, heading: 0 }, test: { anchor: 1, holdFire: true }, then: { holed: 4 }, until: '__dm.fight().foes[0].men.work.includes(1)', still: 700, cam: hers([-6.4, 4.6, 3.4], [-1, 1.7, 0]) },
  pumping: { storm: 0, hour: 11, wait: 200, foe: { far: 20, bearing: 1.5, heading: 0, flood: 0.5 }, test: { anchor: 1, holdFire: true }, until: '__dm.fight().foes[0].men.work.includes(2)', still: 700, cam: hers([-6.4, 4.6, 3.4], [-1, 1.7, 0]) },
  // Her captain's tricks: each while there is still time to stop it, and at work.
  smokepot: trick(1, 1, 1100, hers([-4.6, 5.4, -2.2], [0, 3, -5.4])),
  smoke: trick(1, 2, 2600, ship([-3, 5.5, -9], [16, 2, 12])),
  brazier: trick(2, 1, 2200, hers([-6, 4.2, 4.4], [-1, 2, 0])),
  brazierfar: trick(2, 1, 2200, ship([-1.5, 3.4, -1], [20, 2.5, 0])),
  hotshot: { ...trick(2, 2, 0, ship([-5, 7, -10], [14, 2, 2])), test: { anchor: 1, trick: 2 }, until: '__dm.fight().foes[0].since.some((s) => s < 0.25)', still: 60 },
  hookswing: trick(3, 1, 1300, hers([-6, 4.2, 4.4], [-1, 3, 0])),
  hooked: trick(3, 2, 1200, ship([-5, 6, -8], [9, 1.6, 4])),
  hookedeye: { ...trick(3, 2, 1200), place: [0.2, 1.5, -0.5], yaw: 1.35, pitch: -0.12, cam: undefined },
  enemyhurt: { storm: 0, wait: 3500, foe: { far: 30, bearing: 1.5, heading: 0, flood: 0.8 }, test: { holdFire: true }, cam: ship([10, 3.5, 6], [30, 3, 2]) },
  holed: { storm: 0, wait: 1500, test: { breach: 3 }, cam: ship([-0.3, 1.0, 1.2], [0.8, 0.1, -3]) },
  flooded: { storm: 0, wait: 1500, test: { breach: 2, flood: 0.45 }, cam: ship([-0.1, 1.15, 1.6], [0.2, 0.2, -3]) },
  patch: { storm: 0, wait: 1500, test: { breach: 2, flood: 0.1 }, place: [0.7, -0.45, -2.4], yaw: 1.6, pitch: -0.4 },
  sinking: { storm: 0, wait: 5200, test: { flood: 1 }, cam: { ship: false, from: { x: -17, y: 6, z: 10 }, to: { x: 0, y: 0, z: 0 } } },
  // What a fight leaves on her: half gone, nearly gone, the brig, and a raider the worse for wear.
  scars: { storm: 0, sail: 1, wait: 4000, test: { hull: 0.5 }, cam: ship([-11, 3, 5], [0, 2.4, 0]) },
  scarsclose: { storm: 0, wait: 2000, test: { hull: 0.4 }, cam: ship([-5, 1.6, 0.5], [0, 1.1, -1.2]) },
  scarsbad: { storm: 0, sail: 1, wait: 4000, test: { hull: 0.08 }, cam: ship([13, 4, 9], [0, 4, 0]) },
  scarsbrig: { level: 2, storm: 0, sail: 1, wait: 4000, test: { hull: 0.2 }, cam: ship([-22, 5, 12], [0, 5, 0]) },
  scarsfoe: { storm: 0, wait: 3500, foe: { far: 24, bearing: 1.5, heading: 0, flood: 0.7 }, test: { holdFire: true }, cam: ship([6, 3.5, 10], [24, 3, 9]) },
  mended: { storm: 0, wait: 1500, test: { hull: 0.2 }, then: { hull: 0.75 }, cam: ship([-5, 1.6, 0.5], [0, 1.1, -1.2]) },
  // Going down with her, through your own eyes and from behind; swimming clear; and the next ship a long way off.
  ride1: { storm: 0, wait: 2600, test: { flood: 1.01 }, place: [0, 2.2, 1], yaw: 0, pitch: 0 },
  ride2: { storm: 0, wait: 2600, test: { flood: 1.3 }, place: [0, 2.2, 1], yaw: 0, pitch: 0.25 },
  ride3: { storm: 0, wait: 1000, test: { flood: 1.65 }, place: [0.9, 1.5, 3], yaw: 3.14, pitch: 0.3 },
  ridethird: { storm: 0, wait: 2600, test: { flood: 1.3 }, place: [0, 2.2, 1], yaw: 0, pitch: 0, third: true },
  rideblack: { storm: 0, wait: 1500, test: { flood: 1.8 }, place: [0, 2.2, 1], yaw: 0, pitch: 0 },
  castaway: { storm: 0, wait: 1500, test: { flood: 1.4 }, swim: true },
  down: { storm: 0, wait: 700, test: { hurt: 100 }, third: true },
  swim: { storm: 0, wait: 2500, swim: true },
  pause: { storm: 0, wait: 1500, pause: true },
  // Everything the interface can show at once, over bright sky.
  hud: { storm: 0, wait: 2500, crew: 2, yaw: 2.2, pitch: 0.15, place: [0, 2.2, 1], foe: { far: 45, bearing: 1.5, heading: 0 }, test: { hurt: 40, breach: 1, flood: 0.2, holdFire: true }, hud: [2, 1, 2, 0.6] },
  hudsmall: { storm: 0, wait: 2500, size: [1280, 720], yaw: 2.2, pitch: 0.15, place: [0, 2.2, 1], hud: [3, 1, 1, 0] },
  hudbig: { storm: 0, wait: 2500, size: [2560, 1440], yaw: 2.2, pitch: 0.15, place: [0, 2.2, 1], hud: [1, 0, 0, 0] },
  hudnight: { hour: 23, storm: 0, wait: 2500, crew: 1, yaw: 2.2, pitch: 0.05, place: [0, 2.2, 1], foe: { far: 45, bearing: 1.5, heading: 0 }, test: { hurt: 40, holdFire: true }, hud: [3, 1, 1, 0] },
  hudstorm: { storm: 1, wait: 2500, yaw: 0.6, pitch: 0.05, place: [0, 2.2, 1], hud: [2, 2, 2, 0] },
  menusmall: { at: 'home', storm: 0, wait: 1500, menu: true, size: [1280, 720] },
  menubig: { at: 'home', storm: 0, wait: 1500, menu: true, size: [2560, 1440] },
  pauseads: { storm: 0, wait: 1500, pause: true, query: '&ads=1' }, pauselaptop: { storm: 0, wait: 1500, pause: true, query: '&ads=1', size: [1440, 700] }, pauseheroes: { storm: 0, wait: 1500, pause: true, page: 'controls', to: '#hero-keys', size: [1280, 1000] }, pausepairs: { storm: 0, wait: 1500, pause: true, page: 'controls', to: '#pair-keys', size: [1280, 1000] }, pausekeys: { storm: 0, wait: 1500, pause: true, page: 'controls', query: '&ads=1', size: [1280, 680] },
  pausesmall: { storm: 0, wait: 1500, pause: true, size: [960, 540] },
  brigside: { level: 2, storm: 0, sail: 1, wait: 5000, cam: ship([-24, 5, 14], [0, 5, 0]) },
  brigstern: { level: 2, storm: 0, sail: 1, wait: 5000, cam: ship([13, 7, -30], [0, 5, 4]) },
  brigdeck: { level: 2, storm: 0, wait: 2000, cam: ship([-1.6, 6.2, -10.4], [0.4, 3.2, 6]) },
  brighold: { level: 2, storm: 0, wait: 2000, cam: ship([0.1, 1.6, 2.9], [-0.1, 0.8, -5]) },
  // The voyage. Everything above happens out at sea; these say where the ship lies.
  home: { at: 'home', storm: 0, wait: 2500 },
  homewide: { at: 'home', storm: 0, wait: 2500, cam: { from: { x: -130, y: 22, z: -330 }, to: { x: -60, y: 5, z: -400 } } },
  title: { at: 'home', storm: 0, wait: 2500, menu: true },
  pier: { at: 'home', storm: 0, wait: 2500, cam: ship([-13, 5, -13], [2, 2, 2]) },
  // The tide island at high water and at low.
  tide_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, cam: { from: { x: 235, y: 24, z: -445 }, to: { x: 335, y: 2, z: -510 } } },
  tidebank_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, cam: { from: { x: 316, y: 4, z: -478 }, to: { x: 338, y: -1, z: -454 } } },
  tidecave_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, cam: { from: { x: 368, y: 1.6, z: -523 }, to: { x: 382, y: 0, z: -516 } } },
  tideberth_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, cam: { from: { x: 255, y: 3, z: -546 }, to: { x: 290, y: 1, z: -520 } } },
  tideair_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, cam: { from: { x: 450, y: 70, z: -400 }, to: { x: 345, y: 0, z: -500 } } },
  tidefoot_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, land: [333, -478], yaw: 0.05, pitch: -0.1 },
  tidein_high: { at: 'tide', storm: 0, wait: 2500, phase: 60, land: [383.5, -516], yaw: -1.57, pitch: 0 },
  tide_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, cam: { from: { x: 235, y: 24, z: -445 }, to: { x: 335, y: 2, z: -510 } } },
  tidebank_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, cam: { from: { x: 316, y: 4, z: -478 }, to: { x: 338, y: -1, z: -454 } } },
  tidecave_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, cam: { from: { x: 368, y: 0.4, z: -523 }, to: { x: 382, y: 0, z: -516 } } },
  tideberth_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, cam: { from: { x: 255, y: 3, z: -546 }, to: { x: 290, y: 1, z: -520 } } },
  tideair_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, cam: { from: { x: 450, y: 70, z: -400 }, to: { x: 345, y: 0, z: -500 } } },
  tidefoot_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, land: [333, -478], yaw: 0.05, pitch: -0.1 },
  tidein_low: { at: 'tide', storm: 0, wait: 2500, phase: 205, land: [383.5, -516], yaw: -1.57, pitch: 0 },
  tidefar: { at: 'tide', storm: 0, wait: 2500, phase: 205, cam: { from: { x: 70, y: 5, z: -460 }, to: { x: 330, y: 6, z: -520 } } },
  tidebell: { at: 'tide', storm: 0, wait: 2500, phase: 243, cam: { from: { x: 322, y: 14, z: -512 }, to: { x: 337, y: 16, z: -528 } } },
  tideturn: { at: 'tide', storm: 0, wait: 2500, phase: 276, cam: { from: { x: 316, y: 4, z: -478 }, to: { x: 338, y: -1, z: -454 } } },
  treasure: { at: 'treasure', storm: 0, wait: 2500, cam: { from: { x: -365, y: 16, z: -95 }, to: { x: -440, y: 4, z: -160 } } },
  treasurefar: { at: 'treasure', storm: 0, wait: 2500, cam: { from: { x: -250, y: 7, z: 40 }, to: { x: -440, y: 6, z: -160 } } },
  trader: { at: 'trader', storm: 0, wait: 2500, cam: { from: { x: -490, y: 14, z: -615 }, to: { x: -560, y: 4, z: -680 } } },
  traderfar: { at: 'trader', storm: 0, wait: 2500, cam: { from: { x: -400, y: 8, z: -500 }, to: { x: -560, y: 6, z: -680 } } },
  ashore: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 7 },
  mark: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 1.8, pitch: -0.5 },
  dig: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 1.2, pitch: -0.5, key: 'KeyF', hold: 2600 },
  digthird: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 1.2, pitch: -0.2, key: 'KeyF', hold: 2600, third: true },
  carry: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 4, pitch: -0.1, test: { hands: 1 } },
  carrythird: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 4, pitch: -0.15, test: { hands: 1 }, third: true },
  shop: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 3, pitch: -0.05, test: { hands: 1 } },
  sold: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 2, pitch: -0.05, test: { hands: 1 }, key: 'KeyF', hold: 700 },
  shopfront: { at: 'trader', storm: 0, wait: 2500, cam: { from: { x: TRADER.x + 19.5, y: 3.7, z: TRADER.z + 2.6 }, to: { x: TRADER.x + 11, y: 4, z: TRADER.z } } },
  shopside: { at: 'trader', storm: 0, wait: 2500, cam: { from: { x: TRADER.x + 17, y: 5, z: TRADER.z - 7 }, to: { x: TRADER.x + 11, y: 3.5, z: TRADER.z } } },
  shopin: { at: 'trader', storm: 0, wait: 2500, cam: { from: { x: TRADER.x + 12.9, y: 3.6, z: TRADER.z + 0.7 }, to: { x: TRADER.x + 9.5, y: 3.3, z: TRADER.z - 0.3 } } },
  // The trader's price list: with gold to spend, with little, with a barrel in the arms, and on small and large windows.
  stall: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 0.4, pitch: -0.05, test: { gold: 840 }, key: 'KeyF', hold: 300 },
  stallpoor: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 0.4, pitch: -0.05, test: { gold: 45, stock: [0, 1, 2], planks: 5 }, key: 'KeyF', hold: 300 },
  stallsmall: { at: 'trader', storm: 0, wait: 2500, size: [960, 540], ashore: 'shop', back: 0.4, pitch: -0.05, test: { gold: 840, hands: 4 }, key: 'KeyF', hold: 300 },
  stallbig: { hour: 22.5, at: 'trader', storm: 0, wait: 2500, size: [2560, 1440], ashore: 'shop', back: 0.4, pitch: -0.05, test: { gold: 4200 }, key: 'KeyF', hold: 300 },
  carrybarrel: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 9, pitch: -0.05, test: { hands: 4 } },
  carrykeg: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 9, pitch: -0.1, test: { hands: 5 }, third: true },
  shopthird: { at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 0.2, pitch: -0.1, test: { hands: 1 }, third: true },
  eat: { at: 'home', storm: 0, wait: 2500, test: { hurt: 50 }, key: 'KeyG', hold: 700 },
  // Three finds from one pit: digging the second, and all three out.
  dug: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 1.4, pitch: -0.45, key: 'KeyF', hold: 5550 },
  deeper: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 1.4, pitch: -0.45, key: 'KeyF', hold: 8600 },
  alldug: { at: 'treasure', storm: 0, wait: 2500, ashore: 'site', back: 1.4, pitch: -0.45, key: 'KeyF', hold: 15600 },
  stowed: { storm: 0, wait: 2000, place: [0, 1.5, 5], yaw: 0, pitch: 0, test: { stow: [4, 8, 4, 5, 4, 8, 4, 4] }, cam: ship([1.2, 3.6, 2.6], [-0.1, 1, -2.4]) },
  stowedbelow: { storm: 0, wait: 2000, test: { stow: [4, 8, 4, 5, 4, 4], under: [-0.45, -1.9] }, cam: ship([0.1, 1.05, 1.1], [-0.1, 0.1, -3.4]) },
  keg: { storm: 0, wait: 3000, afloat: [[5, 9, 4]], test: { spark: 2.7 }, cam: ship([3, 3.4, -3], [9, 0.5, 4]) },
  flotsam: { storm: 0, wait: 3000, swim: true, afloat: [[4, 9, 2], [3, 8, 5], [8, 11, 6], [5, 10, 4]], cam: ship([4, 3, 0], [9, 0, 4]) },
  // Repair planks: adrift, in the arms, spare on deck, and by the wreck on Gullbone.
  planks: { storm: 0, wait: 3000, swim: true, afloat: [[10, 8, 2], [10, 10.5, 5], [4, 11, 1]], cam: ship([4, 2.6, 0], [9, 0, 3]) },
  plankshand: { storm: 0, wait: 2000, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.2, test: { hands: 10 } },
  planksthird: { storm: 0, wait: 2000, place: [0, 1.5, 0.95], yaw: 0.3, pitch: 0, test: { hands: 10 }, cam: ship([1.6, 3, 3.4], [0, 2.2, 0.95]) },
  plankswreck: { at: 'treasure', storm: 0, wait: 2500, cam: { from: { x: TREASURE.x + 6.6, y: 3.2, z: TREASURE.z + 45.5 }, to: { x: TREASURE.x + 3, y: 1.4, z: TREASURE.z + 41 } } },
  // A raider gone down, and the marks to her cargo.
  cargo: { storm: 0, sail: 0, wait: 3500, place: [1.6, 1.62, 3.2], foe: { far: 24, bearing: 1.2, heading: 0, flood: 1 }, yaw: 1.2, pitch: -0.12, test: { holdFire: true } },
  // Let go of in deep water: gulls, bubbles, and a rope to haul it up.
  sunk: { storm: 0, wait: 3000, swim: true, hands: true, key: 'KeyF', hold: 200, after: 2500, third: true, yaw: 0.6, pitch: -0.25 },
  chestdeck: { storm: 0, wait: 3000, place: [0, 2.2, 1], pitch: -0.3, test: { hands: 1 }, third: true },
  // The black island and what sleeps there.
  lairfar: lair([-330, 7, 150], [0, 8, 0]), lairsea: lair([-120, 9, 45], [0, 7, 0]), lairabove: lair([-62, 46, -34], [2, 0, 0]), lairpath: lair([-37, 3.2, 1.5], [0, 4.5, 0]), lairhollow: lair([-7.5, 5.6, 1], [19, 3.2, 0]), lairback: lair([95, 14, -60], [10, 6, 0]),
  hoard: { at: 'lair', storm: 0, wait: 2500, cam: { from: { x: HOARD_AT.x - 3, y: groundHeight(HOARD_AT.x, HOARD_AT.z) + 1.7, z: HOARD_AT.z + 1.8 }, to: { x: HOARD_AT.x, y: groundHeight(HOARD_AT.x, HOARD_AT.z) + 0.4, z: HOARD_AT.z } } },
  skullasleep: guard(1, ACT.ASLEEP, 5, 4.5), skullawake: guard(1, ACT.HUNTING, 5, 4.2), skullsnap: guard(1, ACT.SNAP, 0.42, 3.6, 0.3), skullbite: guard(1, ACT.SNAP, 0.66, 3.8, 0.7), skullcoil: guard(1, ACT.POUNCE, 0.6, 4.6, 0.4), skullleap: guard(1, ACT.POUNCE, 0.87, 5, 0.6, 1.2, 1.8), skulldead: guard(1, ACT.DEAD, 3, 4.5),
  wardenasleep: guard(0, ACT.ASLEEP, 5, 7, 0.5, 2.2), wardenawake: guard(0, ACT.HUNTING, 5, 6, 0.3, 1.7, 2.2), wardensmash: guard(0, ACT.SMASH, 0.85, 6.5, 0.4, 1.7, 2.6), wardenhit: guard(0, ACT.SMASH, 1.3, 6.5, 0.8, 2, 1.6), wardenwind: guard(0, ACT.THROW, 0.8, 6.5, 0.4, 1.7, 2.2), wardenthrow: guard(0, ACT.THROW, 1.32, 11, 1.1, 3, 1.4), wardenside: guard(0, ACT.HUNTING, 5, 6, 1.6, 1.8, 2), wardendead: guard(0, ACT.DEAD, 3, 6.5, 0.5, 2.4),
  // The great moves, in the part of the fight each belongs to.
  wardenrampage: guard(0, ACT.RAMPAGE, 1.4, 7, 0.5, 1.8, 2.2), wardenreap: guard(0, ACT.REAP, 0.74, 7, 0.5, 1.8, 2), wardenrush: guard(0, ACT.RUSH, 0.95, 7, 0.7, 1.7, 1.8), wardenpull: guard(0, ACT.PULL, 0.98, 11, 1.1, 3, 1.4, { part: 1 }),
  wardenwhirl: guard(0, ACT.WHIRL, 2.6, 13, 0.4, 4, 1.8, { part: 1 }), wardenleap: guard(0, ACT.LEAP, 1.15, 17, 0.7, 5, 2.4, { part: 1, out: 9 }), wardenring: guard(0, ACT.RING, 1.35, 15, 0.4, 4.6, 1.2, { part: 2 }), wardenturn: guard(0, ACT.TURN, 1.9, 7, 0.3, 1.8, 2.4, { part: 2 }), wardenopen: guard(0, ACT.REELING, 1.4, 5, 0.4, 1.7, 1.5, { part: 2 }), skullrake: guard(1, ACT.RAKE, 0.52, 4, 0.4), skullcover: guard(1, ACT.COVER, 1.5, 4.2, 0.5),
  // What it is like to stand there with all of them up.
  felled: { at: 'lair', storm: 0, wait: 1200, land: [LAIR.x + 3, LAIR.z], yaw: Math.PI / 2, pitch: -0.05, after2: { guards: 'wake' }, then: 2500, fall: true },
  brawl: { at: 'lair', storm: 0, wait: 1200, land: [LAIR.x + 3, LAIR.z], yaw: Math.PI / 2, pitch: -0.05, after2: { guards: 'wake' }, then: 3300 },
  // The Galleon, all round and below, from the wheel, at a gun, at a pier, and hurt.
  galleonside: { level: 3, storm: 0, sail: 1, wait: 5000, cam: ship([-32, 7, 19], [0, 7, 0]) }, galleonstern: { level: 3, storm: 0, sail: 1, wait: 5000, cam: ship([17, 9, -38], [0, 6, 4]) },
  galleondeck: { level: 3, storm: 0, wait: 2000, cam: ship([-2.2, 7, -13.4], [0.4, 3.2, 6]) }, galleonbow: { level: 3, storm: 0, wait: 2000, cam: ship([1.8, 5.6, 14.6], [0, 3, 0]) },
  galleonhold: { level: 3, storm: 0, wait: 2000, cam: ship([0.1, 1.7, 3], [-0.1, 0.8, -6]) }, galleoncabin: { level: 3, storm: 0, wait: 1500, cam: ship([0.8, 2, -6.4], [-0.2, 0.3, -14]) },
  galleonhelm: { level: 3, storm: 0, sail: 1, wait: 4000, station: 1 }, galleongun: { level: 3, storm: 0, wait: 2600, station: 14, yaw: 1.5, pitch: 0.03, foe: { far: 65, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  galleonhome: { level: 3, at: 'home', storm: 0, wait: 2500, cam: ship([-30, 11, -30], [2, 4, 2]) }, galleonscars: { level: 3, storm: 0, sail: 1, wait: 4000, test: { hull: 0.2 }, cam: ship([-30, 6, 16], [0, 6, 0]) },
  galleonsea: { level: 3, storm: 1, sail: 1, wait: 4000, cam: ship([26, 10, 22], [0, 5, 0]) },
  // Every ship from the side, and what the owner asked to have changed on them: the anchor's lever, the way down, the hold, the stairs, the room under the quarterdeck and the mortar.
  ...Object.fromEntries([['sloop', 4, 0.8], ['cutter', 1, 1], ['brig', 2, 1.65], ['galleon', 3, 2.2]].map(([n, level, k]) => [`line_${n}`, { level, storm: 0, hour: 11, sail: 1, wait: 4000, cam: ship([-15 * k, 4.5 * k, 9 * k], [0, 3.4 * k, 0]) }])),
  sloopdeck: { level: 4, storm: 0, hour: 11, wait: 1500, cam: ship([-0.6, 4.6, -5], [0.1, 1.4, 2.6]) }, slooppier: { level: 4, storm: 0, hour: 11, wait: 1500, cam: ship([1.4, 3.6, 4.6], [-0.2, 1.4, -1.5]) },
  brigfore: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([1.6, 5, 0.6], [-0.6, 3, 11]) }, brighatch: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([-1.9, 5, 8], [0, 1.4, 3.6]) },
  brigstairs: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([-0.4, 4.4, 0.4], [0.4, 3.2, -5.6]) }, brigstairside: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([-0.6, 3.8, -2.6], [2.8, 2.9, -4.9]) },
  brighouse: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([0.5, 3.8, -5.9], [-0.1, 3.1, -11]) }, brighouseback: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([-1.1, 3.9, -10.6], [0.5, 3.1, -5.6]) },
  brigwalk: { level: 2, storm: 0, hour: 11, wait: 1500, place: [0, 2.2, -4.4], yaw: 3.14159, pitch: -0.05 }, brigrow: { level: 2, storm: 0, hour: 11, wait: 1500, cam: ship([-1.4, 5.4, -4.6], [1.6, 2.4, 5.4]) },
  galleonstairs: { level: 3, storm: 0, hour: 11, wait: 1500, cam: ship([-0.6, 4.9, -0.6], [0.3, 3.7, -7.6]) }, galleonhouse: { level: 3, storm: 0, hour: 11, wait: 1500, cam: ship([0.7, 4.2, -8], [-0.1, 3.4, -15]) },
  galleonmortar: { level: 3, storm: 0, hour: 11, wait: 1500, cam: ship([2.2, 6.9, -9.6], [-0.2, 5.2, -13.6]) }, galleonlower: { level: 3, storm: 0, hour: 11, wait: 1500, cam: ship([-0.6, 1.8, -5], [1.2, 0.5, 2.8]) },
  galleonports: { level: 3, storm: 0, hour: 11, wait: 1500, cam: ship([14, 3.6, 6], [3, 1.6, 0]) },
  brighome: { level: 2, at: 'home', storm: 0, wait: 2500, cam: ship([-24, 9, -24], [2, 3, 2]) },
  // Night and the hours between. Everything above is shot in the golden evening; HOUR=23 takes any of them at another hour, STORM=1 in bad weather, and TAG=night- goes before the names of the files.
  nightdeck: { hour: 23, storm: 0, wait: 2500, cam: ship([-1, 4.4, -6.2], [0.1, 1.9, 2.5]) },
  nighthelm: { hour: 23, storm: 0, sail: 1, wait: 4000, station: 1 },
  nightside: { hour: 23, storm: 0, sail: 1, wait: 5000, cam: ship([-15, 4, 9], [0, 3.4, 0]) },
  nightmoon: { hour: 23.4, storm: 0, wait: 2500, cam: { from: { x: 6, y: 4, z: -16 }, to: { x: 10, y: 8, z: 30 } } },
  nighthome: { hour: 23, at: 'home', storm: 0, wait: 2500, cam: ship([-13, 5, -13], [2, 2, 2]) },
  nightfar: { hour: 23, at: 'home', storm: 0, wait: 2500, cam: { from: { x: 110, y: 5, z: -220 }, to: { x: -30, y: 4, z: -400 } } },
  nighttrader: { hour: 23, at: 'trader', storm: 0, wait: 2500, ashore: 'shop', back: 5, pitch: 0.02 },
  nightfoe: { hour: 23, storm: 0, wait: 3000, foe: { far: 38, bearing: 1.5, heading: 0 }, test: { holdFire: true }, cam: ship([4, 3.6, 4], [24, 3, 0]) },
  nightstorm: { hour: 23, storm: 1, sail: 0.7, wait: 5000, station: 1 },
  nightstormside: { hour: 23, storm: 1, sail: 0.7, wait: 5000, cam: ship([-17, 5, 8], [0, 4, 0]) },
  nightflash: { hour: 23, storm: 1, sail: 0.7, wait: 3000, flash: true, cam: ship([-17, 5, 8], [0, 4, 0]) },
  nighthold: { hour: 23, storm: 0, wait: 1500, test: { breach: 3 }, cam: ship([-0.3, 1.0, 1.2], [0.8, 0.1, -3]) },
  nighthatch: { hour: 23, storm: 0, wait: 1500, cam: ship([-1.2, 3.6, 5.3], [0, 0.6, 1.8]) },
  dawn: { hour: 5.6, storm: 0, wait: 2500, cam: ship([10, 4, -12], [-2, 4, 0]) },
  morning: { hour: 7, at: 'home', storm: 0, wait: 2500 },
  noon: { hour: 12, storm: 0, sail: 1, wait: 5000, cam: ship([-15, 4, 9], [0, 3.4, 0]) },
  dusk: { hour: 20.4, storm: 0, wait: 2500, cam: ship([-10, 4, -12], [2, 4, 0]) },
  // Weapons, in the hand and in a mate's. `click` is how long after the trigger the picture is taken.
  // The spyglass: on its way up, at the eye at each zoom, in a storm, at night, and in a mate's hand. `wheel` is notches of zoom.
  glassup: { storm: 0, wait: 1800, item: 4, raise: 90, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.05 },
  glass: { storm: 0, wait: 1800, item: 4, place: [1.4, 1.5, -0.4], track: true, after: 1500, foe: { far: 120, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  glassfar: { storm: 0, wait: 1800, item: 4, wheel: 2, place: [1.4, 1.5, -0.4], track: true, after: 1500, foe: { far: 200, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  glassstorm: { storm: 1, wait: 1800, item: 4, wheel: 1, place: [1.4, 1.5, -0.4], track: true, after: 1500, foe: { far: 90, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  glassnight: { hour: 23, storm: 0, wait: 1800, item: 4, wheel: 1, place: [1.4, 1.5, -0.4], track: true, after: 1500, foe: { far: 80, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  glassmark: { storm: 0, wait: 1800, item: 4, place: [1.4, 1.5, -0.4], track: true, away: 1700, foe: { far: 120, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  glassthird: { storm: 0, wait: 1800, item: 4, place: [0, 1.5, -1.3], yaw: 0.3, pitch: 0, cam: ship([1.7, 3.3, 1], [0, 2.8, -1.2]) },
  glassside: { storm: 0, wait: 1800, item: 4, place: [0, 1.5, -1.3], yaw: 0.3, pitch: 0.2, cam: ship([1.6, 3.2, -0.9], [0, 2.9, -1.2]) },
  sword: { storm: 0, wait: 1800, item: 1, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.1 },
  swing: { storm: 0, wait: 1800, item: 1, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.1, click: 60 },
  pistol: { storm: 0, wait: 1800, item: 2, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.05 },
  pistolfire: { storm: 0, wait: 1800, item: 2, place: [0, 1.5, -1.3], yaw: 1.2, pitch: -0.05, click: 30 },
  rifle: { storm: 0, wait: 1800, item: 3, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.05 },
  riflefire: { storm: 0, wait: 1800, item: 3, place: [1.4, 1.5, -0.4], yaw: 1.5, pitch: 0, click: 30, foe: { far: 24, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  riflesmoke: { storm: 0, wait: 1800, item: 3, place: [1.4, 1.5, -0.4], yaw: 1.5, pitch: 0, click: 200, foe: { far: 24, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  ram: { storm: 0, wait: 1800, item: 3, place: [0, 1.5, -1.3], yaw: 0.6, pitch: -0.05, click: 60, key: 'KeyR', hold: 1200 },
  tsword: { storm: 0, wait: 1800, item: 1, place: [0, 1.5, 0.95], cam: ship([1.6, 3, 3.4], [0, 2.4, 0.95]), yaw: 0.3, pitch: 0 },
  tswing: { storm: 0, wait: 1800, item: 1, place: [0, 1.5, 0.95], cam: ship([1.6, 3, 3.4], [0, 2.4, 0.95]), yaw: 0.3, pitch: 0, click: 100 },
  tpistol: { storm: 0, wait: 1800, item: 2, place: [0, 1.5, 0.95], cam: ship([2, 3, 2.6], [0, 2.4, 1.2]), yaw: 0, pitch: 0 },
  trifle: { storm: 0, wait: 1800, item: 3, place: [0, 1.5, 0.95], cam: ship([2.2, 3, 2.2], [0, 2.4, 1.3]), yaw: 0, pitch: 0 },
  tram: { storm: 0, wait: 1800, item: 3, place: [0, 1.5, 0.95], cam: ship([1.6, 3, 3.4], [0, 2.4, 0.95]), yaw: 0.3, pitch: 0, click: 60, key: 'KeyR', hold: 1000 },
  behind: { storm: 0, wait: 1800, item: 3, third: true, place: [1.2, 1.5, -0.4], yaw: 1.4, pitch: 0, foe: { far: 24, bearing: 1.5, heading: 0 }, test: { holdFire: true } },
  raiders: { storm: 0, wait: 1000, foe: { far: 20, bearing: 1.5, heading: 0 }, test: { anchor: 1 }, cam: ship([10, 4.6, 5], [20, 2.4, 5]) },
  climbing: { storm: 0, wait: 900, place: [0, 1.5, 0.95], yaw: 0, pitch: 0, cam: ship([7, 3.2, 4], [2.4, 1.2, 0]), climb: 1000 },
  // The flag: from the deck, from the wheel looking up, from 60 metres, and the page it is made on.
  flagdeck: { storm: 0, sail: 1, wait: 2500, place: [1.4, 1.5, 4.4], yaw: 3.5, pitch: 0.95 }, flagstorm: { storm: 1, sail: 0.7, wait: 4000, place: [1.4, 1.5, 4.4], yaw: 3.5, pitch: 0.95 }, flagnight: { hour: 23, storm: 0, sail: 1, wait: 2500, place: [1.4, 1.5, 4.4], yaw: 3.5, pitch: 0.95 },
  flagfar: { storm: 0, sail: 1, wait: 4000, cam: ship([-60, 6, 8], [0, 7, 0]) }, flagfarnight: { hour: 23, storm: 0, sail: 1, wait: 4000, cam: ship([-60, 6, 8], [0, 7, 0]) }, flagfarstorm: { storm: 1, sail: 0.7, wait: 4000, cam: ship([-60, 6, 8], [0, 7, 0]) },
  flagnear: { storm: 0, sail: 1, wait: 2500, cam: ship([-4.5, 14.5, 2.6], [0.3, 14, 1.2]) }, flagback: { storm: 0, sail: 1, wait: 2500, cam: ship([4.8, 14.5, 1.6], [0.3, 14, 1.2]) }, flagbrig: { level: 2, storm: 0, sail: 1, wait: 2500, cam: ship([-24, 9, 14], [0, 13, 0]) },
  flagnest: { storm: 0, sail: 1, wait: 3000, place: [0, 10.5, 0.85], yaw: 0.5, pitch: 0.2 }, flagfoe: { storm: 0, wait: 3000, foe: { far: 34, bearing: 1.5, heading: 0 }, test: { holdFire: true }, cam: ship([10, 6, 8], [33, 8, 2]) },
  flagchoose: { storm: 0, wait: 1500, choose: 'Pirates', flown: true }, flagmaker: { storm: 0, wait: 1500, pause: true, maker: true }, flagmakersmall: { storm: 0, wait: 1500, pause: true, maker: true, size: [960, 540] }, flagmakerbig: { storm: 0, wait: 1500, pause: true, maker: true, size: [2560, 1440] },
  // Night skies: looking up from the wheel, through the masts, and out at sea.
  sky22: { hour: 22, storm: 0, wait: 3500, place: [1.2, 2.2, -4.2], yaw: 0, pitch: 0.62 }, sky02: { hour: 2, storm: 0, wait: 3500, place: [1.2, 2.2, -4.2], yaw: 0, pitch: 0.62 }, skyeast22: { hour: 22, storm: 0, wait: 3500, place: [1.2, 2.2, -4.2], yaw: 1.7, pitch: 0.5 }, skyeast02: { hour: 2, storm: 0, wait: 3500, place: [1.2, 2.2, -4.2], yaw: 1.7, pitch: 0.5 },
  skygaze0: { hour: 0.5, storm: 0, wait: 1500, place: [1.2, 2.2, -4.2], gaze: 0 }, skygaze1: { hour: 0.5, storm: 0, wait: 1500, place: [1.2, 2.2, -4.2], gaze: 1 }, skygaze2: { hour: 0.5, storm: 0, wait: 1500, place: [1.2, 2.2, -4.2], gaze: 2 }, skygaze3: { hour: 0.5, storm: 0, wait: 1500, place: [1.2, 2.2, -4.2], gaze: 3 },
  skysouth22: { hour: 22, storm: 0, wait: 3500, place: [1.2, 2.2, 1.6], yaw: 3.14, pitch: 0.5 }, skywest02: { hour: 2, storm: 0, wait: 3500, place: [-1.2, 2.2, 3], yaw: -1.6, pitch: 0.5 }, skymasts: { hour: 23.5, storm: 0, sail: 1, wait: 3500, place: [0.7, 1.5, 4.5], yaw: 3.5, pitch: 0.8 }, skystorm: { hour: 23, storm: 0.5, wait: 3500, place: [1.2, 2.2, -4.2], yaw: 0, pitch: 0.62 }, skyside: { hour: 1, storm: 0, wait: 3500, cam: ship([-10, 2.5, -13], [2, 14, 12]) },
  choose: { storm: 0, wait: 1800, choose: 'Pirates' },
  chooseships: { storm: 0, wait: 2500, choose: 'Ships' },
  choosesmall: { storm: 0, wait: 1800, choose: 'Pirates', crew: 1, size: [960, 540] },
  names: { storm: 0, wait: 1500, crew: 2, cam: ship([-1.4, 3.6, -4.6], [0.2, 2.6, 0.6]) },
  heroesfar: { at: 'home', storm: 0, wait: 1800, crew: 3, row: [ISLANDS[0].x - 31, ISLANDS[0].z + 9, 2.4], cam: { from: { x: ISLANDS[0].x - 71, y: 3, z: ISLANDS[0].z + 12.6 }, to: { x: ISLANDS[0].x - 31, y: 2, z: ISLANDS[0].z + 12.6 } } },
  namesfar: { storm: 0, wait: 1500, crew: 3, cam: ship([-26, 7, 34], [0, 2.4, 0]) },
  // Names over people who are swimming, climbing and lying down, and one close by.
  namesswim: { storm: 0, wait: 2500, crew: 1, matey: { swim: true }, third: true, place: [2, 1.5, -0.4], yaw: 1.57, pitch: -0.35 },
  namesdown: { storm: 0, wait: 1500, crew: 1, matey: { place: [0.6, 1.5, 0.6], hurt: 100 }, cam: ship([-1.6, 3.4, -2.6], [0.5, 1.8, 0.6]) },
  namesclose: { storm: 0, wait: 1500, crew: 1, matey: { place: [0.4, 1.5, 0.2] }, cam: ship([-0.6, 3.1, -2.4], [0.3, 2.9, 0.2]) },
  // The world under water.
  seareef: sea(off(1, 1.72, 15, 2), off(1, 1.5, 13, 0.4)), seaberth: sea(off(1, 1.57, 25, 5), off(1, 1.6, 9, 0)), seaslope: sea(off(1, 2.2, 12, 2), off(1, 2.0, 40, 3)), seashore: sea(off(0, 1.6, 30, 3), off(0, 1.4, 6, 2)), seakelp: sea(off(2, 0.4, 24, 3), off(2, 0.9, 22, 5)), seablack: sea(off(3, 1.8, 16, 2), off(3, 2.3, 16, 1.5)),
  seahull: { storm: 0, wait: 2500, cam: ship([9, -5.5, -9], [0, -0.6, 0]) }, seakeel: { storm: 0, wait: 2500, sail: 1, cam: ship([2.5, -8, 6], [0, 0, -1]) }, seabrig: { level: 2, storm: 0, wait: 2500, cam: ship([7, -7, 4], [0, 0, -1]) },
  seaopen: sea(v(40, -12, -40), v(80, -10, -90)), seaup: sea(v(40, -7, -40), v(42, 2, -36)), seafloor: sea(v(70, seaBed(70, 60) + 2.5, 60), v(90, seaBed(70, 60) + 0.5, 80)), seadeep: sea(v(40, -36.5, -40), v(70, -38, -70)), seadown: sea(v(40, -3, -40), v(50, -20, -46)),
  seawreck: sea(byWreck(0, 11, 5, -9), byWreck(0, 0, 1.6, -1)), seawreckbow: sea(byWreck(0, -8, 3, 13), byWreck(0, 0, 1.2, 3)), seawreckin: sea(byWreck(0, 0.3, 1.7, -0.6), byWreck(0, 0.2, 0.8, -7)), seawreckover: sea(byWreck(1, 3, 9, 3), byWreck(1, 0, 1, -3)),
  seapier: sea(byPier(9, -1.6, 13), byPier(-3, -1.1, 0)), seaunderpier: sea(byPier(2.4, -1.9, 0.3), byPier(-8, -1.3, 0)),
  searock: sea(v(74, -9, 166), v(92, -7, 184)),
  // A shark held still, to be looked at: `shark` puts one on screen in an act, `age` seconds into it.
  seashark: sea(v(40, -9, -40), v(45, -9.2, -45), { shark: [44.5, -9.6, -43.5, 1.2, 2, 5] }), seasharkturn: sea(v(40, -9, -40), v(45, -9, -45), { shark: [45, -9.1, -45, -0.7, 3, 1.2] }), seasharkfin: sea(v(40, 1.5, -40), v(50, -0.6, -50), { shark: [48, -0.95, -49, 1.2, 2, 5] }),
  seachest: { at: 'treasure', storm: 0, wait: 6500, swim: true, hands: true, key: 'KeyF', hold: 200, after: 5500, yaw: 0.6, pitch: -0.9, third: true },
  seaswim: { at: 'treasure', storm: 0, wait: 1500, dive: off(1, 0.6, 16, 1.5), yaw: 1.2, pitch: -0.1 }, seathird: { at: 'treasure', storm: 0, wait: 1500, dive: off(1, 0.6, 16, 1.8), yaw: 1.2, pitch: -0.15, third: true, key: 'KeyW', hold: 900 },
  // Aboard the raider: the fight, what a mate sees of it, and her colours coming down.
  boardfight: { ...boarded, yaw: 3.1, pitch: -0.08, then: 900 }, boardfight2: { ...boarded, yaw: 3.1, pitch: -0.08, then: 2000 }, boardthird: { ...boarded, third: true, yaw: 0.2, pitch: -0.2, then: 1300 },
  boardseen: { ...boarded, then: 1500, cam: ship([4, 6.5, 2], [26, 2.5, 0]) }, boardtaken: { ...boarded, third: true, yaw: -1.2, pitch: 0.1, after2: { aboard: [0.3, -1.2], fell: true }, then: 1300 },
  swimgun: { storm: 0, wait: 1500, swim: true, yaw: 0.6, pitch: 0.05, item: 2 }, swimrifle: { storm: 0, wait: 1500, swim: true, yaw: 0.6, pitch: 0.05, item: 3 }, tswimgun: { storm: 0, wait: 1500, swim: true, yaw: 0.6, pitch: -0.1, third: true, item: 2 },
  // The cutlass: `swing` stops a stroke so many steps in, `ward` holds the blade up.
  sword: { ...onDeck, item: 1 }, swordfall: { ...onDeck, item: 1, swing: [0, 10] }, swordback: { ...onDeck, item: 1, swing: [1, 10] }, swordcleave: { ...onDeck, item: 1, swing: [2, 18] }, swordlunge: { ...onDeck, item: 1, ward: true, swing: [3, 11] }, swordward: { ...onDeck, item: 1, ward: true },
  tsword: { ...onDeck, third: true, item: 1 }, tswordfall: { ...onDeck, third: true, item: 1, swing: [0, 10] }, tswordcleave: { ...onDeck, third: true, item: 1, swing: [2, 18] }, tswordlunge: { ...onDeck, third: true, item: 1, ward: true, swing: [3, 11] }, tswordward: { ...onDeck, third: true, item: 1, ward: true },
  swordcrab: { ...byCrab, item: 1, swing: [0, 11] }, swordcrabheavy: { ...byCrab, item: 1, swing: [2, 19] }, swordswim: { storm: 0, wait: 1500, swim: true, yaw: 0.6, pitch: -0.1, item: 1, swing: [0, 11] }, tswordswim: { storm: 0, wait: 1500, swim: true, yaw: 0.6, pitch: -0.1, third: true, item: 1, swing: [0, 11] },
  // T on a raider: the mark over her, from a gun, from the wheel, far off, at night and on a small screen.
  foemarktwo: { storm: 0, wait: 2000, place: [1.2, 1.5, 3.2], yaw: 1.2, pitch: 0.06, foe: { far: 60, bearing: 0.9, heading: 0 }, test: { holdFire: true, foe2: { far: 75, bearing: 1.25, heading: 0 } }, key: 'KeyT', hold: 60, after: 700 },
  foemark: { storm: 0, wait: 2000, station: 10, yaw: 1.5, pitch: 0.06, foe: { far: 60, bearing: 1.5, heading: 0 }, test: { holdFire: true }, key: 'KeyT', hold: 60, after: 700 }, foemarkhelm: { storm: 0, sail: 1, wait: 2000, station: 1, third: true, yaw: 0.6, pitch: -0.1, foe: { far: 90, bearing: 0.6, heading: 0 }, test: { holdFire: true }, key: 'KeyT', hold: 60, after: 700 },
  foemarkfar: { storm: 0, wait: 2000, place: [1.2, 1.5, 3.2], yaw: 0.9, pitch: 0.02, size: [960, 540], foe: { far: 200, bearing: 0.9, heading: 0 }, test: { holdFire: true }, key: 'KeyT', hold: 60, after: 700 }, foemarknight: { hour: 23, storm: 0, wait: 2000, station: 10, yaw: 1.5, pitch: 0.05, foe: { far: 60, bearing: 1.5, heading: 0 }, test: { holdFire: true }, key: 'KeyT', hold: 60, after: 700 },
  brigcannon: { level: 2, storm: 0, wait: 1500, cam: ship([0.2, 4.4, -0.6], [2.9, 2.8, 2.6]) },
};
// The great wave: coming up astern, seen from the wheel and from the side; and taking her side-on.
Object.assign(SHOTS, {
  wavehelm: { storm: 0, hour: 15, wait: 4300, station: 1, third: true, yaw: 3.14, pitch: 0.02, test: { swell: 0 } },
  waveride: { storm: 0, hour: 15, wait: 5000, test: { swell: 0 }, cam: ship([34, 7, 16], [0, 4, 0]) },
  wavefar: { storm: 0, hour: 18, wait: 4600, test: { swell: 0 }, cam: { from: { x: 120, y: 26, z: 60 }, to: { x: 0, y: 2, z: -10 } } },
  waveside: { storm: 0, hour: 11, wait: 4600, test: { swell: 1.57 }, cam: ship([3, 7, 38], [0, 4, 0]) },
});
// Every ship as she is judged: at the wheel, in the wide view from it, from the deck looking up, from the masthead, end on, far off, and by every light.
for (const [n, level, k] of [['sloop', 4, 0.8], ['cutter', 1, 1], ['brig', 2, 1.65], ['galleon', 3, 2.2]]) {
  const d = SHIPS.find((q) => q.level === level), side = { level, storm: 0, hour: 11, sail: 1, wait: 4000, cam: ship([-15 * k, 4.5 * k, 9 * k], [0, 5.4 * k, 0]) };
  Object.assign(SHOTS, {
    [`helm_${n}`]: { level, storm: 0, hour: 11, sail: 1, wait: 4000, station: 1, yaw: 0, pitch: 0.05 }, [`chase_${n}`]: { level, storm: 0, hour: 11, sail: 1, wait: 4000, station: 1, third: true, yaw: 0, pitch: -0.1 },
    [`up_${n}`]: { level, storm: 0, hour: 11, sail: 1, wait: 3000, place: [d.beam * 0.42, d.deck, d.mast.z - 2.6 * k], yaw: -0.25, pitch: 0.8 },
    [`nest_${n}`]: { level, storm: 0, hour: 11, sail: 1, wait: 3000, place: [0.2, d.nest.y, d.mast.z - 0.7], yaw: 0, pitch: -0.05 },
    [`full_${n}`]: side, [`dusk_${n}`]: { ...side, hour: 19.6 }, [`night_${n}`]: { ...side, hour: 23 }, [`storm_${n}`]: { ...side, storm: 1, sail: 0.7 }, [`furled_${n}`]: { ...side, sail: 0, test: { anchor: 1, sail: 0, speed: 0 } },
    [`bowon_${n}`]: { ...side, cam: ship([8 * k, 3 * k, 19 * k], [0, 5.2 * k, 0]) }, [`aft_${n}`]: { ...side, cam: ship([8 * k, 3.4 * k, -19 * k], [0, 4.6 * k, 0]) }, [`sun_${n}`]: { ...side, hour: 18.4, cam: ship([13 * k, 3 * k, -13 * k], [0, 6 * k, 2]) },
    [`sternclose_${n}`]: { ...side, cam: ship([3 * k, 2.6 * k, d.stern - 5 * k], [0, d.deck * 0.9, d.stern]) }, [`bowclose_${n}`]: { ...side, cam: ship([4.4 * k, 2.4 * k, d.bow + 3.4 * k], [0, d.deck * 0.9, d.bow - 1]) },
    [`far_${n}`]: { ...side, cam: ship([-195, 6, 44], [0, 8, 0]) },
  });
  // The anchor's lever from the wheel, and the bowsprit: from the bow rail, half way out, at its end looking home, and from beside it.
  const h = d.helmZ - 1.25, lever = anchorLever(d), root = spritRoot(d), tip = spritTip(d), out = (f) => [0, spritTop(d, root.z + (tip.z - root.z) * f) + 0.05, root.z + (tip.z - root.z) * f], calm = { level, storm: 0, hour: Number(process.env.HOUR ?? 11), wait: 2500 };
  Object.assign(SHOTS, {
    [`lever_${n}`]: { ...calm, place: [0, d.quarterdeck, h], yaw: Math.atan2(lever.x, lever.z - h), pitch: -0.45 }, [`leverfrom_${n}`]: { ...calm, station: 1, cam: ship([-1.6, d.quarterdeck + 2.6, h + 2.6], [0.3, d.quarterdeck + 0.7, h - 1]) },
    [`bowrail_${n}`]: { ...calm, place: [0.1, d.deck, d.bow - 1.7], yaw: 0, pitch: 0.1 }, [`spar_${n}`]: { ...calm, place: out(0.45), yaw: 0, pitch: -0.2 }, [`sparend_${n}`]: { ...calm, place: out(0.93), yaw: 3.14, pitch: -0.05 },
    [`sparthird_${n}`]: { ...calm, place: out(0.6), yaw: 0, pitch: -0.15, third: true }, [`sparside_${n}`]: { ...calm, place: out(0.7), yaw: 0.6, pitch: 0, cam: ship([-7 * k, 3.6 * k, d.bow + 5 * k], [0, d.deck + 1.5, d.bow]) },
  });
}
// Down in a raider: from her deck, from ours, at the foot of her stairs, aft from there, and her captain's cabin, by day and by night.
const below = (at, yaw, pitch, more = {}) => ({ ...boarded, yaw, pitch, item: 0, after2: { aboard: at, fell: true }, then: 1800, ...more });
for (const [k, hour] of [['', 11], ['night', 23]]) Object.assign(SHOTS, {
  [`rhatch${k}`]: { ...below([0, 4.6], 3.14, -0.62), hour }, [`rhold${k}`]: { ...below([0, 0.9, 0, -0.45], 3.14, -0.12), hour }, [`rholdfore${k}`]: { ...below([0.2, -1.6, 0, -0.45], 0.05, -0.1), hour },
  [`rholdthird${k}`]: { ...below([0, -1.2, 0, -0.45], 0.5, -0.1, { third: true }), hour }, [`rcabin${k}`]: { ...below([0.1, -2.3, 0, -0.45], 3.2, -0.2), hour },
  [`rholdfrom${k}`]: { ...below([0.3, -1.2], 0, 0), hour, cam: ship([4, 12, 2], [26, 1, 2]) },
});
// Each thing in the arms, from the eyes of whoever carries it and as the others see it. `LOAD` in shared has the numbers.
for (const [k, hands] of [['chest', 1], ['barrel', 4], ['keg', 5], ['coffer', 8], ['hoard', 9], ['planks', 10]]) Object.assign(SHOTS, {
  [`arms_${k}`]: { storm: 0, hour: 11, wait: 2500, place: [0.3, 1.5, 3.4], yaw: 1.2, pitch: 0, test: { hands, holdFire: true, anchor: 1 } }, [`arms_${k}third`]: { storm: 0, hour: 11, wait: 2500, place: [0.3, 1.5, 3.4], yaw: 1.2, pitch: -0.1, test: { hands, holdFire: true, anchor: 1 }, third: true },
});
// Told to go once she fills.
SHOTS.rfilling = below([0, 0.9, 0, -0.45], 3.14, -0.12, { then: 1500, foe: { far: 26, bearing: 1.57, heading: 0, flood: 0.3 }, away: 62000 });
// The dearest thing these cost: a Galleon, two raiders, and one of us at the open hatch with all three in sight.
SHOTS.rbudget = { ...below([0.4, 6.2], 3.0, -0.12), level: 3, foe: { far: 24, bearing: 0.5, heading: 0 }, test: { holdFire: true, anchor: 1, foe2: { far: 40, bearing: -0.4, heading: 0.3 } } };
SHOTS.rbudgetours = { storm: 0, hour: 11, level: 3, wait: 2500, foe: { far: 26, bearing: 0.5, heading: 0 }, test: { holdFire: true, anchor: 1, foe2: { far: 36, bearing: -0.3, heading: 0.3 } }, cam: ship([-3, 13, -16], [4, 2, 14]) };
// Either side of where a raider changes to her plain far shape. See `peek` in shipmesh.ts.
for (const far of [70, 90]) SHOTS[`foeswap${far}`] = { storm: 0, hour: 11, wait: 3000, foe: { far, bearing: 1.5, heading: 0.4 }, test: { holdFire: true }, cam: ship([3, 6, 0], [60, 5, 4]) };
// The raider beside ours, near, and at 200 metres by day, at dusk and at night.
for (const [n, hour, storm] of [['', 11, 0], ['dusk', 19.6, 0], ['night', 23, 0], ['storm', 11, 1]]) Object.assign(SHOTS, {
  [`foenear${n}`]: { storm, hour, sail: 1, wait: 3500, foe: { far: 30, bearing: 1.5, heading: 0 }, test: { holdFire: true }, cam: ship([-14, 5, -12], [16, 6, 2]) },
  [`foe200${n}`]: { storm, hour, wait: 3000, foe: { far: 200, bearing: 1.5, heading: 0.6 }, test: { holdFire: true }, place: [0.8, 1.5, -1], yaw: 1.55, pitch: 0.02 },
});
// What the islands hide: all five side by side on bare sand, each in your own arms and in a friend's, and what the chart says of an island once you have been there.
SHOTS.wares = { at: 'tide', storm: 0, wait: 2500, phase: 205, afloat: [11, 12, 13, 14, 15].map((k, i) => [k, 334.2 + i * 0.75, -472]), cam: { from: { x: 335.7, y: 0.3, z: -468.6 }, to: { x: 335.7, y: -1.7, z: -472 } } };
for (const [k, n] of [['rum', 11], ['spice', 12], ['silver', 13], ['pearls', 14], ['relic', 15]]) {
  SHOTS[`arms_${k}`] = { at: 'home', storm: 0, wait: 1500, test: { hands: n }, land: [-86, -404], yaw: -1.2, pitch: -0.12 };
  SHOTS[`bears_${k}`] = { ...SHOTS[`arms_${k}`], third: true, yaw: 0.6, pitch: -0.1 };
}
SHOTS.chartrich = { at: 'home', storm: 0, wait: 3000, query: '&drawn=1&start=0', land: [-86, -404], yaw: 0, pitch: 0, key: 'KeyM', hold: 900 };
SHOTS.landfall = { at: 'treasure', storm: 0, wait: 3000, query: '&drawn=1&start=0', land: [-470, -160], yaw: 1.57, pitch: 0 };
/** A moment of about this hour at which the tide island's sea stands so many seconds into its round. */
function tideClock(hour, phase) {
  let best = 0, off = Infinity;
  for (let n = 0; n < 10; n++) {
    const t = whenHour(hour, n * DAY + 1), d = ((phase - t) % TIDE_ROUND + TIDE_ROUND * 1.5) % TIDE_ROUND - TIDE_ROUND / 2;
    if (Math.abs(d) < Math.abs(off)) { off = d; best = t + d; }
  }
  return Math.max(0, Math.round(best));
}
// The fire island: from far off, from the sea, its landing, the climb, the brink with the opal, and rocks on their way down.
Object.assign(SHOTS, {
  firefar: { at: 'fire', storm: 0, wait: 2500, cam: { from: { x: 80, y: 6, z: -80 }, to: { x: 430, y: 14, z: -110 } } },
  firesea: { at: 'fire', storm: 0, wait: 2500, cam: { from: { x: 335, y: 9, z: -60 }, to: { x: 432, y: 9, z: -110 } } },
  fireair: { at: 'fire', storm: 0, wait: 2500, cam: { from: { x: 375, y: 48, z: -50 }, to: { x: 432, y: 6, z: -110 } } },
  firefoot: { at: 'fire', storm: 0, wait: 2500, land: [386, -112], yaw: 1.5, pitch: 0.12 },
  firebrink: { at: 'fire', storm: 0, wait: 2500, land: [425, -111], yaw: 1.5, pitch: -0.25 },
  fireopal: { at: 'fire', storm: 0, wait: 2500, land: [438.3, -108.2], yaw: -2.6, pitch: -0.55 },
  firethrow: { at: 'fire', storm: 0, wait: 2000, land: [405, -112], yaw: 1.4, pitch: 0.38, then: { volcano: 1 }, until: '(() => { const d = __dm, t = d.net().timeline.now[0]; return d.volcano.air.filter((r) => t - r.t > 0.9 && t - r.t < 2.7).length > 2; })()' },
  firefall: { at: 'fire', storm: 0, wait: 2000, then: { volcano: 1 }, until: '(() => { const d = __dm, t = d.net().timeline.now[0]; return d.volcano.air.filter((r) => t - r.t > 0.9 && t - r.t < 2.7).length > 2; })()', cam: { from: { x: 396, y: 22, z: -86 }, to: { x: 428, y: 8, z: -112 } } },
  fireseen: { at: 'fire', storm: 0, wait: 2000, then: { volcano: 1 }, until: '(() => { const d = __dm, t = d.net().timeline.now[0]; return d.volcano.air.filter((r) => t - r.t > 0.9 && t - r.t < 2.7).length > 2; })()', cam: { from: { x: 342, y: 10, z: -70 }, to: { x: 432, y: 18, z: -110 } } },
});
// A storm: the bank it is seen by at its first, half way and as it arrives; the rain on deck; lightning, far and down the mast; and its back as it leaves.
Object.assign(SHOTS, {
  bankfirst: { storm: 0, wait: 1500, test: { front: 80 }, bank: true }, bankhalf: { storm: 0, wait: 1500, test: { front: 45 }, bank: true }, bankhere: { storm: 0, wait: 1500, test: { front: 6 }, bank: true },
  stormdeck: { storm: 1, wait: 2500, place: [0.8, 1.5, -1], yaw: 0.2, pitch: -0.35 }, stormhelm: { storm: 1, wait: 2500, station: 1, sail: 1, yaw: 0, pitch: 0.02 },
  stormflash: { storm: 1, wait: 1500, station: 1, sail: 1, yaw: 0, pitch: 0.12, flash: true }, stormside: { storm: 1, wait: 1500, flash: true, cam: ship([-20, 7, -26], [0, 7, 4]) },
  // The tornado: far off, near, from the wheel, with our ship in its hold, and what comes down after.
  tornadofar: { storm: 1, wait: 2500, test: { tornado: 390 }, cam: ship([-12, 6, 14], [0, 13, 70]) }, tornadomid: { storm: 1, wait: 2500, test: { tornado: 190 }, cam: ship([-12, 6, 14], [0, 18, 70]) },
  tornadonear: { storm: 1, wait: 2000, test: { tornado: 95, anchor: 1 }, station: 1, yaw: 0, pitch: 0.2 }, tornadofoot: { storm: 1, wait: 2500, test: { tornado: 78, anchor: 1 }, cam: ship([-14, 5, 12], [0, 9, 70]) },
  tornadoheld: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0 }, until: '__dm.net().voyage.tornado.held === 1', still: 4200, cam: ship([-46, -2, -40], [4, 6, 0]) },
  tornadolift: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0, stow: [1, 3, 3, 3, 4, 1] }, until: '__dm.net().voyage.tornado.held === 1', still: 6200, watch: [52, 9, 18] },
  tornadobreak: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0, stow: [1, 3, 3, 3, 4, 1] }, until: '__dm.net().self.frame === 1000', still: 420, watch: [52, 9, 20] }, tornadofall: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0, stow: [1, 3, 3, 3, 4, 1] }, until: '__dm.net().self.frame === 1000', still: 2700, watch: [74, 4, 14] },
  tornadocargo: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0, stow: [1, 3, 3, 3, 4, 1] }, until: '__dm.net().self.frame === 1000', beneath: true, still: 2000 }, tornadocargo2: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0, stow: [1, 3, 3, 3, 4, 1] }, until: '__dm.net().self.frame === 1000', beneath: true, still: 2600 },
  tornadodeck: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0 }, until: '__dm.net().voyage.tornado.held === 1', still: 5600, place: [1.2, 1.5, -1], eye: true },
  tornadorain: { storm: 1, wait: 500, test: { tornado: 60, anchor: 0, stow: [1, 3, 3, 3, 4, 1] }, until: '__dm.net().self.frame === 1000', still: 1700, place: [1.2, 1.5, -1], yaw: 1.4, pitch: 0.3 },
  boltsea: { storm: 1, wait: 800, bolt: 'sea', station: 1, yaw: 0, pitch: 0.16 }, boltside: { storm: 1, wait: 800, bolt: 'sea', cam: ship([-12, 6, 14], [0, 13, 70]) },
  mastflash: { storm: 1, wait: 1000, test: { bolt: 1 }, bolt: 'mast', cam: ship([-16, 5, -20], [0, 9, 2]) },
});
const want = process.argv.slice(2);
// No defaults: 5173 and 2567 are the game people play on.
const base = process.env.URL, port = process.env.PORT;
if (!base || !port) { console.error('Say which game to picture: URL=http://localhost:<client port> PORT=<server port> node tools/shoot.mjs'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = [];
async function one(name) {
  const s = SHOTS[name];
  const pages = [];
  const open = async (q) => {
    const ctx = await browser.newContext({ viewport: { width: s.size?.[0] ?? 1600, height: s.size?.[1] ?? 900 } });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) bad.push(`${name}: ${m.text().slice(0, 600)}`); });
    p.on('pageerror', (e) => bad.push(`${name}: ${e.message}`));
    p.on('requestfailed', (r) => bad.push(`${name}: ${r.url()}`));
    await p.goto(`${base}/?test=1&dpr=1&port=${port}&${q}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
    pages.push(p);
    return p;
  };
  const isle = ISLANDS[['home', 'treasure', 'trader', 'lair', 'tide', 'fire'].indexOf(s.at)], berth = isle && berthOf(isle, SHIPS[(s.level ?? 1) - 1].beam);
  const hour = Number(s.hour ?? process.env.HOUR ?? 18), p = await open(`seed=7&storm=${process.env.STORM ?? s.storm}&ship=${s.level ?? 1}&${s.phase === undefined ? `hour=${hour}` : `clock=${tideClock(hour, s.phase)}`}${s.query ?? ''}`);
  const room = new URL(p.url()).searchParams.get('room');
  for (let i = 0; i < (s.crew ?? 0); i++) await open(`room=${room}`);
  if (name !== 'menu') await p.evaluate((at) => window.__dm.net().room.send('test', { at }), berth ? [berth.x, berth.z, berth.heading] : [0, 0, 0]);
  if (s.choose) { await p.evaluate(() => window.__dm.choose()); await p.getByRole('button', { name: s.choose, exact: true }).click(); }
  if (name !== 'menu' && !s.menu && !s.choose) await p.evaluate(() => { window.__dm.board(); window.__dm.stats.toggle(); });
  if (s.mortar) await p.evaluate(() => { for (const c of window.__dm.def().cannons) c.kind = 'mortar'; });
  if (s.sail !== undefined || s.station) await p.evaluate(([sail, station]) => window.__dm.net().room.send('test', { sail, anchor: 0, trim: 0.25, speed: sail ? 7 : 0, station, pace: 1 }), [s.sail ?? 0, s.station ?? 0]);
  if (s.place) await p.evaluate(([place, yaw, pitch]) => { const d = window.__dm; d.net().room.send('test', { place }); d.controls.yaw = yaw; d.controls.pitch = pitch; }, [s.place, s.yaw ?? 0, s.pitch ?? 0]);
  if (s.dive) await p.evaluate((q) => window.__dm.net().room.send('test', { water: [q.x, q.y, q.z] }), s.dive);
  if (s.shark) await p.evaluate((h) => { window.__dm.sharks.hold = h; }, s.shark);
  if (s.swim) await p.evaluate(() => window.__dm.net().room.send('test', { swim: true }));
  if (s.matey) await pages[1].evaluate((m) => window.__dm.net().room.send('test', m), s.matey);
  if (s.third) await p.evaluate(() => { window.__dm.thirdPerson(true); });
  if (s.third && s.yaw === undefined) await p.evaluate(() => { window.__dm.controls.yaw = 0.35; window.__dm.controls.pitch = -0.12; });
  else if (s.yaw !== undefined) await p.evaluate(([y, q]) => { window.__dm.controls.yaw = y; window.__dm.controls.pitch = q; }, [s.yaw, s.pitch]);
  if (s.foe || s.test) await p.evaluate((m) => window.__dm.net().room.send('test', m), { ...s.test, ...(s.foe ? { foe: s.foe } : {}) });
  if (s.then) { await p.waitForTimeout(1500); await p.evaluate((m) => window.__dm.net().room.send('test', m), s.then); }
  if (s.hands) { await p.waitForTimeout(400); await p.evaluate(() => window.__dm.net().room.send('test', { hands: 1 })); }
  for (const f of s.afloat ?? []) await p.evaluate((f) => window.__dm.net().room.send('test', { afloat: f }), f);
  if (s.ashore) {
    // Stand a few steps seaward of the place, facing it.
    const to = s.ashore === 'shop' ? COUNTER_AT : digSite(0), a = s.ashore === 'shop' ? TRADER_AT.yaw : Math.atan2(to.x - isle.x, to.z - isle.z);
    await p.evaluate(([land, yaw, pitch, held]) => { const d = window.__dm; d.net().room.send('test', held ? { land } : { land, site: 0 }); setTimeout(() => { d.controls.yaw = yaw; d.controls.pitch = pitch; }, 900); }, [[to.x + Math.sin(a) * s.back, to.z + Math.cos(a) * s.back], a + Math.PI, s.pitch ?? 0, !!s.test?.hands]);
  }
  // The whole crew ashore, side by side.
  if (s.row) for (const [i, q] of pages.entries()) await q.evaluate(([land, yaw]) => { window.__dm.net().room.send('test', { land }); window.__dm.controls.yaw = yaw; }, [[s.row[0], s.row[1] + i * s.row[2]], -Math.PI / 2 + i * 0.5 - 0.7]);
  if (s.pose) await p.evaluate((h) => { window.__dm.guards.hold = h; }, s.pose);
  if (s.land) await p.evaluate(([land, yaw, pitch]) => { const d = window.__dm; d.net().room.send('test', { land }); setTimeout(() => { d.controls.yaw = yaw; d.controls.pitch = pitch; }, 700); }, [s.land, s.yaw, s.pitch]);
  if (s.hud) await p.evaluate((h) => { const d = window.__dm; d.controls.item = h[0]; d.hud.monster('Something stirs, 60 m', 60, 20); }, s.hud);
  if (s.cam) await p.evaluate((c) => window.__dm.cam(c), { ship: false, ...s.cam });
  await p.waitForTimeout(s.wait ?? 1000);
  // Look the way the bank lies.
  if (s.bank) { await p.evaluate(() => { const d = window.__dm, f = d.net().voyage.front, a = f.dir, e = d.pose, x = e.x + Math.sin(a) * 26, z = e.z + Math.cos(a) * 26; d.cam({ ship: false, from: { x, y: 9, z }, to: { x: x + Math.sin(a) * 60, y: 17, z: z + Math.cos(a) * 60 } }); }); await p.waitForTimeout(500); }
  // Wait for lightning. In a storm there is some every five to thirteen seconds, near or far.
  if (s.chase) { await p.evaluate(() => {
    const d = window.__dm, f = d.fight(), w = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const lead = () => {
      // Where she will be when a ball gets there, as seen from our own deck. The page knows nothing of this: it is the gunner's own judgement.
      const T = d.net().timeline.now, a = f.sight.aim, vx = Math.sin(T[15]) * T[16] - Math.sin(T[4]) * T[5], vz = Math.cos(T[15]) * T[16] - Math.cos(T[4]) * T[5];
      let x = f.foes[0].pose.x - a.x, z = f.foes[0].pose.z - a.z;
      for (let i = 0; i < 3; i++) { const t = f.sight.lag + Math.hypot(x, z) / 75; x = f.foes[0].pose.x + vx * t - a.x; z = f.foes[0].pose.z + vz * t - a.z; }
      const far = Math.hypot(x, z), g = 20, v2 = 75 * 75, rise = f.foes[0].pose.y + 1.1 - a.y;
      return { yaw: Math.atan2(x, z), far, pitch: Math.atan((v2 - Math.sqrt(v2 * v2 - g * (g * far * far + 2 * rise * v2))) / (g * far)) };
    };
    setInterval(() => { if (d.net().timeline.now[12] !== 1) return; const to = lead(); d.controls.yaw += w(to.yaw - d.pose.heading - d.controls.yaw) * 0.5; d.controls.pitch += (to.pitch - d.controls.pitch) * 0.3; }, 16);
  }); await p.waitForTimeout(1500); }
  if (s.struck) { await p.evaluate(() => { const d = window.__dm; dispatchEvent(new MouseEvent('mousedown', { button: 0 })); }); await p.waitForFunction(() => window.__dm.fight().sight.home, null, { polling: 'raf', timeout: 9000 }); }
  // Watch the tornado from a fixed distance: metres off, height of the eye, height looked at. It stays where it was once she has come apart.
  if (s.watch) await p.evaluate(([far, up, at]) => { let last; setInterval(() => { const d = window.__dm, w = d.net().voyage.tornado, t = d.net().timeline.now[0]; if (w.held || !last) last = { x: w.x + w.vx * (t - w.at), z: w.z + w.vz * (t - w.at) }; d.cam({ ship: false, from: { x: last.x + far * 0.8, y: up, z: last.z + far * 0.6 }, to: { x: last.x, y: at, z: last.z } }); }, 8); }, s.watch);
  // Stand by where some of the cargo is about to come down, and look up at it.
  if (s.beneath) await p.evaluate(() => { let at; setInterval(() => { const d = window.__dm; if (!at) { if (d.net().self.frame !== 1000) return; const l = [...d.net().voyage.loot].filter((o) => o.frame === 1000 && o.kind > 0), near = (o) => l.filter((q) => Math.hypot(q.x - o.x, q.z - o.z) < 30).length; at = l.sort((a, b) => near(b) - near(a))[0]; if (!at) return; at = { x: at.x, z: at.z }; } const w = d.net().voyage.tornado, g = Math.atan2(at.x - w.x, at.z - w.z); d.cam({ ship: false, from: { x: at.x + Math.sin(g) * 13, y: 3, z: at.z + Math.cos(g) * 13 }, to: { x: at.x, y: 6, z: at.z } }); }, 8); });
  // Look at the tornado from the deck, whichever way she is turned.
  if (s.eye) await p.evaluate(() => { setInterval(() => { const d = window.__dm, w = d.net().voyage.tornado, m = d.memory[d.net().slot].feet; d.controls.yaw = Math.atan2(w.x - m.x, w.z - m.z) - d.pose.heading; d.controls.pitch = 0.25; }, 8); });
  // Hold a bolt at its brightest, one down the mast or one out at sea: it is gone in a twentieth of a second.
  if (s.bolt) { await p.evaluate((mast) => { const d = window.__dm, w = d.weather, was = w.update.bind(w); w.update = (t, ...a) => { const b = w.bolts.find((b) => t >= b.t && (mast ? b.mast : !b.mast)); if (b) { if (!mast && !window.__held) { const e = d.pose, g = e.heading + 0.15; b.x = e.x + Math.sin(g) * 420; b.z = e.z + Math.cos(g) * 420; } window.__held = true; b.t = Math.min(b.t, t); } return was(b ? b.t + 0.03 : t, ...a); }; }, s.bolt === 'mast'); await p.waitForFunction(() => window.__held, null, { timeout: 40000 }); await p.waitForTimeout(150); }
  // Wait for something to happen, and then a moment more.
  if (s.until) { await p.waitForFunction(s.until, null, { polling: 'raf', timeout: 15000 }); await p.waitForTimeout(s.still ?? 0); }
  if (s.flash) await p.waitForFunction(() => window.__dm.env.u.uFlash.value > 0.45, null, { polling: 'raf', timeout: 60000 });
  if (s.after2) { await p.evaluate((m) => window.__dm.net().room.send('test', m), s.after2); await p.waitForTimeout(s.then); }
  if (s.track) await p.evaluate(() => { setInterval(() => { const d = window.__dm, f = d.fight().foes[0].pose, m = d.memory[d.net().slot].feet; d.controls.yaw = Math.atan2(f.x - m.x, f.z - m.z) - d.pose.heading; d.controls.pitch = 0.01; }, 8); });
  if (s.item) { await p.evaluate((n) => { window.__dm.controls.item = n; }, s.item); await p.waitForTimeout(s.raise ?? 600); }
  for (let i = 0; i < (s.wheel ?? 0); i++) { await p.mouse.move(800, 450); await p.mouse.wheel(0, -100); await p.waitForTimeout(200); }
  if (s.away) { await p.waitForTimeout(s.away); await p.evaluate(() => { window.__dm.controls.item = 0; }); await p.waitForTimeout(500); }
  if (s.climb) { await p.evaluate(() => { const d = window.__dm; d.net().room.send('test', { swim: true, over: 1 }); d.controls.yaw = d.pose.heading - Math.PI / 2; }); await p.keyboard.down('w'); await p.waitForTimeout(s.climb); }
  if (s.click) { await p.mouse.move(800, 450); await p.mouse.down(); await p.waitForTimeout(s.click); await p.mouse.up(); }
  if (s.ward) { await p.evaluate(() => { window.__dm.controls.warding = true; }); await p.waitForTimeout(500); }
  if (s.swing) await p.evaluate(([cut, step]) => new Promise((done) => {
    const d = window.__dm, w = d.weapons(), f = d.net().self.item === 1 && document.getElementById('hud') && !w.firstPerson ? d.crew[d.net().slot].fencer : w.view.fencer, was = f.update.bind(f);
    d.controls.firing = true;
    f.update = (...a) => { if (f.cut === cut && f.step >= step) { d.controls.firing = false; a[a.length - 1] = 0; f.update = () => {}; return done(); } was(...a); };
  }), s.swing);
  if (s.key) { await p.keyboard.down(s.key); await p.waitForTimeout(s.hold); }
  if (s.after) { if (s.key) await p.keyboard.up(s.key); await p.waitForTimeout(s.after); }
  if (s.fall) { await p.waitForFunction(() => window.__dm.net().hp <= 0, null, { timeout: 30000 }); await p.waitForTimeout(500); }
  if (s.pause) await p.evaluate(() => window.__dm.pause());
  if (s.page) await p.click(`#pause [data-go="${s.page}"]`);
  if (s.to) await p.locator(s.to).evaluate((e) => e.scrollIntoView());
  // Turn to a constellation and look at it long enough for it to answer.
  if (s.gaze !== undefined) { await p.evaluate((i) => { const d = window.__dm, c = d.constellations, v = c.middles[i].clone().applyMatrix3(d.env.u.uTurn.value); d.controls.yaw = Math.atan2(v.x, v.z) - d.pose.heading; d.controls.pitch = Math.asin(v.y) - 0.05; }, s.gaze); await p.waitForTimeout(3500); }
  if (s.flown) { await p.getByRole('button', { name: 'Flag', exact: true }).click(); await p.getByRole('button', { name: 'Surprise me' }).click(); await p.getByRole('button', { name: 'Fly it' }).click(); await p.waitForTimeout(2500); }
  if (s.maker) { await p.evaluate(() => window.__dm.flagMaker.show()); await p.waitForTimeout(700); }
  if (process.env.BARE) await p.evaluate(() => { document.querySelectorAll('body > *:not(canvas)').forEach((e) => { e.style.visibility = 'hidden'; }); });
  if (s.cam && name.startsWith('sea')) await p.evaluate(() => { document.getElementById('hud').hidden = true; });
  await p.screenshot({ path: `${OUT}${process.env.TAG ?? ''}${name}.png` });
  const info = await p.evaluate(() => { const d = window.__dm; return `calls ${d.stats.calls} tris ${d.stats.triangles} load ${Math.round(d.loadMs())} ms ebb ${d.env.u.uTide?.value?.toFixed(2) ?? '-'} t ${Math.round(d.net().timeline.now[0])} speed ${d.net().timeline.now[5].toFixed(1)} err ${d.renderer.getContext().getError()}`; });
  console.log(name, info);
  for (const q of pages) await q.context().close();
}
const list = want.length ? want : Object.keys(SHOTS);
const AT_ONCE = Number(process.env.AT_ONCE ?? 3);
for (let i = 0; i < list.length; i += AT_ONCE) await Promise.all(list.slice(i, i + AT_ONCE).map((n) => one(n).catch((e) => console.log(n, 'FAILED', e.message.slice(0, 300)))));
await browser.close();
if (bad.length) console.log([...new Set(bad)].slice(0, 12).join('\n'));

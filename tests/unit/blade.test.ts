import { describe, expect, it } from 'vitest';
import {
  BTN, CHAIN, CUT, CUTTER, DT, FRAME, HANDS, ITEM, LAIR, MET, RAIDER, REACH, STROKES, Sea, WARD, freshArms, landFloor, meets, passes, rng, stepPlayer, strokeOf, worldY,
  type PlayerInput, type PlayerState,
} from '@dreadmates/shared';
import { Arsenal, type CutNews } from '../../server/src/arsenal.ts';
import { Blows, land, type Blow } from '../../server/src/blows.ts';
import { PlayerSchema } from '../../server/src/schema.ts';
import type { Targets } from '../../server/src/targets.ts';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: ITEM.SWORD, hands: 0, ...o });
const player = (o: Partial<PlayerState> = {}) => {
  const p = new PlayerSchema();
  return Object.assign(p, { slot: 0, frame: FRAME.SHIP as number, x: 0, y: CUTTER.deck, z: -2.2, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...freshArms(), item: ITEM.SWORD, ...o });
};
type P = ReturnType<typeof player>;
const run = (p: P, i: Partial<PlayerInput>, steps: number): void => { for (let n = 0; n < steps; n++) stepPlayer(CUTTER, p, input(i), DT); };
const tap = (p: P, o: Partial<PlayerInput> = {}): void => run(p, { buttons: BTN.FIRE, ...o }, 1);
const FIRE = { buttons: BTN.FIRE }, UP = { hands: HANDS.GUARD };

describe('the three cuts', () => {
  it('follow one another while the button is held, the third slower and heavier, and then begin again', () => {
    const p = player(), cuts: number[] = [], at: number[] = [];
    for (let n = 0, was = 0; n < 200; n++) { run(p, FIRE, 1); if (p.blows !== was) { was = p.blows; cuts.push(p.cut); at.push(n); } }
    expect(cuts.slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2]);
    expect(at[3] - at[2]).toBeGreaterThan((at[1] - at[0]) * 1.5);
    expect(STROKES[CUT.CLEAVE].damage).toBeGreaterThan(STROKES[CUT.FALL].damage * 1.5);
  });
  it('follow on a press soon after the last, and start over when you wait', () => {
    const p = player(), next = STROKES[0].next;
    tap(p); run(p, {}, next + CHAIN - 4); tap(p); expect(p.cut).toBe(CUT.BACK);
    run(p, {}, next + CHAIN + 4); tap(p); expect(p.cut).toBe(CUT.FALL);
  });
  it('cannot be hurried by putting the blade away and drawing it again', () => {
    const p = player();
    tap(p); run(p, { item: ITEM.PISTOL }, 1); run(p, FIRE, STROKES[0].next - 4);
    expect(p.blows).toBe(1);
  });
  it('are slower in the water, and there is no lunge or guard there', () => {
    const p = player({ frame: FRAME.WATER, x: 600, y: -1.22, z: 0 });
    run(p, { ...FIRE, ...UP }, 1); expect(p.cut).toBe(CUT.FALL); expect(p.guard).toBe(0);
    let n = 1; while (p.blows < 2) { run(p, { ...FIRE, ...UP }, 1); n++; }
    expect(n).toBeGreaterThan(STROKES[0].next * 1.4);
  });
});

describe('the guard', () => {
  it('goes up at once, slows your feet, and stays down a moment once lowered', () => {
    const p = player(), q = player();
    run(p, UP, 1); expect(p.guard).toBe(1);
    run(p, { ...UP, mx: 1 }, 20); run(q, { mx: 1 }, 20);
    expect(Math.hypot(p.vx, p.vz)).toBeLessThan(Math.hypot(q.vx, q.vz) * 0.7);
    run(p, {}, 1); expect(p.guard).toBe(0);
    run(p, UP, WARD.again - 1); expect(p.guard).toBe(0);
    run(p, UP, 2); expect(p.guard).toBeGreaterThan(0);
  });
  it('is no use while a cut is under way, with a gun, or with full arms', () => {
    const p = player(); tap(p); run(p, UP, 5); expect(p.guard).toBe(0);
    for (const o of [{ item: ITEM.PISTOL }, { load: 1 }]) { const q = player(o); run(q, { ...UP, item: q.item }, 5); expect(q.guard).toBe(0); }
  });
  it('turns blows from the front only, and the whole of one if raised just in time', () => {
    expect(meets({ guard: 3, yaw: 0 }, 0, 1)).toBe(MET.CLEAN);
    expect(meets({ guard: WARD.snap + 1, yaw: 0 }, 0.5, 1)).toBe(MET.TURNED);
    expect(meets({ guard: 3, yaw: 0 }, 0, -1)).toBe(MET.NOT);
    expect(meets({ guard: 0, yaw: 0 }, 0, 1)).toBe(MET.NOT);
    const blow = (o: Partial<Blow> = {}): Blow => ({ by: 40, dx: 0, dz: 1, out: 5, up: 3, ...o }), took: number[] = [], hurt = (_p: PlayerSchema, by: number) => { took.push(by); };
    const p = player(); land(p, blow(), 0, hurt); expect(p.vz).toBeLessThan(-4); expect(p.grounded).toBe(false);
    for (const [guard, heavy] of [[20, false], [20, true], [4, true]] as const) { const q = player({ guard }); land(q, blow({ heavy }), 0, hurt); expect(q.grounded).toBe(true); }
    expect(took).toEqual([40, 10, 24]);
    // On a deck that has turned, it is still the way they face in the world that counts.
    const r = player({ guard: 20 }); expect(land(r, blow({ dx: 1, dz: 0 }), Math.PI / 2, hurt)).toBe(MET.TURNED);
  });
  it('is judged by what they had seen when they raised it, however slow the line', () => {
    const took: number[] = [], b = new Blows((_p, by) => { took.push(by); }, () => 0, () => {}), p = player({ guard: 0 }), t = 1000 / 60;
    b.saw(p, 980); b.add(p, { by: 40, dx: 0, dz: 1, out: 0, up: 0 }, t);
    b.step(t, () => true); expect(took).toEqual([]);
    // Twelve steps later their word for that moment comes in, and the blade was up.
    p.guard = 3; b.saw(p, 1000); b.step(t + 0.2, () => true); expect(took).toEqual([]);
    p.guard = 0; b.step(t + 1, () => true); expect(took).toEqual([]);
    // Someone whose clock stands still is not spared for ever.
    b.add(p, { by: 40, dx: 0, dz: 1, out: 0, up: 0 }, t + 1); b.step(t + 1, () => true); expect(took).toEqual([]);
    b.step(t + 1.6, () => true); expect(took).toEqual([40]);
  });
});

describe('the lunge', () => {
  it('comes from behind the guard and carries you a pace forward, never more than ten centimetres a step beyond a walk', () => {
    const p = player({ frame: FRAME.LAND, x: LAIR.x - 30, z: LAIR.z }); p.y = landFloor(p.x, p.z, 9, 9); const z = p.z; let most = 0;
    run(p, UP, 5);
    for (let n = 0; n < 40; n++) { const was = p.z; run(p, { ...UP, buttons: n ? 0 : BTN.FIRE }, 1); most = Math.max(most, p.z - was); }
    expect(p.cut).toBe(CUT.LUNGE); expect(p.blows).toBe(1);
    expect(p.z - z).toBeGreaterThan(0.8); expect(p.z - z).toBeLessThan(1.5); expect(most).toBeLessThan(0.177);
  });
});

it('all of it replays to the identical result', () => {
  const r = rng(11); let hands = 0, fire = 0;
  const inputs = Array.from({ length: 5000 }, () => {
    if (r() < 0.04) hands ^= HANDS.GUARD; if (r() < 0.1) fire ^= BTN.FIRE;
    return input({ mx: Math.round(r() * 2 - 1), mz: Math.round(r() * 2 - 1), yaw: r() * 6.28, item: r() < 0.03 ? ITEM.PISTOL : ITEM.SWORD, hands, buttons: fire | (r() < 0.02 ? BTN.JUMP : 0) });
  });
  const whole = player(); for (const i of inputs) stepPlayer(CUTTER, whole, i, DT);
  // Thrown back to an earlier state now and then, as the server's word does to a client, and stepped again.
  let p = player();
  const pick = (q: P) => ({ frame: q.frame, x: q.x, y: q.y, z: q.z, vx: q.vx, vy: q.vy, vz: q.vz, grounded: q.grounded, station: q.station, ctl: q.ctl, ctl2: q.ctl2, held: q.held, load: q.load, yaw: q.yaw, pitch: q.pitch, item: q.item, pistol: q.pistol, rifle: q.rifle, wait: q.wait, charge: q.charge, blows: q.blows, guard: q.guard, cut: q.cut });
  for (let n = 0; n < inputs.length; n += 25) {
    const old = pick(p);
    for (const i of inputs.slice(n, n + 25)) stepPlayer(CUTTER, p, i, DT);
    p = player(old); for (const i of inputs.slice(n, n + 25)) stepPlayer(CUTTER, p, i, DT);
  }
  expect(pick(p)).toEqual(pick(whole));
  for (const k of ['wait', 'charge', 'blows', 'guard', 'cut'] as const) { expect(Number.isInteger(p[k])).toBe(true); expect(p[k]).toBeLessThan(256); }
});

/** One player on level ground and posts to cut at. */
function yard(posts: [string, number, number][], p = player({ frame: FRAME.LAND, x: LAIR.x - 30, z: LAIR.z }), things = false) {
  if (p.frame === FRAME.LAND) p.y = landFloor(p.x, p.z, 9, 9);
  const struck: { name: string; by: number; step: number; px: number; pz: number }[] = [], log: CutNews[] = [], sea = new Sea().set(0, 0); let n = 0;
  const foot = p.frame === FRAME.WATER ? worldY(p.y, sea.height(p.x, p.z)) : p.y;
  const list: Targets[] = posts.map(([name, x, z]) => ({
    things,
    sweep: (a, b, r) => { const s = passes(a, b, p0.x + x, p0.z + z, foot, foot + 1.7, 0.35 + r); return s < 0 ? undefined : { id: 1, along: s }; },
    strike: (_id, by, px, pz) => { struck.push({ name, by, step: n, px, pz }); },
  }));
  const p0 = { x: p.x, z: p.z }, arsenal = new Arsenal(CUTTER, RAIDER, list, (_t, m) => log.push(m as CutNews));
  const go = (i: Partial<PlayerInput>, steps: number) => { for (let k = 0; k < steps; k++, n++) { const it = input({ aimYaw: i.yaw ?? 0, aimPitch: 0, ...i }); stepPlayer(CUTTER, p, it, DT); arsenal.swing(p, it, n * DT, sea); } };
  return { p, struck, log, go };
}
describe('what the steel goes through', () => {
  it('is cut once a stroke, when the blade gets there, and only in front and within reach', () => {
    const w = yard([['ahead', 0, 1.6], ['right', -1.2, 1], ['left', 1.2, 1], ['behind', 0, -1.2], ['far', 0, 3.4]]);
    w.go(FIRE, 1); w.go({}, STROKES[0].next - 1);
    // From over the right shoulder to the left hip: it begins too high to catch somebody at your right hand.
    expect(w.struck.map((s) => s.name)).toEqual(['ahead', 'left']);
    expect(w.struck.every((s, i, a) => s.step > STROKES[0].wind - 1 && (!i || s.step >= a[i - 1].step))).toBe(true);
    expect(w.struck.every((s) => s.by === STROKES[0].damage && s.pz > 0)).toBe(true);
    expect(w.log.flatMap((l) => l.at)).toHaveLength(2);
    // The one back again is level, and takes all three.
    w.struck.length = 0; w.go(FIRE, 1); w.go({}, STROKES[1].next - 1);
    expect(w.struck.map((s) => s.name)).toEqual(['left', 'ahead', 'right']);
  });
  it('every stroke finds whoever is straight ahead within its reach, and the lunge finds one further off', () => {
    for (const cut of [0, 1, 2]) for (const [z, hit] of [[0.7, 1], [REACH + 0.3, 1], [REACH + 1.2, 0]]) {
      const w = yard([['x', 0, z]]); w.p.cut = cut - 1 & 255; w.p.charge = cut ? STROKES[cut - 1].next : 0;
      w.go(FIRE, 1); expect(w.p.cut).toBe(cut); w.go({}, strokeOf(cut, false).next - 1);
      expect([cut, z, w.struck.length]).toEqual([cut, z, hit]);
    }
    const w = yard([['x', 0, REACH + 1.2]]); w.go(UP, 3); w.go({ ...UP, ...FIRE }, 1); w.go(UP, 30);
    expect(w.struck).toHaveLength(1); expect(w.struck[0].by).toBe(STROKES[CUT.LUNGE].damage);
  });
  it('cuts nothing if the blade is dropped before it gets there', () => {
    const w = yard([['ahead', 0, 1.4]]); w.go(FIRE, 1); w.go({ item: ITEM.PISTOL }, 30); expect(w.struck).toHaveLength(0);
  });
  it('goes by things: a keg stops no blade, is not cut, and is no hit to tell of', () => {
    const w = yard([['keg', 0, 1.4]], undefined, true); w.go(FIRE, 1); w.go({}, 40); expect(w.struck).toHaveLength(0); expect(w.log).toHaveLength(0);
  });
  it('works for a swimmer too, against somebody else in the water', () => {
    const w = yard([['x', 0, 1.6]], player({ frame: FRAME.WATER, x: 600, y: -1.22, z: 0, grounded: false }));
    w.go(FIRE, 1); w.go({}, 40); expect(w.struck).toHaveLength(1);
  });
});

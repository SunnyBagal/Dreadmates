import { describe, expect, it } from 'vitest';
import {
  HEADSHOT, MAN_HEAD, hitsHead,
  BTN, COUNTER_AT, CUTTER, DRAW, DT, EYE, FRAME, HP, ITEM, KEG, LOAD, MEN, PLAYER, SHOP, TRADER, groundHeight, PISTOL, RAIDER, RAIDERS, RAIDER_POSTS, RIFLE, ballHarm, STATION, STROKES, Sea, flyBall, freshArms, passes, rng, shipToWorld, stepPlayer, wields,
  type PlayerInput, type PlayerState, type Pose, type Vec3,
} from '@dreadmates/shared';
import { Arsenal, type ShotNews } from '../../server/src/arsenal.ts';
import { Battle, freshShip } from '../../server/src/battle.ts';
import { FOE, Foe, berthFoes } from '../../server/src/foe.ts';
import { Raiders } from '../../server/src/raiders.ts';
import { PlayerSchema, VoyageState } from '../../server/src/schema.ts';
import type { Targets } from '../../server/src/targets.ts';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: 0, ...o });
const player = (o: Partial<PlayerState> = {}) => ({
  slot: 0, frame: FRAME.SHIP as number, x: 0, y: CUTTER.deck, z: -2.2, vx: 0, vy: 0, vz: 0, grounded: true, station: 0, ctl: 0, ctl2: 0, held: 0, load: 0, yaw: 0, pitch: 0, ...freshArms(), ...o,
});
const pose = (o: Partial<Pose> = {}): Pose => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, ...o });
const run = (p: ReturnType<typeof player>, i: Partial<PlayerInput>, steps: number): void => { for (let n = 0; n < steps; n++) stepPlayer(CUTTER, p, input(i), DT); };
const click = (p: ReturnType<typeof player>, item: number): void => { run(p, { item, buttons: BTN.FIRE }, 1); run(p, { item }, 1); };

describe('weapons in hand', () => {
  it('fires a pistol twice and a rifle once, then only clicks until reloaded', () => {
    for (const [item, gun] of [[ITEM.PISTOL, PISTOL], [ITEM.RIFLE, RIFLE]] as const) {
      const p = player();
      run(p, { item }, DRAW + 1);
      for (let n = 0; n < gun.holds; n++) { click(p, item); run(p, { item }, gun.again); expect(p.blows).toBe(n + 1); }
      click(p, item); // Empty: this starts the loading instead.
      expect(p.blows).toBe(gun.holds); expect(p.charge).toBeGreaterThan(0);
      run(p, { item }, gun.load * gun.holds + 5);
      expect(item === ITEM.PISTOL ? p.pistol : p.rifle).toBe(gun.holds); expect(p.charge).toBe(0);
    }
  });
  it('reloads with R, one ball at a time, and a pistol with one ball in still fires', () => {
    const p = player({ item: ITEM.PISTOL, pistol: 0 });
    run(p, { item: ITEM.PISTOL, buttons: BTN.LOAD }, 1);
    run(p, { item: ITEM.PISTOL }, PISTOL.load + 5);
    expect(p.pistol).toBe(1); expect(p.charge).toBeGreaterThan(0);
    click(p, ITEM.PISTOL);
    expect(p.blows).toBe(1); expect(p.pistol).toBe(0); expect(p.charge).toBe(0);
  });
  it('throws the water with a click, and neither swings nor shoots, while the bucket is in hand', () => {
    for (const load of [LOAD.BUCKET, LOAD.BUCKET_FULL]) for (const item of [ITEM.SWORD, ITEM.PISTOL, ITEM.RIFLE]) {
      const p = player({ item, load });
      run(p, { item, buttons: BTN.FIRE }, 40); run(p, { item, buttons: BTN.LOAD }, 5);
      expect(p).toMatchObject({ blows: 0, charge: 0, pistol: PISTOL.holds, rifle: RIFLE.holds });
    }
  });
  it('remembers R pressed while the gun still kicks', () => {
    const p = player({ item: ITEM.RIFLE });
    click(p, ITEM.RIFLE);
    run(p, { item: ITEM.RIFLE, buttons: BTN.LOAD }, 1);
    run(p, { item: ITEM.RIFLE }, RIFLE.again + RIFLE.load + 2);
    expect(p.rifle).toBe(1);
  });
  it('holding the button swings the sword again and again, but fires a gun only once', () => {
    const p = player({ item: ITEM.SWORD });
    run(p, { item: ITEM.SWORD, buttons: BTN.FIRE }, STROKES[0].next + STROKES[1].next + 1);
    expect(p.blows).toBe(3);
    const q = player({ item: ITEM.PISTOL });
    run(q, { item: ITEM.PISTOL, buttons: BTN.FIRE }, 120);
    expect(q.blows).toBe(1);
  });
  it('needs a free hand: not with a chest, at a station or climbing, and powder needs your head out of the water', () => {
    for (const o of [{ load: LOAD.CHEST }, { station: STATION.HELM }, { station: STATION.CLIMB_HULL }, { frame: FRAME.WATER, y: -4 }]) {
      const p = player({ item: ITEM.RIFLE, ...o });
      expect(wields(p)).toBe(ITEM.HANDS);
      run(p, { item: ITEM.RIFLE, buttons: BTN.FIRE }, 1);
      expect(p.blows).toBe(0); expect(p.rifle).toBe(1);
    }
    // Afloat, both kinds work. Under water, only the blade.
    for (const [item, y, blows] of [[ITEM.RIFLE, PLAYER.float, 1], [ITEM.PISTOL, PLAYER.float, 1], [ITEM.SWORD, PLAYER.float, 1], [ITEM.SWORD, -4, 1], [ITEM.PISTOL, -4, 0]] as const) {
      const p = player({ item, frame: FRAME.WATER, y, x: 300, z: 300 });
      run(p, { item, buttons: BTN.FIRE }, 1);
      expect(p.blows).toBe(blows);
    }
  });
  it('replays to the identical result, and without a guard or a lunge never slows you or moves you', () => {
    const r = rng(5), inputs = Array.from({ length: 4000 }, () => input({ mx: Math.round(r() * 2 - 1), mz: Math.round(r() * 2 - 1), yaw: r() * 6.28, item: Math.floor(r() * 1.03 * 3.9), buttons: (r() < 0.2 ? BTN.FIRE : 0) | (r() < 0.05 ? BTN.LOAD : 0) }));
    const go = (item?: number) => { const p = player(); for (const i of inputs) stepPlayer(CUTTER, p, item === undefined ? i : { ...i, item, buttons: 0 }, DT); return p; };
    expect(go()).toEqual(go());
    const a = go(), b = go(0);
    expect([a.x, a.y, a.z, a.vx, a.vz]).toEqual([b.x, b.y, b.z, b.vx, b.vz]);
    for (const k of ['wait', 'charge', 'blows'] as const) { expect(Number.isInteger(a[k])).toBe(true); expect(a[k]).toBeLessThan(256); }
  });
});

describe('a ball in flight', () => {
  const flat = () => 0;
  it('stops at the sea, at a hull, and at the end of its range', () => {
    const end = { x: 0, y: 0, z: 0 };
    expect(flyBall({ x: 0, y: 3, z: 0 }, { x: 0, y: -0.6, z: 0.8 }, 50, flat, [], end)).toBe('sea');
    expect(end.y).toBeCloseTo(0, 1); expect(end.z).toBeCloseTo(4, 1);
    expect(flyBall({ x: 0, y: 1.8, z: 0 }, { x: 1, y: 0, z: 0 }, 50, flat, [{ def: RAIDER, pose: pose({ x: 20 }) }], end)).toBe('wood');
    expect(Math.abs(end.x - (20 - RAIDER.beam))).toBeLessThan(0.3);
    expect(flyBall({ x: 0, y: 9, z: 0 }, { x: 1, y: 0, z: 0 }, 50, flat, [], end)).toBe('none');
    expect(end.x).toBeCloseTo(50, 6);
  });
  it('passes finds a post from any side, at the right place, and never one it goes over', () => {
    const at = (a: Vec3, b: Vec3) => passes(a, b, 10, 0, 1, 3, 0.5);
    expect(at({ x: 0, y: 2, z: 0 }, { x: 20, y: 2, z: 0 })).toBeCloseTo(9.5 / 20, 6);
    expect(at({ x: 0, y: 2, z: 0.4 }, { x: 20, y: 2, z: 0.4 })).toBeGreaterThan(0);
    expect(at({ x: 0, y: 2, z: 0.6 }, { x: 20, y: 2, z: 0.6 })).toBe(-1);
    expect(at({ x: 0, y: 4, z: 0 }, { x: 20, y: 4, z: 0 })).toBe(-1);
    expect(at({ x: 0, y: 2, z: 0 }, { x: 5, y: 2, z: 0 })).toBe(-1);
    expect(at({ x: 10, y: 9, z: 0 }, { x: 10, y: 0, z: 0 })).toBeCloseTo((9 - 3.5) / 9, 6);
  });
});

/** A raider alongside with her crew mustered, and ours on deck. */
function meet(seed = 1) {
  const st = new VoyageState(), log: { type: string; m: any }[] = [], hurt: number[] = [], sea = new Sea().set(0, 0);
  berthFoes(st); st.t = 100;
  for (let i = 0; i < 4; i++) st.hp.push(HP.full);
  const send = (type: string, m: unknown) => { log.push({ type, m }); };
  const her = new Foe(st, 0), foe = her.pose;
  her.is = FOE.SAILING; foe.x = 20;
  const men = new Raiders(st, CUTTER, her, [her], send, (p, by) => { hurt.push(by); st.hp[p.slot] = Math.max(0, st.hp[p.slot] - by); }, rng(seed));
  const list: Targets[] = [men], arsenal = new Arsenal(CUTTER, [her], list, send);
  const ours = pose();
  men.muster();
  const step = (n = 1, quiet = true, move?: () => void) => { for (let i = 0; i < n; i++) { st.t += DT; move?.(); men.step(true, quiet, ours, sea, DT); arsenal.record(ours); } };
  const join = (o: Partial<PlayerSchema>) => { const p = new PlayerSchema(); Object.assign(p, player(), o); st.players.set(`p${p.slot}`, p); return p; };
  return { st, log, hurt, sea, men, list, arsenal, ours, foe, step, join };
}
/** Angles from our player's eyes to a point in the world. */
const aim = (p: PlayerState, ours: Pose, to: Vec3) => {
  const e = shipToWorld(ours, p.x, p.y, p.z, { x: 0, y: 0, z: 0 }); e.y += EYE;
  return { aimYaw: Math.atan2(to.x - e.x, to.z - e.z), aimPitch: Math.atan2(to.y - e.y, Math.hypot(to.x - e.x, to.z - e.z)) };
};
const POSTS = RAIDER_POSTS(RAIDER);

describe('what a blow strikes', () => {
  it('three rifle balls to the body leave the captain on his feet and the fourth fells him, and a pistol from here takes a good many', () => {
    for (const [item, shots] of [[ITEM.RIFLE, 4], [ITEM.PISTOL, Math.ceil(RAIDERS.captain / ballHarm(PISTOL, 20))]]) {
      const w = meet(), p = player({ item });
      w.step(5);
      const to = shipToWorld(w.foe, POSTS[0].x, POSTS[0].y + 1.2, POSTS[0].z, { x: 0, y: 0, z: 0 });
      for (let n = 0; n < shots; n++) { expect(w.st.foes[0].men & 1).toBe(1); w.arsenal.blow(p, input(aim(p, w.ours, to)), w.st.t, w.sea); }
      expect(w.st.foes[0].men & 1).toBe(0);
      const news = w.log.filter((l) => l.type === 'shot').map((l) => l.m as ShotNews);
      expect(news).toHaveLength(shots); expect(news[0].k).toBe('flesh'); expect(news[0].slot).toBe(0);
      expect(Math.hypot(news[0].b[0] - to.x, news[0].b[2] - to.z)).toBeLessThan(0.8);
    }
  });
  it('four rifle balls to the body fell any of them, or two to the head, and not one fewer', () => {
    for (const id of [0, 1, 2, 3]) for (const [high, balls] of [[1.1, 4], [MAN_HEAD.y, 2]] as const) {
      const w = meet(), p = player({ item: ITEM.RIFLE }), at = { x: 0, y: 0, z: 0 }; w.step(60);
      for (let n = 0; n < balls; n++) {
        expect(w.st.foes[0].men >> id & 1).toBe(1);
        const m = w.men.fencers.men[id].p; shipToWorld(w.foe, m.x, m.y + high, m.z, at);
        w.arsenal.blow(p, input(aim(p, w.ours, at)), w.st.t, w.sea);
      }
      expect(w.st.foes[0].men >> id & 1).toBe(0);
    }
    // One number for everybody on foot: ours, and theirs if their health goes up a little.
    for (const health of [HP.full, RAIDERS.health, RAIDERS.captain]) { expect(Math.ceil(health / RIFLE.damage)).toBe(4); expect(Math.ceil(health / (RIFLE.damage * HEADSHOT.times))).toBe(2); }
  });
  it('the rifle is the better gun far off and the pistol close by, and neither has changed for a guardian', () => {
    /** Seconds from the first ball to the one that fells him, for somebody who never misses. */
    const fells = (gun: typeof RIFLE, far: number, health: number) => {
      let left = health, held = gun.holds, steps = 0;
      for (;;) { left -= ballHarm(gun, far); if (left <= 0) return steps / 60; steps += gun.again; if (!--held) { steps += gun.load * gun.holds; held = gun.holds; } }
    };
    for (const health of [RAIDERS.health, RAIDERS.captain]) {
      expect(fells(PISTOL, 8, health)).toBeLessThan(fells(RIFLE, 8, health) * 0.9);
      expect(fells(PISTOL, 25, health)).toBeGreaterThan(fells(RIFLE, 25, health) * 1.4);
    }
    // In the time a man takes to cross the last 8 metres, too.
    expect(ballHarm(PISTOL, 8) * PISTOL.holds).toBeGreaterThan(ballHarm(RIFLE, 8) * 1.4);
    expect([ballHarm(PISTOL, 3, true), ballHarm(PISTOL, 40, true), ballHarm(RIFLE, 40, true)]).toEqual([15, 15, 82]);
  });
  it('a ball to the head does double and says so, and one to the chest beside it does not', () => {
    const face = POSTS[1].y + MAN_HEAD.y, chest = POSTS[1].y + 0.9;
    const shoot = (y: number, balls: number) => {
      const w = meet(), p = player({ item: ITEM.PISTOL }), at = { x: 0, y: 0, z: 0 };
      w.step(60);
      for (let n = 0; n < balls; n++) { shipToWorld(w.foe, w.men.fencers.men[1].p.x, y, POSTS[1].z, at); w.arsenal.blow(p, input(aim(p, w.ours, at)), w.st.t, w.sea); }
      return { up: (w.st.foes[0].men & 2) !== 0, news: w.log.filter((l) => l.type === 'shot').map((l) => l.m as ShotNews) };
    };
    // As far off as he really stands: a pistol loses its bite on the way.
    const { a, b } = shoot(face, 1).news[0], far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), balls = Math.ceil(RAIDERS.health / (ballHarm(PISTOL, far) * HEADSHOT.times));
    expect(shoot(face, balls).up).toBe(false); expect(shoot(face, balls - 1).up).toBe(true); expect(shoot(chest, balls).up).toBe(true);
    expect(shoot(face, 1).news[0]).toMatchObject({ k: 'flesh', head: true }); expect(shoot(chest, 1).news[0].head).toBeUndefined();
  });
  it('the head moves with the body: it is where she had rolled to when the shooter looked', () => {
    const w = meet(), p = player({ item: ITEM.PISTOL }), at = { x: 0, y: 0, z: 0 };
    w.foe.roll = 0.12; w.step(60);
    const m = w.men.fencers.men[0].p, seen = Math.round(w.st.t * 60) & 0xffff;
    shipToWorld(w.foe, m.x, m.y + MAN_HEAD.y, m.z, at);
    w.step(12, true, () => { w.foe.roll -= 0.03; });
    w.arsenal.blow(p, input({ ...aim(p, w.ours, at), seen }), w.st.t, w.sea);
    expect((w.log[0].m as ShotNews).head).toBe(true);
  });
  it('a ball that must go through the body first is no head shot, nor is one that passes over the hat', () => {
    const foot = { x: 0, y: 0, z: 0 }, hit = (a: Vec3, b: Vec3) => hitsHead(a, b, foot.x, foot.y, foot.z, 0, MAN_HEAD, 0.04);
    expect(hit({ x: -5, y: MAN_HEAD.y, z: 0 }, { x: 5, y: MAN_HEAD.y, z: 0 })).toBeGreaterThan(0.4);
    expect(hit({ x: -0.8, y: 0.1, z: 0 }, { x: 0.3, y: 2, z: 0 })).toBe(-1);
    expect(hit({ x: -5, y: 1.95, z: 0 }, { x: 5, y: 1.95, z: 0 })).toBe(-1);
    // From the crow's nest it is the hat that is met first.
    expect(hit({ x: 0.1, y: 12, z: 0 }, { x: 0, y: 0, z: 0 })).toBeGreaterThan(0);
  });
  it('two pistol balls do no more than one cut, and any wound spoils a musketeer\'s aim', () => {
    expect(ballHarm(PISTOL, 0) * PISTOL.holds).toBeLessThanOrEqual(STROKES[0].damage * RAIDERS.blow);
    const w = meet(2);
    w.join({ slot: 0 });
    for (let i = 0; i < 60 * 30 && !(w.st.foes[0].men & MEN.aim); i++) w.step(1, false);
    expect(w.st.foes[0].men & MEN.aim).toBe(MEN.aim);
    w.men.strike(1, PISTOL.damage);
    expect(w.st.foes[0].men & MEN.aim).toBe(0); expect(w.st.foes[0].men & 2).toBe(2);
    const shots = w.log.filter((l) => l.type === 'shot' && (l.m as ShotNews).slot === -2).length;
    w.step(60 * 2, false);
    expect(w.log.filter((l) => l.type === 'shot' && (l.m as ShotNews).slot === -2).length).toBe(shots);
  });
  it('is judged against what the shooter saw, though she has sailed on since', () => {
    const w = meet(), p = player({ item: ITEM.RIFLE });
    w.men.strike(0, RAIDERS.captain - RIFLE.damage + 1, 0, 0, 0, true, false); // One more ball will do for him.
    // She passes at 10 m/s. With 300 ms of delay in all, what they aimed at is three metres behind her now.
    const sail = () => { w.foe.z += 10 * DT; };
    w.step(60, true, sail);
    const seen = Math.round(w.st.t * 60) & 0xffff, to = shipToWorld(w.foe, POSTS[0].x, POSTS[0].y + 1.2, POSTS[0].z, { x: 0, y: 0, z: 0 });
    w.step(18, true, sail);
    w.arsenal.blow(p, input({ ...aim(p, w.ours, to) }), w.st.t, w.sea);
    expect(w.st.foes[0].men & 1).toBe(1);
    w.arsenal.blow(p, input({ ...aim(p, w.ours, to), seen }), w.st.t, w.sea);
    expect(w.st.foes[0].men & 1).toBe(0);
    // Nobody can reach further into the past than half a second.
    const late = meet(), old = shipToWorld(late.foe, POSTS[0].x, POSTS[0].y + 1.2, POSTS[0].z, { x: 0, y: 0, z: 0 });
    late.step(5); const then = Math.round(late.st.t * 60) & 0xffff;
    late.step(90, true, () => { late.foe.z += 10 * DT; });
    late.arsenal.blow(p, input({ ...aim(p, late.ours, old), seen: then }), late.st.t, late.sea);
    expect(late.st.foes[0].men & 1).toBe(1);
  });
  it('her side stops a ball aimed low', () => {
    const w = meet(), p = player({ item: ITEM.RIFLE });
    w.step(5);
    w.arsenal.blow(p, input(aim(p, w.ours, { x: 20, y: 1, z: 0 })), w.st.t, w.sea);
    expect((w.log[0].m as ShotNews).k).toBe('wood'); expect(w.st.foes[0].men & MEN.all).toBe(MEN.all);
  });
});

describe("the raider's crew", () => {
  it('two of them come to our side, take aim where we can see it, and fire now and then', () => {
    const w = meet(2);
    w.join({ slot: 0 });
    let aimed = 0, shots = 0;
    for (let i = 0; i < 60 * 60; i++) {
      const before = w.log.length, was = w.st.foes[0].men;
      w.step(1, false);
      if (w.st.hp[0] < 50) w.st.hp[0] = HP.full;
      if (w.log.length > before) { shots++; expect(was & (MEN.aim * 7)).not.toBe(0); expect(aimed).toBeGreaterThan(30); }
      aimed = w.st.foes[0].men & (MEN.aim * 7) ? aimed + 1 : 0;
    }
    expect(w.st.foes[0].men & MEN.port).toBe(0); // We lie on her starboard side.
    expect(shots).toBeGreaterThan(8); expect(shots).toBeLessThan(26);
    // Some hit and most miss: a nuisance over a fight, not a killing.
    expect(w.hurt.length).toBeGreaterThan(0); expect(w.hurt.length).toBeLessThan(shots * 0.6);
    expect(w.hurt.every((h) => h === RAIDERS.damage)).toBe(true);
  });
  it('holds fire at a crew who are below, swimming, out of range, or in a haven, and once shot down', () => {
    const quiet = (o: Partial<PlayerSchema>, hush = false, set?: (w: ReturnType<typeof meet>) => void) => { const w = meet(3); w.join({ slot: 0, ...o }); set?.(w); w.step(60 * 30, hush); return w.log.length; };
    expect(quiet({ y: CUTTER.hold.floor, z: 0.9 })).toBe(0);
    expect(quiet({ frame: FRAME.WATER, x: 8, y: -1.2, z: 0 })).toBe(0);
    // A swimmer with a pistol up is another matter.
    expect(quiet({ frame: FRAME.WATER, x: 8, y: -1.2, z: 0, item: ITEM.PISTOL })).toBeGreaterThan(0);
    expect(quiet({}, true)).toBe(0);
    expect(quiet({}, false, (w) => { w.foe.x = 70; })).toBe(0);
    expect(quiet({}, false, (w) => { for (const id of [0, 1, 2, 3]) w.men.strike(id, 999); expect(w.st.foes[0].men & MEN.all).toBe(0); })).toBe(0);
    expect(quiet({})).toBeGreaterThan(0);
  });
});

describe('a cannonball and the targets', () => {
  /** Fire our first starboard gun over a flat sea, with whatever stands in the way. */
  const shoot = (targets: Targets[], foe?: { x: number }) => {
    const hits: { k: string; x: number }[] = [], ours = freshShip(), p = pose(), sea = new Sea().set(0, 0);
    const b = new Battle(new VoyageState(), CUTTER, (type, m) => { if (type === 'hit') hits.push(m as { k: string; x: number }); }, () => {}, rng(1));
    b.holdFire = true; b.next = Infinity; b.targets = targets;
    const gun = CUTTER.cannons.findIndex((c) => c.side === 1);
    expect(b.fire(gun, 0, 0.1, p, ours)).toBe(true);
    for (let i = 0; i < 600 && !hits.length; i++) b.step(ours, p, sea, DT);
    return hits;
  };
  it('strikes what stands in its way, once, for a hundred, and goes no further', () => {
    const struck: [number, number, number, number][] = [];
    const wall: Targets = {
      sweep: (from, to) => (from.x < 20 && to.x >= 20 ? { id: 7, along: (20 - from.x) / (to.x - from.x) } : undefined),
      strike: (id, damage, pushX, _z, slot) => { struck.push([id, damage, Math.sign(pushX), slot]); },
    };
    const hits = shoot([wall]);
    expect(struck).toEqual([[7, 100, 1, -1]]);
    expect(hits).toHaveLength(1); expect(hits[0].k).toBe('flesh');
    // With nothing there the same ball flies on into the sea.
    const missed = shoot([]);
    expect(missed[0].k).toBe('sea'); expect(missed[0].x).toBeGreaterThan(22);
  });
});

describe('shots ashore', () => {
  it('stop at the wall of the stall, and cross its open front', () => {
    const y = groundHeight(COUNTER_AT.x, COUNTER_AT.z) + 1.5, end = { x: 0, y: 0, z: 0 }, low = () => -9;
    const side = TRADER.z + SHOP.z1;
    expect(flyBall({ x: TRADER.x + 10.5, y, z: side + 6 }, { x: 0, y: 0, z: -1 }, 12, low, [], end)).toBe('wood');
    expect(end.z).toBeCloseTo(side, 1);
    expect(flyBall({ x: COUNTER_AT.x + 1, y, z: COUNTER_AT.z }, { x: -1, y: 0, z: 0 }, 1, low, [], end)).toBe('none');
  });
  it('set off a powder keg, which a cutlass does not', () => {
    for (const item of [ITEM.PISTOL, ITEM.RIFLE]) {
      const w = meet(), hot: boolean[] = [], p = player({ item });
      w.step(2);
      w.list.push({ sweep: () => ({ id: 0, along: 0.5 }), strike: (_i, _d, _x, _z, _s, shot) => { hot.push(shot === true); } });
      w.arsenal.blow(p, input(), w.st.t, w.sea);
      expect(hot).toEqual([true]);
      // Even the heavy cut only dents one.
      const q = player({ item: ITEM.SWORD, cut: 2, charge: STROKES[2].wind + 4 });
      hot.length = 0; w.list.at(-1)!.strike = (_i, d, _x, _z, _s, shot) => { expect(d).toBeGreaterThan(KEG.tough); hot.push(shot !== false); };
      w.arsenal.swing(q, input({ item: ITEM.SWORD }), w.st.t, w.sea);
      expect(hot).toEqual([false]);
    }
  });
});

import {
  BOON, CHOIR, DT, FRAME, GUN, HERO, RAIDER, STICKY, VERB, WORK, clamp, deckHeight, flyBall, foeOf, hullHalfWidth, lob, lobbed, onFoe, onShip, shipToWorld, worldToShip, wrapAngle,
  type PlayerInput, type Timber, type Vec3,
} from '@dreadmates/shared';
import { chore, type Chore } from '../chores.ts';
import { solve, type Lay } from '../mate.ts';
import type { PlayerSchema, WorkSchema } from '../schema.ts';
import { KIND, type Targets } from '../targets.ts';
import type { HeroPart, Kit } from './kit.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** One keg, in the air or stuck to something. `on` is an enemy it clings to, and `mate` one of ours. */
interface Keg { slot: number; id: number; from: Vec3; v: Vec3; age: number; /** How many steps behind the room its thrower saw. */ ago: number; fuse: number; work?: WorkSchema; on?: { list: Targets; id: number }; mate: number; chore?: Chore; chores?: Chore[] }

/** Ember: kegs that stick, and guns that sing. */
export class Ember implements HeroPart, Targets {
  readonly kind = KIND.POWDER;
  private kit: Kit;
  private kegs: Keg[] = []; private ids = 0;
  private a = vec(); private b = vec(); private d = vec(); private l = vec();
  private wood: Timber[];
  /** The decks one might land on. */
  private decks: number[];
  private song: { slot: number; side: number; gun: number; wait: number; yaw: number; pitch: number } | undefined;
  private lay: Lay = { traverse: 0, lift: 0, range: 0 };
  constructor(kit: Kit) {
    this.kit = kit;
    this.wood = [{ def: kit.def, pose: kit.pose }, ...kit.battle.foes.map((f) => ({ def: RAIDER, pose: f.pose }))];
    this.decks = [...kit.battle.foes.map((f) => f.frame), FRAME.SHIP];
    kit.targets.push(this);
  }

  press(p: PlayerSchema, i: PlayerInput): boolean {
    const from = vec(), v = vec(), { ago } = this.kit.glimpse(p, i);
    this.kit.sight(p, i, from, this.d);
    lob(this.d, v);
    from.y -= 0.15;
    this.kegs.push({ slot: p.slot, id: ++this.ids, from, v, age: 0, ago, fuse: 0, mate: -1 });
    this.kit.tell('able', { t: this.kit.st.t, hero: HERO.EMBER, k: 'lob', slot: p.slot, id: this.ids, x: from.x, y: from.y, z: from.z, vx: v.x, vy: v.y, vz: v.z });
    return true;
  }

  may(p: PlayerSchema): string | undefined { return !onShip(p.frame) ? 'Only aboard our own ship' : this.kit.sim.flood >= 1 ? 'The guns are under water' : undefined; }
  call(p: PlayerSchema, i: PlayerInput): void {
    const yaw = wrapAngle((i.aimYaw ?? 0) - this.kit.pose.heading);
    this.song = { slot: p.slot, side: Math.sin(yaw) >= 0 ? 1 : -1, gun: 0, wait: 0, yaw: i.aimYaw ?? 0, pitch: i.aimPitch ?? 0 };
  }
  hear(p: PlayerSchema, i: PlayerInput): void { if (this.song?.slot === p.slot) { this.song.yaw = i.aimYaw ?? 0; this.song.pitch = i.aimPitch ?? 0; } }
  ult(p: PlayerSchema): void {
    const s = this.song;
    if (s) this.kit.put({ kind: WORK.CHOIR, slot: p.slot, frame: FRAME.SHIP, x: 0, y: this.kit.def.deck, z: 0, yaw: s.side, seconds: this.kit.st.calling.until - this.kit.st.t });
  }
  over(): void { this.song = undefined; const w = this.kit.work(WORK.CHOIR); if (w) this.kit.clear(w); }

  step(dt: number): void {
    if (this.song && this.kit.work(WORK.CHOIR)) this.sing(this.song, dt);
    for (let k = this.kegs.length - 1; k >= 0; k--) if (!this.burn(this.kegs[k], dt)) { const [g] = this.kegs.splice(k, 1); this.drop(g); if (g.work) this.kit.clear(g.work); }
  }

  // The choir.

  /** The next gun on the beat, laid on whatever Ember looks at. */
  private sing(s: NonNullable<Ember['song']>, dt: number): void {
    const { st, sim, def, pose, battle } = this.kit, p = this.kit.who(s.slot);
    if (!p || p.hero !== HERO.EMBER || st.hp[s.slot] <= 0 || !onShip(p.frame) || sim.flood >= 1) return this.kit.end(s.slot);
    if ((s.wait -= dt) > 0) return;
    const wall = this.kit.work(WORK.BULWARK), pair = wall && onShip(wall.frame) && wall.yaw === s.side;
    if (pair) this.kit.pair('oak', s.slot, wall.slot);
    s.wait += CHOIR.beat * (pair ? 0.5 : 1);
    const guns = def.cannons.map((_, g) => g).filter((g) => def.cannons[g].side === s.side && def.cannons[g].kind !== 'mortar'), gun = guns[s.gun++ % guns.length];
    if (gun === undefined) return;
    // The raider nearest to where Ember looks, and that way over the water if there is none.
    const me = this.kit.where(p, this.a), f = battle.foes.filter((o) => o.boardable).sort((q, r) => this.off(q, me, s.yaw) - this.off(r, me, s.yaw))[0], on = f && this.off(f, me, s.yaw) < 0.45 ? f : undefined, far = on ? 0 : clamp(3.2 / Math.tan(Math.max(0.03, -s.pitch)), 25, 95);
    const x = on ? on.x : me.x + Math.sin(s.yaw) * far, z = on ? on.z : me.z + Math.cos(s.yaw) * far;
    solve(def, pose, gun, sim.speed, x, z, on ? 0.7 : 0, on ? Math.sin(on.heading) * on.speed : 0, on ? Math.cos(on.heading) * on.speed : 0, this.lay);
    const r = Math.random, shake = () => (r() + r() - 1) * CHOIR.spread;
    const id = battle.sing(gun, clamp(this.lay.traverse + shake(), -GUN.traverse, GUN.traverse), clamp(this.lay.lift + shake() - 0.012, GUN.low, GUN.high), pose, sim, CHOIR.skips, s.slot, CHOIR.heat);
    this.kit.tell('able', { t: st.t, hero: HERO.EMBER, k: 'hot', slot: s.slot, id, gun });
  }

  /** How far something is off the way she looks. */
  private off(q: { x: number; z: number }, me: Vec3, yaw: number): number { return Math.abs(wrapAngle(Math.atan2(q.x - me.x, q.z - me.z) - yaw)); }

  // The kegs.

  private burn(k: Keg, dt: number): boolean {
    if (!k.work && k.mate < 0 && !k.on) return this.fly(k, dt);
    k.fuse -= dt;
    this.follow(k);
    if (k.fuse > 0) return true;
    this.boom(k);
    return false;
  }
  private fly(k: Keg, dt: number): boolean {
    const { a, b, d } = this, { sea } = this.kit;
    lobbed(k.from, k.v, k.age, a); lobbed(k.from, k.v, (k.age += dt), b);
    if (k.age > 6) return false;
    // A friend with a hook takes it along.
    for (const p of this.kit.st.players.values()) if (p.slot !== k.slot && p.hero === HERO.ROOK && this.kit.st.hp[p.slot] > 0) {
      const at = this.kit.where(p, this.l);
      if (k.age > 0.08 && Math.hypot(at.x - b.x, at.y + 1 - b.y, at.z - b.z) < 1.2) { k.mate = p.slot; this.stick(k, p.frame, p.x, p.y + 1.1, p.z); return true; }
    }
    for (const list of this.kit.targets) if ((list.kind ?? 0) & (KIND.MEN | KIND.GUARDS | KIND.SHARKS | KIND.BEASTS)) { const h = list.sweep(a, b, STICKY.near, k.ago); if (h) { k.on = { list, id: h.id }; this.stick(k, FRAME.LAND, b.x, b.y, b.z); this.follow(k); return true; } }
    d.x = b.x - a.x; d.y = b.y - a.y; d.z = b.z - a.z;
    const n = Math.hypot(d.x, d.y, d.z) || 1e-6; d.x /= n; d.y /= n; d.z /= n;
    for (const f of this.kit.battle.foes) this.wood[f.id + 1].pose = f.boardable ? this.kit.lain(f.id, k.ago) : NOWHERE;
    const hit = flyBall(a, d, n, (x, z) => sea.height(x, z), this.wood, b);
    if (hit === 'none') return true;
    if (hit === 'sea') this.stick(k, FRAME.WATER, b.x, 0, b.z);
    else if (hit === 'wood') this.wooden(k, b); else this.stick(k, FRAME.LAND, b.x, b.y + 0.2, b.z);
    return true;
  }
  /** Against timber: a ship's, or something ashore. */
  private wooden(k: Keg, at: Vec3): void {
    const l = this.l;
    for (const frame of this.decks) {
      const h = this.kit.hull(frame);
      if (!h || !this.kit.afloat(h)) continue;
      worldToShip(onFoe(frame) ? this.kit.lain(foeOf(frame), k.ago) : h.pose, at.x, at.y, at.z, l);
      if (l.z < h.def.stern - 0.5 || l.z > h.def.bow + 0.5 || Math.abs(l.x) > hullHalfWidth(h.def, clamp(l.z, h.def.stern, h.def.bow)) + 0.7 || l.y < h.def.keel) continue;
      const deck = deckHeight(h.def, l.z), aboard = l.y > deck - 0.4 && l.y < deck + 0.4;
      if (aboard) l.y = deck + 0.25;
      this.stick(k, frame, l.x, l.y, l.z);
      // On the rail they can still get at it. Low on her side they cannot.
      const inner = hullHalfWidth(h.def, clamp(l.z, h.def.stern, h.def.bow)) - 0.55;
      if (l.y > deck - 0.4 && onFoe(frame)) this.dread(k, clamp(l.x, -inner, inner), deck, l.z);
      return;
    }
    this.stick(k, FRAME.LAND, at.x, at.y + 0.2, at.z);
  }
  /** Her crew have seen it: they shrink from it, then one finds the heart to heave it over the side while the rest stay away. */
  private dread(k: Keg, x: number, y: number, z: number): void {
    const f = this.kit.battle.foes[foeOf(k.work!.frame)];
    if (!f?.crew) return;
    k.chores = f.crew.fencers.chores;
    k.chore = chore(x, y, z, STICKY.heave, () => {
      const side = x < 0 ? -1 : 1, w = shipToWorld(f.pose, side * (RAIDER.beam + 7.5), 0, z, this.a), at = k.work!;
      k.chore = undefined;
      this.kit.tell('able', { t: this.kit.st.t, hero: HERO.EMBER, k: 'heave', slot: k.slot, side });
      at.frame = FRAME.WATER; at.x = w.x; at.y = 0; at.z = w.z;
    }, STICKY.shun, STICKY.dares + Math.random() * STICKY.wavers);
    k.chores.push(k.chore);
  }
  private drop(k: Keg): void { const all = k.chores, i = k.chore && all ? all.indexOf(k.chore) : -1; if (i >= 0) all!.splice(i, 1); k.chore = undefined; }
  private stick(k: Keg, frame: number, x: number, y: number, z: number): void {
    k.fuse = BURNS;
    k.work = this.kit.put({ kind: WORK.KEG, slot: k.slot, frame, x, y, z, n: k.id & 255, seconds: BURNS + 0.5 });
    if (!k.work) k.fuse = 0.01;
  }
  /** It goes wherever the one it clings to goes. */
  private follow(k: Keg): void {
    const w = k.work!, { st } = this.kit;
    if (!w) return;
    if (k.mate >= 0) {
      const p = this.kit.who(k.mate);
      if (!p || st.hp[k.mate] <= 0) { k.mate = -1; return; }
      w.frame = p.frame; w.x = p.x; w.y = p.y + 1.1; w.z = p.z;
      const there = onFoe(p.frame) && p.grounded;
      if (!there && k.fuse > 1.3) return;
      k.mate = -1; w.y = p.y + 0.25;
      if (!there) return;
      // No time for them to see to it, and just enough for him to be gone.
      k.fuse = DROPPED; w.until = st.t + DROPPED + 0.5;
      this.kit.pair('room', p.slot, k.slot);
      this.dread(k, w.x, p.y, w.z);
    } else if (k.on) {
      const { list, id } = k.on; let found = false;
      list.each?.((i, at) => { if (i === id) { found = true; w.x = at.x; w.y = at.y; w.z = at.z; } });
      // Whoever it was is down, and it rolls free where they fell.
      if (!found) k.on = undefined;
      else if (list.kind === KIND.MEN) {
        const f = this.kit.battle.foes.find((o) => o.crew === list);
        if (!f) return;
        worldToShip(f.pose, w.x, w.y, w.z, this.l); w.frame = f.frame; w.x = this.l.x; w.y = this.l.y; w.z = this.l.z;
        // He tears it off and drops it at his feet, and now it is everybody's.
        if (k.fuse < BURNS - STICKY.shake) { k.on = undefined; const deck = deckHeight(RAIDER, w.z); w.y = deck + 0.25; this.dread(k, w.x, deck, w.z); }
      }
    }
  }
  /** Where one is, in the world. */
  private at(k: Keg, out: Vec3): Vec3 {
    const w = k.work, h = w && this.kit.hull(w.frame);
    if (!w) return lobbed(k.from, k.v, k.age, out);
    if (h) return shipToWorld(h.pose, w.x, w.y, w.z, out);
    out.x = w.x; out.z = w.z; out.y = w.frame === FRAME.WATER ? this.kit.sea.height(w.x, w.z) + 0.2 : w.y;
    return out;
  }
  private boom(k: Keg): void {
    const { st, battle } = this.kit, at = this.at(k, { x: 0, y: 0, z: 0 }), chain = this.kit.work(WORK.CHAIN), hot = this.kit.has(k.slot, BOON.HOT), more = hot ? 1.5 : 1;
    // A hand still burning from the pot makes twice the blaze.
    if (hot) for (const p of st.players.values()) if (p.hero === HERO.SAFFRON) { this.kit.pair('done', k.slot, p.slot, at); break; }
    this.kit.tell('blast', { t: st.t, x: at.x, y: at.y, z: at.z });
    this.kit.near(at, STICKY.reach, (f) => {
      const near = (1 - 0.7 * f.far / STICKY.reach) * more, d = Math.hypot(f.at.x - at.x, f.at.z - at.z) || 1;
      if (f.list === this) return;
      if (f.list.kind === KIND.POWDER) { f.list.feel?.(f.id, VERB.BURN, 1, 1, k.slot, at); return; }
      f.list.feel?.(f.id, VERB.PUSH, 9 * near, 0.35, k.slot, at);
      const harm = STICKY.harm * near;
      // Whoever it leaves standing smoulders, and Gale can fan that.
      f.list.feel?.(f.id, VERB.BURN, hot ? 10 : 5, hot ? 4 : 3, k.slot, at);
      f.list.strike(f.id, harm, (f.at.x - at.x) / d * 3, (f.at.z - at.z) / d * 3, k.slot, true);
      this.kit.harm(k.slot, harm);
    }, KIND.foes & ~KIND.SHIPS | KIND.POWDER);
    this.kit.thump(at, STICKY.reach, STICKY.crew, STICKY.throw);
    for (const frame of this.decks) {
      const h = this.kit.hull(frame)!, foe = battle.foes[foeOf(frame)];
      if (!this.kit.afloat(h)) continue;
      const l = worldToShip(h.pose, at.x, at.y, at.z, this.l), z = clamp(l.z, h.def.stern, h.def.bow);
      if (Math.hypot(Math.max(0, Math.abs(l.x) - hullHalfWidth(h.def, z)), l.z - z) > 1.6) continue;
      if (!foe) { battle.breach(l.x < 0 ? -1 : 1, z); continue; }
      const deep = chain && chain.frame === frame;
      if (deep) this.kit.pair('hatch', k.slot, chain.slot, at);
      battle.batter(foe, (deep ? 1 : STICKY.holes) * more); this.kit.charge(k.slot, 6);
    }
  }

  // What a ball does to a keg.

  sweep(from: Vec3, to: Vec3, radius: number): { id: number; along: number } | undefined {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, dd = dx * dx + dy * dy + dz * dz || 1e-9;
    let best: { id: number; along: number } | undefined;
    for (const k of this.kegs) {
      if (!k.work) continue;
      const o = this.at(k, this.l), along = clamp(((o.x - from.x) * dx + (o.y - from.y) * dy + (o.z - from.z) * dz) / dd, 0, 1);
      if (Math.hypot(from.x + dx * along - o.x, from.y + dy * along - o.y, from.z + dz * along - o.z) < 0.5 + radius && (!best || along < best.along)) best = { id: k.id, along };
    }
    return best;
  }
  strike(id: number, damage: number, _x = 0, _z = 0, _slot = -1, shot?: boolean): void { const k = this.kegs.find((o) => o.id === id); if (k && (shot ?? damage >= 40)) k.fuse = Math.min(k.fuse, DT); }
  each(fn: (id: number, at: Vec3, radius: number) => void): void { for (const k of this.kegs) if (k.work) fn(k.id, this.at(k, this.l), 0.3); }
  feel(id: number, verb: number): number { if (verb !== VERB.BURN) return 0; const k = this.kegs.find((o) => o.id === id); if (k) k.fuse = Math.min(k.fuse, 0.2); return 1; }
}
/** Seconds from sticking to the bang. */
const BURNS = 6;
/** And from Rook setting one down on her deck. */
const DROPPED = 1.8;
const NOWHERE = { x: 1e6, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };

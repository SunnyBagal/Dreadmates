import { CHARM, EYE, FRAME, HERO, ITEM, RAIDER, RAIDERS, VERB, flyBall, manSlot, passes, worldToShip, type Sea, type Timber, type Vec3 } from '@dreadmates/shared';
import type { ShotNews } from './arsenal.ts';
import type { Foe } from './foe.ts';
import type { Raiders } from './raiders.ts';
import { doll, type Doll } from './ruses.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
interface Mate { crew: Raiders; id: number }

/**
 * Juno's hearts among the men of one raider. A charmed man has no eyes for us: he goes for the nearest of his own on the same deck with his blade, and stays with him until one of them is down.
 * With none of them on that deck he shoots at one on another. With nobody left at all, or nothing to shoot with, he stands there dazed.
 */
export class Charms {
  /** Whose heart it was, for what is done by it. */
  readonly by: number[];
  /** Told how much harm a charmed man has done. */
  harmed: (slot: number, damage: number) => void = () => {};
  private was: boolean[]; private prey: (Mate | undefined)[]; private wait: number[]; private likes: Doll[]; private close: boolean[];
  private crew: Raiders; private foes: readonly Foe[]; private send: (type: string, m: unknown) => void; private random: () => number;
  private a = vec(); private b = vec(); private c = vec(); private d = vec();
  private wood: Timber[] = [];

  constructor(crew: Raiders, many: number, foes: readonly Foe[], send: (type: string, m: unknown) => void, random: () => number) {
    const each = <T>(make: (i: number) => T): T[] => Array.from({ length: many }, (_, i) => make(i));
    this.crew = crew; this.foes = foes; this.send = send; this.random = random;
    this.by = each(() => -1); this.was = each(() => false); this.prey = each(() => undefined); this.wait = each(() => 0); this.close = each(() => false);
    // His mate, as something a blade can be raised against.
    this.likes = each((i) => doll({ frame: 0, x: 0, y: 0, z: 0, girth: 0.32, tall: 1.7, draws: 1, hit: (by = 0, x = 0, z = 0) => this.blow(i, by, x, z) }));
  }
  reset(): void { this.was.fill(false); this.prey.fill(undefined); this.close.fill(false); }
  on(i: number): boolean { return this.crew.up(i) && this.crew.plights.on(i, VERB.CHARM) > 0; }
  /** Whom he has his blade out for. */
  mark(i: number): Doll | undefined { return this.on(i) && this.prey[i] && this.close[i] ? this.likes[i] : undefined; }
  /** Is he levelling his musket at one of his own? */
  levels(i: number): boolean { return this.on(i) && !!this.prey[i] && !this.close[i]; }
  /** Where his mate is in the space he stands in himself, for him to look at. */
  look(i: number): Vec3 | undefined {
    const q = this.prey[i];
    if (!q) return undefined;
    const w = q.crew.fencers.eyes(q.id, this.a);
    return worldToShip(this.crew.fencers.pose(i), w.x, w.y, w.z, this.b);
  }
  /** Which of their own has his blade out for this one: where he stands, and how far into his stroke he is. */
  against(crew: Raiders, i: number): { x: number; z: number; act: number } | undefined {
    for (let k = 0; k < this.prey.length; k++) { const q = this.prey[k]; if (q && q.crew === crew && q.id === i && this.mark(k)) { const m = this.crew.fencers.men[k]; return { x: m.p.x, z: m.p.z, act: m.act }; } }
    return undefined;
  }

  /** Once a step, before they move. */
  step(ours: Timber, sea: Sea, dt: number): void {
    for (let i = 0; i < this.was.length; i++) {
      if (!this.on(i)) { if (this.was[i]) this.free(i); continue; }
      if (!this.was[i]) { this.was[i] = true; this.wait[i] = CHARM.aim; }
      const { men } = this.crew.fencers, now = this.prey[i];
      if (!now || !this.fit(now) || !this.beside(i, now)) this.prey[i] = this.pick(i);
      const q = this.prey[i];
      if (!q) { this.crew.plights.lay(i, VERB.DAZE, 1, 0.1, this.a); continue; }
      if ((this.close[i] = this.beside(i, q))) { const t = q.crew.fencers.men[q.id], l = this.likes[i]; l.frame = this.space(this.crew, i); l.x = t.p.x; l.y = t.p.y; l.z = t.p.z; }
      else if (!men[i].leap && (this.wait[i] -= dt) <= 0) { this.wait[i] = CHARM.every; this.fire(i, q, ours, sea); }
    }
  }
  /** It is over: his blade comes down, and he knows his own again. */
  private free(i: number): void {
    const m = this.crew.fencers.men[i];
    this.was[i] = this.close[i] = false; this.prey[i] = undefined;
    m.mark = undefined; m.act = m.guard = 0; m.armed = Math.min(m.armed, 0.5);
  }
  private space(crew: Raiders, i: number): number { return crew.fencers.men[i].over ? FRAME.SHIP : crew.foe.frame; }
  private beside(i: number, q: Mate): boolean { return !q.crew.fencers.men[q.id].leap && this.space(this.crew, i) === this.space(q.crew, q.id); }
  private fit(q: Mate): boolean { return q.crew.up(q.id) && q.crew.foe.boardable; }
  private pick(i: number): Mate | undefined {
    const me = this.crew.fencers.eyes(i, this.a), armed = i > 0 || this.crew.fencers.men[0].work > 2;
    let best: Mate | undefined, near = Infinity;
    for (const f of this.foes) for (let id = 0; f.crew && id < this.was.length; id++) {
      const q = { crew: f.crew, id };
      if (q.crew === this.crew && id === i || !this.fit(q)) continue;
      const at = f.crew.fencers.eyes(id, this.b), far = Math.hypot(at.x - me.x, at.z - me.z), here = this.beside(i, q);
      // One in reach of his blade comes before any he would have to shoot.
      if (!here && (!armed || far > RAIDERS.range)) continue;
      const seems = here ? far : far + 1000;
      if (seems < near) { near = seems; best = q; }
    }
    return best;
  }
  /** His blade has come down on his mate. */
  private blow(i: number, by: number, x: number, z: number): void { const q = this.prey[i]; if (q && this.fit(q)) this.hurt(i, q, by * CHARM.blow, x, z, false); }
  private hurt(i: number, q: Mate, by: number, x: number, z: number, shot: boolean): void {
    const at = q.crew.fencers.eyes(q.id, this.c), was = q.crew.left(q.id);
    this.send('able', { t: this.crew.fencers.now, hero: HERO.JUNO, k: 'turned', slot: this.by[i], x: at.x, y: at.y - 0.4, z: at.z, man: manSlot(this.crew.foe.id, i), on: manSlot(q.crew.foe.id, q.id) });
    q.crew.strike(q.id, by, x, z, this.by[i], shot, shot ? false : undefined);
    this.harmed(this.by[i], Math.max(0, was - Math.max(0, q.crew.left(q.id))));
  }
  private fire(i: number, q: Mate, ours: Timber, sea: Sea): void {
    const { a, b, c, d } = this, bell = () => (this.random() + this.random() + this.random() - 1.5) * 2 * RAIDERS.spread * 0.6;
    this.crew.fencers.eyes(i, a); a.y -= 0.15; q.crew.fencers.eyes(q.id, c);
    d.x = c.x - a.x; d.y = c.y - 0.5 - a.y; d.z = c.z - a.z;
    const flat = Math.hypot(d.x, d.z) || 1, far = Math.hypot(flat, d.y), wide = bell() * far;
    const sx = d.z / flat * wide, sz = -d.x / flat * wide;
    d.x += sx; d.z += sz; d.y += bell() * far * 0.6;
    const n = Math.hypot(d.x, d.y, d.z); d.x /= n; d.y /= n; d.z /= n;
    // The deck he stands on is no wall to him, nor the one his mate stands on.
    const mine = this.space(this.crew, i), his = this.space(q.crew, q.id);
    this.wood.length = 0;
    if (mine !== FRAME.SHIP && his !== FRAME.SHIP) this.wood.push(ours);
    for (const f of this.foes) if (f.boardable && f.frame !== mine && f.frame !== his) this.wood.push({ def: RAIDER, pose: f.pose });
    let k: ShotNews['k'] = flyBall(a, d, RAIDERS.range + 10, (x, z) => sea.height(x, z), this.wood, b);
    const foot = c.y - EYE, s = passes(a, b, c.x, c.z, foot + 0.1, foot + RAIDERS.tall, RAIDERS.girth);
    if (s >= 0) { b.x = a.x + (b.x - a.x) * s; b.y = a.y + (b.y - a.y) * s; b.z = a.z + (b.z - a.z) * s; k = 'flesh'; }
    this.send('shot', { t: this.crew.fencers.now, slot: manSlot(this.crew.foe.id, i), item: ITEM.RIFLE, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], k } satisfies ShotNews);
    if (s >= 0) this.hurt(i, q, CHARM.ball, d.x, d.z, true);
  }
}

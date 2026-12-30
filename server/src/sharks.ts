import { DEEP, FIN, FRAME, HP, BODIES, SHARK, SHARKS, VERB, WRECKS, clamp, seaBed, worldY, wrapAngle, type Vec3 } from '@dreadmates/shared';
import { SharkSchema, type PlayerSchema, type VoyageState } from './schema.ts';
import { KIND, type Targets } from './targets.ts';

/** Steps of their movements kept, for `sweep` to look back on. */
const PAST = 32;
/** Chance a second that one turns up while somebody is in deep water: most dives never meet one. More by a wreck, more again while there is blood about. */
const ODDS = { open: 1 / 420, wreck: 1 / 80, blood: 1 / 25 } as const;
/** Seconds a wound is smelt, how near a wreck counts, seconds of peace after one has left, and how long it is in the deep before anything comes. */
const BLOOD = 25, BY_WRECK = 60, PEACE = 150, GRACE = 12;
/** How far off it appears: outside what a diver can see. And how far before it is gone again. */
const FROM = 66, GONE = 72;
/** The circle it draws, seconds of it before the first rush and before each after that, and rushes before it loses interest. */
const RING = 9.5, WARN = 7, AGAIN = 4.5, RUSHES = 3;
/** Rush it from the ring at most this long; then carry on past for this long. */
const DASH = 1.5, ON = 1.5;
/** Hurt below this share of its health it leaves for good. */
const ENOUGH = 0.5;

interface Mind { age: number; warn: number; rushes: number; prey: number; hp: number; way: number; bitten: boolean; lost: number }

/** The server's sharks: at most two, usually none. */
export class Sharks implements Targets {
  private st: VoyageState;
  private hurt: (p: PlayerSchema, by: number) => void;
  /** Height of the sea at a point. */
  private level: (x: number, z: number) => number;
  private random: () => number;
  /** Where somebody is in the world, on a deck or off it. */
  private where: (p: PlayerSchema) => { x: number; z: number };
  readonly kind = KIND.SHARKS;
  /** Seconds each is still held. */
  private held = new Float32Array(SHARKS.most);
  private minds: Mind[] = Array.from({ length: SHARKS.most }, () => ({ age: 0, warn: 0, rushes: 0, prey: -1, hp: 0, way: 1, bitten: false, lost: 0 }));
  private crew: (PlayerSchema | undefined)[] = new Array(BODIES).fill(undefined);
  private was = new Float32Array(BODIES).fill(HP.full);
  private blood = new Float32Array(BODIES);
  /** Seconds each has been out in deep water. */
  private out = new Float32Array(BODIES);
  private peace = 0;
  /** Tests may switch the chance of one off. */
  calm = false;

  constructor(st: VoyageState, hurt: (p: PlayerSchema, by: number) => void, level: (x: number, z: number) => number, where: (p: PlayerSchema) => { x: number; z: number }, random: () => number = Math.random) {
    this.st = st; this.hurt = hurt; this.level = level; this.where = where; this.random = random;
    for (let i = 0; i < SHARKS.most; i++) { const s = new SharkSchema(); s.act = SHARK.GONE; s.x = s.y = s.z = s.yaw = s.pitch = 0; s.hp = 1; st.sharks.push(s); }
  }
  get about(): number { let n = 0; for (const s of this.st.sharks) if (s.act !== SHARK.GONE) n++; return n; }

  /** Someone it may go for: alive, swimming, and out where it is deep. Nobody is while their ship goes down: they have nothing to climb out onto. */
  private prey(p: PlayerSchema | undefined): p is PlayerSchema { return !!p && this.st.ship.flood < 1 && p.frame === FRAME.WATER && this.st.hp[p.slot] > 0 && this.deep(p.x, p.z); }
  private deep(x: number, z: number): boolean { return seaBed(x, z) < -SHARKS.shoal; }
  /** Where one can be: over deep water, clear of the bottom, and not in among a wreck's timbers. */
  private free(x: number, y: number, z: number): boolean {
    if (!this.deep(x, z) || y < seaBed(x, z) + 0.8) return false;
    for (const w of WRECKS) if (y < w.y + 4.5 && Math.hypot(x - w.x, z - w.z) < 8.5) return false;
    return true;
  }

  /** Once a step, after everyone has moved. */
  step(dt: number): void {
    const { st } = this;
    this.crew.fill(undefined);
    let odds = 0, who: PlayerSchema | undefined;
    for (const p of st.players.values()) {
      const s = p.slot;
      this.crew[s] = p;
      if (st.hp[s] < this.was[s]) this.blood[s] = BLOOD;
      this.was[s] = st.hp[s]; this.blood[s] = Math.max(0, this.blood[s] - dt);
      if (!this.prey(p)) { this.out[s] = 0; continue; }
      this.out[s] += dt;
      if (this.out[s] < GRACE) continue;
      const o = Math.max(ODDS.open, WRECKS.some((w) => Math.hypot(p.x - w.x, p.z - w.z) < BY_WRECK) ? ODDS.wreck : 0, this.blood[s] > 0 ? ODDS.blood : 0);
      if (o > odds) { odds = o; who = p; }
    }
    if (!this.about) this.peace = Math.max(0, this.peace - dt);
    // A second only follows the first where there is something to draw it.
    if (who && !this.calm && this.peace === 0 && this.random() < odds * dt * (this.about ? (odds > ODDS.open ? 0.3 : 0) : 1)) this.come(who);
    for (let i = 0; i < SHARKS.most; i++) if (st.sharks[i].act !== SHARK.GONE) this.think(i, dt);
    this.remember();
  }

  /** One turns up, out of sight. */
  come(p: PlayerSchema, far: number = FROM): boolean {
    const i = this.st.sharks.findIndex((s) => s.act === SHARK.GONE), s = this.st.sharks[i], m = this.minds[i];
    if (!s) return false;
    for (let n = 0; n < 12; n++) {
      const g = this.random() * 6.283, x = p.x + Math.sin(g) * far, z = p.z + Math.cos(g) * far, y = clamp(p.y - 2, seaBed(x, z) + 2.5, -3);
      if (!this.free(x, y, z)) continue;
      s.x = x; s.y = y; s.z = z; s.yaw = wrapAngle(g + Math.PI); s.pitch = 0; s.hp = 1;
      Object.assign(m, { warn: WARN + this.random() * 4, rushes: 0, prey: p.slot, hp: SHARKS.health, way: this.random() < 0.5 ? 1 : -1, bitten: false, lost: 0 });
      this.kept = 0;
      this.begin(i, SHARK.CRUISE);
      return true;
    }
    return false;
  }
  private begin(i: number, act: number): void { this.st.sharks[i].act = act; this.minds[i].age = 0; if (act === SHARK.RUSH) this.minds[i].bitten = false; }
  /** Is another one already making its rush? They take turns. */
  private busy(i: number): boolean { return this.st.sharks.some((s, k) => k !== i && (s.act === SHARK.TURN || s.act === SHARK.RUSH)); }

  private think(i: number, dt: number): void {
    const s = this.st.sharks[i], m = this.minds[i];
    if ((this.held[i] -= dt) > 0 && s.act !== SHARK.DEAD) return;
    m.age += dt;
    if (s.act === SHARK.DEAD) {
      // It rolls over and goes down into the dark.
      s.y = Math.max(DEEP, s.y - dt * Math.min(1.4, m.age));
      if (m.age > 14) this.leave(i);
      return;
    }
    let p = this.crew[m.prey];
    if (!this.prey(p)) { p = undefined; for (const q of this.crew) if (this.prey(q) && Math.hypot(q.x - s.x, q.z - s.z) < 40) { p = q; m.prey = q.slot; break; } }
    if (s.act === SHARK.FLEE) {
      let nx = 0, nz = 0, least = Infinity;
      for (const q of this.crew) if (q) { const w = this.where(q), d = Math.hypot(w.x - s.x, w.z - s.z); if (d < least) { least = d; nx = w.x; nz = w.z; } }
      this.swim(i, least < 30 ? Math.atan2(s.x - nx, s.z - nz) : s.yaw, Math.max(seaBed(s.x, s.z) + 3, -22), SHARKS.flee * (m.age < 4 ? 1 : 0.6), 2.4, dt);
      if (least > GONE || m.age > 25) this.leave(i);
      return;
    }
    if (!p) {
      // Out of the water, or into the shallows: it gives up after a moment.
      m.lost += dt;
      if (s.act === SHARK.TURN) this.begin(i, SHARK.CIRCLE);
      if (m.lost > 4) return this.begin(i, SHARK.FLEE);
      return this.swim(i, s.yaw + m.way * 0.6, s.y, SHARKS.cruise, 1.2, dt);
    }
    m.lost = 0;
    const dx = p.x - s.x, dy = p.y + 0.9 - s.y, dz = p.z - s.z, flat = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    // Near the top it shows its fin. Lower down it keeps level with you, where you can see it.
    const level = p.y > -4 ? FIN : p.y + 1.2;
    if (s.act === SHARK.CRUISE) {
      this.swim(i, flat > RING + 4 ? to : to + m.way * 1.2, level, SHARKS.cruise * (flat > 30 ? 1.7 : 1), 1.5, dt);
      if (flat < RING + 3) this.begin(i, SHARK.CIRCLE);
    } else if (s.act === SHARK.CIRCLE) {
      // Across the line to you, nearer in or further out as the ring asks.
      this.swim(i, to + m.way * (1.57 - clamp((flat - RING) * 0.22, -1, 1)), level, SHARKS.circle + Math.max(0, flat - RING - 3) * 0.4, 2.2, dt);
      if (m.age > m.warn && flat > RING - 4 && flat < RING + 4 && !this.busy(i)) this.begin(i, SHARK.TURN);
    } else if (s.act === SHARK.TURN) {
      this.aim(i, to, Math.atan2(dy, flat), 4.5, dt);
      if (m.age >= SHARKS.turn) { if (flat < RING + 6) this.begin(i, SHARK.RUSH); else this.begin(i, SHARK.CIRCLE); }
    } else if (s.act === SHARK.RUSH) {
      if (m.age < SHARKS.bend) this.aim(i, to, Math.atan2(dy, flat), 0.5, dt);
      const on = this.ahead(i, SHARKS.rush * dt);
      if (!m.bitten) for (const q of this.crew) if (this.prey(q) && this.closes(s, q)) { m.bitten = true; this.shoveAside(s, q); this.hurt(q, SHARKS.bite); break; }
      const past = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw) < -1.5;
      if (m.bitten || past || !on || m.age > DASH) this.begin(i, SHARK.PASS);
    } else if (s.act === SHARK.PASS) {
      this.swim(i, s.yaw, level, SHARKS.rush * Math.max(0.4, 1 - m.age * 0.5), 0.8, dt);
      if (m.age < ON) return;
      if (++m.rushes >= RUSHES) return this.begin(i, SHARK.FLEE);
      m.warn = AGAIN + this.random() * 3; m.way = -m.way;
      this.begin(i, SHARK.CIRCLE);
    }
  }
  private leave(i: number): void { this.begin(i, SHARK.GONE); this.peace = PEACE; this.kept = 0; }

  /** Is somebody's body in its jaws? */
  private closes(s: SharkSchema, q: PlayerSchema): boolean {
    const c = Math.cos(s.pitch), out = SHARKS.long * 0.42;
    return Math.hypot(q.x - s.x - Math.sin(s.yaw) * c * out, q.y + 0.9 - s.y - Math.sin(s.pitch) * out, q.z - s.z - Math.cos(s.yaw) * c * out) < SHARKS.jaws;
  }
  /** The knock: to one side, and slow enough that your own machine can follow it. */
  private shoveAside(s: SharkSchema, q: PlayerSchema): void {
    const side = (q.x - s.x) * Math.cos(s.yaw) - (q.z - s.z) * Math.sin(s.yaw) < 0 ? -1 : 1;
    q.vx = Math.sin(s.yaw) * 2.5 + Math.cos(s.yaw) * side * 2.5; q.vz = Math.cos(s.yaw) * 2.5 - Math.sin(s.yaw) * side * 2.5;
  }
  private aim(i: number, yaw: number, pitch: number, turn: number, dt: number): void {
    const s = this.st.sharks[i];
    s.yaw = wrapAngle(s.yaw + clamp(wrapAngle(yaw - s.yaw), -turn * dt, turn * dt));
    s.pitch += clamp(clamp(pitch, -1.1, 1.1) - s.pitch, -turn * dt, turn * dt);
  }
  /** Straight on. False if something solid, or the shallows, or the open air is in the way. */
  private ahead(i: number, by: number): boolean {
    const s = this.st.sharks[i], c = Math.cos(s.pitch), x = s.x + Math.sin(s.yaw) * c * by, y = Math.min(FIN, s.y + Math.sin(s.pitch) * by), z = s.z + Math.cos(s.yaw) * c * by;
    if (!this.free(x, y, z)) return false;
    s.x = x; s.y = y; s.z = z;
    return true;
  }
  /** Go that way at that depth, bending round whatever it cannot swim through. */
  private swim(i: number, yaw: number, y: number, speed: number, turn: number, dt: number): void {
    const s = this.st.sharks[i], m = this.minds[i], look = (g: number): boolean => { const x = s.x + Math.sin(g) * 6, z = s.z + Math.cos(g) * 6; return this.free(x, Math.max(s.y, Math.min(-2, seaBed(x, z) + 1)), z); };
    if (!look(yaw)) for (const g of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.8]) if (look(yaw + g * m.way)) { yaw += g * m.way; turn *= 1.8; break; }
    const deep = Math.min(FIN, Math.max(y, seaBed(s.x, s.z) + 1.6));
    this.aim(i, yaw, clamp((deep - s.y) * 0.35, -0.7, 0.7), turn, dt);
    if (this.ahead(i, speed * dt)) return;
    // Nose against something: up and round.
    s.yaw = wrapAngle(s.yaw + m.way * 3 * dt);
    if (this.free(s.x, s.y + dt, s.z) || s.y < seaBed(s.x, s.z) + 1) s.y = Math.min(FIN, s.y + 1.5 * dt);
  }

  private trail = new Float64Array(PAST * SHARKS.most * 5);
  private head = 0; private kept = 0;
  private remember(): void {
    this.head = (this.head + 1) % PAST; this.kept = Math.min(PAST, this.kept + 1);
    this.st.sharks.forEach((s, i) => { const at = (this.head * SHARKS.most + i) * 5, t = this.trail; t[at] = s.x; t[at + 1] = s.y; t[at + 2] = s.z; t[at + 3] = s.yaw; t[at + 4] = s.pitch; });
  }

  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): { id: number; along: number } | undefined {
    let id = -1, along = Infinity;
    const back = Math.max(0, Math.min(Math.round(ago), PAST - 1, this.kept - 1)), row = (this.head - back + PAST) % PAST;
    for (let i = 0; i < SHARKS.most; i++) {
      const s = this.st.sharks[i];
      if (s.act === SHARK.GONE || s.act === SHARK.DEAD || !this.kept) continue;
      const at = (row * SHARKS.most + i) * 5, t = this.trail, half = SHARKS.long / 2 - SHARKS.r, c = Math.cos(t[at + 4]) * half, r = radius + SHARKS.r;
      const ax = Math.sin(t[at + 3]) * c, ay = Math.sin(t[at + 4]) * half, az = Math.cos(t[at + 3]) * c, y = worldY(t[at + 1], this.level(t[at], t[at + 2]));
      // Walk the blow in short stretches and see how near its spine each comes.
      for (let n = 0; n <= 24; n++) {
        const k = n / 24, px = from.x + (to.x - from.x) * k - t[at], py = from.y + (to.y - from.y) * k - y, pz = from.z + (to.z - from.z) * k - t[at + 2], u = clamp((px * ax + py * ay + pz * az) / (half * half), -1, 1);
        if ((px - ax * u) ** 2 + (py - ay * u) ** 2 + (pz - az * u) ** 2 > r * r) continue;
        if (k < along) { along = k; id = i; }
        break;
      }
    }
    return id < 0 ? undefined : { id, along };
  }
  each(fn: (id: number, at: Vec3, radius: number) => void): void {
    this.st.sharks.forEach((s, i) => { if (s.act === SHARK.GONE || s.act === SHARK.DEAD) return; const at = this.mid; at.x = s.x; at.z = s.z; at.y = worldY(s.y, this.level(s.x, s.z)); fn(i, at, 1); });
  }
  private mid: Vec3 = { x: 0, y: 0, z: 0 };
  /** Only an animal: held it hangs there, and anything else sends it off. */
  feel(id: number, verb: number, force: number, seconds: number, slot: number): number {
    const s = this.st.sharks[id];
    if (!s || s.act === SHARK.GONE || s.act === SHARK.DEAD) return 0;
    if (verb === VERB.HOLD) this.held[id] = Math.max(this.held[id], seconds);
    else if (verb === VERB.BURN) this.strike(id, force * seconds * 0.3, 0, 0, slot);
    else this.begin(id, SHARK.FLEE);
    return 1;
  }
  strike(id: number, damage: number, _pushX: number, _pushZ: number, slot: number): void {
    const s = this.st.sharks[id], m = this.minds[id];
    if (!s || s.act === SHARK.GONE || s.act === SHARK.DEAD || !(damage > 0)) return;
    m.hp -= damage; s.hp = clamp(m.hp / SHARKS.health, 0, 1);
    if (m.hp <= 0) return this.begin(id, SHARK.DEAD);
    if (s.hp < ENOUGH) return this.begin(id, SHARK.FLEE);
    // A cut in the face ends the rush before the jaws close.
    if (s.act === SHARK.TURN || s.act === SHARK.RUSH) { s.yaw = wrapAngle(s.yaw + m.way * 0.9); this.begin(id, SHARK.PASS); }
    if (slot >= 0 && s.act === SHARK.CIRCLE) m.warn = Math.max(m.warn, m.age + 2);
  }
}

import {
  ACT, BLOWS, FRAME, GUARDS, GUARD_POSTS, GUARD_SHORE, LAIR, BODIES, MET, SWEEP, VERB, clamp, groundHeight, leap, wrapAngle,
  type Vec3,
} from '@dreadmates/shared';
import { land, type Blow } from './blows.ts';
import { Plights } from './plights.ts';
import { GuardSchema, type PlayerSchema, type VoyageState } from './schema.ts';
import { KIND, type Targets } from './targets.ts';

/** Steps of their movements kept, for `sweep` to look back on. */
const PAST = 32;
/** The gap they leave between themselves and somebody's middle, in metres. The skull reaches a hand's breadth past its own width, so less than this and it is all you see. */
const ROOM = 1.4;
/** Knocked back by a blow: never more than 10 cm a step, like everything that moves a player. */
const THROWN = { out: 5.2, up: 3 } as const;
/** Blows too heavy for one blade to turn. */
const HEAVY: ReadonlySet<number> = new Set([ACT.SMASH, ACT.POUNCE]);
/** Seconds longer it stands open when a blow of its own is met just in time. */
const REEL = 0.6;
/** Seconds it hunts without getting one blow in before it gives up, and looks about before going home. */
const GIVE_UP = 7, LOOK = 2.2;
/** One that cannot reach you folds up. Its shell and timbers then turn most of a shot, and it heals. */
const BRACED = 0.2, HEAL = 0.14;
/** How near another must be to be woken by the noise, and how long it takes them to hear it. */
const EARSHOT = 15, HEAR = 1.1;
/** Seconds after the hoard is gone before there is another, and everything is asleep beside it again. */
const AGAIN = 600;
/** Leave the island alone this long with the hoard still on it, and whatever you killed there is up again. */
const RISE = 60;

/** How much of what the heroes do to it each kind feels: a Skullback most of it, a Bellwarden little. */
const FEELS = [0.7, 0.25];

interface Mind { age: number; wary: number; heard: number; idle: number; gap: number; hp: number; /** Seconds more it stands open, its blow turned. */ reel: number; /** Crew already hit by this blow, as bits. */ hit: number; prey: number; grudge: Float32Array }

/** The guardians of the black island. The server alone moves them and decides what they hit. */
export class Guards implements Targets {
  readonly kind = KIND.GUARDS;
  /** What the heroes are doing to each of them, and who set it alight. */
  readonly plights = new Plights(GUARD_POSTS.length); private burner = new Int8Array(GUARD_POSTS.length);
  private st: VoyageState;
  private land: (p: PlayerSchema, b: Blow) => void;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  private minds: Mind[];
  private crew: (PlayerSchema | undefined)[] = new Array(BODIES).fill(undefined);
  private again = 0;
  private alone = 0;
  private quiet = false;

  /** `strike` takes a blow that has reached somebody. Without one it lands at once. */
  constructor(st: VoyageState, hurt: (p: PlayerSchema, by: number) => void, send: (type: string, m: unknown) => void = () => {}, random: () => number = Math.random, strike?: (p: PlayerSchema, b: Blow) => void) {
    this.st = st; this.land = strike ?? ((p, b) => { land(p, b, 0, hurt); }); this.send = send; this.random = random;
    this.minds = GUARD_POSTS.map(() => ({ age: 0, wary: 0, heard: 0, idle: 0, gap: 0, hp: 0, reel: 0, hit: 0, prey: -1, grudge: new Float32Array(BODIES) }));
    for (const g of GUARD_POSTS) { const s = new GuardSchema(); s.kind = g.kind; s.x = g.x; s.z = g.z; s.yaw = g.yaw; s.act = ACT.ASLEEP; s.hp = 1; s.plight = 0; st.guards.push(s); }
    this.revive();
  }

  /** All of them back at their posts, whole and asleep. */
  revive(): void {
    this.quiet = false; this.kept = 0; this.plights.clear();
    GUARD_POSTS.forEach((o, i) => {
      const g = this.st.guards[i], m = this.minds[i];
      g.x = o.x; g.z = o.z; g.yaw = o.yaw;
      m.hp = GUARDS[o.kind].health; g.hp = 1;
      m.wary = m.heard = 0; m.prey = -1; m.grudge.fill(0);
      this.begin(i, ACT.ASLEEP);
    });
  }
  /** Everything wakes: someone has laid hands on the hoard. */
  rouse(): void { this.st.guards.forEach((g, i) => { if (g.act <= ACT.STIRRING || g.act === ACT.HOMING) this.begin(i, ACT.WAKING); }); }
  get awake(): number { let n = 0; for (const g of this.st.guards) if (g.act !== ACT.ASLEEP && g.act !== ACT.STIRRING && g.act !== ACT.DEAD) n++; return n; }
  get alive(): number { let n = 0; for (const g of this.st.guards) if (g.act !== ACT.DEAD) n++; return n; }
  health(i: number): number { return this.minds[i].hp; }

  /**
   * Once a step, after everyone has moved. `hoard` says whether it still lies where it is guarded, and `lay` puts out a new one.
   * That happens long after the last was taken, and never while anyone is ashore to see it.
   */
  step(dt: number, hoard = true, exists = true, lay: () => boolean = () => false): void {
    this.crew.fill(undefined);
    let visitors = 0;
    for (const p of this.st.players.values()) {
      this.crew[p.slot] = p;
      if (Math.hypot(p.x - LAIR.x, p.z - LAIR.z) < LAIR.r + 60 && p.frame !== FRAME.SHIP) visitors++;
    }
    if (exists) this.again = AGAIN;
    else if ((this.again -= dt) <= 0 && !visitors && lay()) this.revive();
    this.alone = visitors ? 0 : this.alone + dt;
    if (hoard && this.alone > RISE && this.alive < this.minds.length) this.revive();
    if (this.held && !hoard) this.rouse();
    this.held = hoard;
    this.plights.step(dt);
    for (let i = 0; i < this.minds.length; i++) if (!this.suffer(i, dt)) this.think(i, dt);
    this.spread();
    this.remember();
  }
  private held = true;
  /** A row of posts somebody has put up to keep them out, and what is called when a heavy blow falls on it. */
  readonly wall: { x: number; z: number; r: number }[] = [];
  onWall: () => void = () => {};
  /** Everything that stands in their way. */
  private *posts(): Iterable<{ x: number; z: number; r: number }> { yield* LAIR.posts; yield* this.wall; }
  private behind(g: GuardSchema, q: Vec3): boolean { return this.wall.length > 0 && !this.clear(g.x, g.z, q.x, q.z, this.wall); }

  private begin(i: number, act: number): void {
    const g = this.st.guards[i], m = this.minds[i];
    g.act = act; m.age = 0; m.hit = 0; m.reel = 0;
    if (act === ACT.HUNTING) m.idle = 0;
    if (act === ACT.WAKING) {
      m.wary = 0;
      // The noise carries to those near by, a moment later.
      this.st.guards.forEach((o, k) => { if (k !== i && o.act <= ACT.STIRRING && !this.minds[k].heard && Math.hypot(o.x - g.x, o.z - g.z) < EARSHOT) this.minds[k].heard = HEAR + this.random() * 0.8; });
    }
  }
  /** Someone it can get at: on their feet, on dry land. */
  private prey(p: PlayerSchema | undefined): p is PlayerSchema {
    return !!p && p.frame === FRAME.LAND && this.st.hp[p.slot] > 0 && Math.hypot(p.x - LAIR.x, p.z - LAIR.z) < LAIR.r * 1.3 && groundHeight(p.x, p.z) > GUARD_SHORE;
  }
  /** The nearest, but one who has hurt it lately seems nearer than they are. */
  private choose(i: number): PlayerSchema | undefined {
    if (this.plights.on(i, VERB.BLIND)) { this.minds[i].prey = -1; return undefined; }
    const g = this.st.guards[i], m = this.minds[i];
    let best: PlayerSchema | undefined, least = Infinity;
    for (const p of this.crew) {
      if (!this.prey(p)) continue;
      const s = Math.hypot(p.x - g.x, p.z - g.z) - Math.min(9, m.grudge[p.slot] * 0.07) - (p.slot === m.prey ? 1.5 : 0);
      if (s < least) { least = s; best = p; }
    }
    m.prey = best ? best.slot : -1;
    return best;
  }

  /** What the heroes have laid on it. True if it is held fast, and does nothing else. */
  private suffer(i: number, dt: number): boolean {
    const g = this.st.guards[i], k = this.plights, bits = k.bits(i);
    if (g.plight !== bits) g.plight = bits;
    if (g.act === ACT.DEAD) return false;
    if (k.on(i, VERB.BURN)) this.strike(i, k.on(i, VERB.BURN) * dt, 0, 0, this.burner[i]);
    if (k.drift(i, g.x, g.z, this.drag, GUARDS[g.kind].body + 0.6)) this.shift(i, this.drag.x * dt, this.drag.z * dt);
    return k.on(i, VERB.HOLD) > 0;
  }
  private drag = { x: 0, z: 0 };
  each(fn: (id: number, at: Vec3, radius: number) => void, ago = 0): void {
    this.st.guards.forEach((g, i) => { const k = GUARDS[g.kind]; if (g.act === ACT.DEAD) return; const at = this.mid; [at.x, at.z] = this.was(i, ago); at.y = groundHeight(at.x, at.z) + k.high / 2; fn(i, at, k.r); });
  }
  private mid: Vec3 = { x: 0, y: 0, z: 0 };
  feel(id: number, verb: number, force: number, seconds: number, slot: number, from: Vec3): number {
    const g = this.st.guards[id];
    if (!g || g.act === ACT.DEAD) return 0;
    const share = FEELS[g.kind] ?? 1, moves = verb === VERB.PULL || verb === VERB.PUSH;
    this.plights.lay(id, verb, moves ? force * share : force, moves || verb === VERB.BURN ? seconds : seconds * share, from);
    if (verb === VERB.BURN) this.burner[id] = slot;
    if (g.act <= ACT.STIRRING) this.begin(id, ACT.WAKING);
    // Taken hold of in the middle of a blow, it must begin again.
    else if (verb === VERB.HOLD && BLOWS[g.act]) this.begin(id, ACT.HUNTING);
    return share;
  }

  private think(i: number, dt: number): void {
    const g = this.st.guards[i], m = this.minds[i], k = GUARDS[g.kind], post = GUARD_POSTS[i];
    if (g.act === ACT.DEAD) return;
    m.age += dt;
    m.gap = Math.max(0, m.gap - dt);
    for (let s = 0; s < BODIES; s++) m.grudge[s] *= 1 - dt * 0.12;
    const blow = BLOWS[g.act];
    if (blow) return this.swing(i, blow, dt);

    if (g.act === ACT.ASLEEP || g.act === ACT.STIRRING) {
      if (m.heard > 0 && (m.heard -= dt) <= 0) { m.heard = 0; return this.begin(i, ACT.WAKING); }
      let near = 0;
      for (const p of this.crew) if (this.prey(p)) {
        const far = Math.hypot(p.x - g.x, p.z - g.z);
        // Right beside it you have half the time, and standing still buys you nothing.
        if (far < k.notice) near = Math.max(near, 0.6 + 1.2 * (1 - far / k.notice));
      }
      m.wary = clamp(m.wary + (near ? near / k.patience : -0.35) * dt, 0, 1);
      if (m.wary >= 1) return this.begin(i, ACT.WAKING);
      const act = m.wary > 0.3 ? ACT.STIRRING : m.wary < 0.05 ? ACT.ASLEEP : g.act;
      if (act !== g.act) this.begin(i, act);
      return;
    }
    const p = this.choose(i);
    if (g.act === ACT.WAKING) {
      if (p && m.age > k.wake * 0.5) this.face(i, Math.atan2(p.x - g.x, p.z - g.z), dt * 0.5);
      if (m.age >= k.wake) { m.gap = 0.25; this.begin(i, ACT.HUNTING); }
      return;
    }
    if (g.act === ACT.HUNTING) {
      if (!p || (m.idle += dt) > GIVE_UP) return this.begin(i, ACT.SEARCHING);
      const dx = p.x - g.x, dz = p.z - g.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz), off = Math.abs(wrapAngle(to - g.yaw));
      if (m.gap <= 0 && off < 0.35) for (const act of k.blows) {
        const b = BLOWS[act];
        if (far < b.from || far > b.to || (b.from > 0 && !this.clear(g.x, g.z, p.x, p.z))) continue;
        return this.begin(i, act);
      }
      this.walk(i, to, far > k.body + ROOM + 0.1 ? k.speed : 0, dt);
      return;
    }
    // Lost them. Look about, then go home, healing.
    m.hp = Math.min(k.health, m.hp + k.health * HEAL * dt);
    g.hp = m.hp / k.health;
    const again = p && Math.hypot(p.x - g.x, p.z - g.z) < k.notice * (g.act === ACT.SEARCHING ? 1.6 : 1) && m.age > 0.6;
    if (again) return this.begin(i, ACT.HUNTING);
    if (g.act === ACT.SEARCHING) { if (m.age > LOOK) this.begin(i, ACT.HOMING); return; }
    const dx = post.x - g.x, dz = post.z - g.z, far = Math.hypot(dx, dz);
    if (far > 0.3) return this.walk(i, Math.atan2(dx, dz), Math.min(k.speed * 0.6, far * 3), dt);
    this.face(i, post.yaw, dt * 0.5);
    if (Math.abs(wrapAngle(post.yaw - g.yaw)) < 0.05 && m.hp >= k.health) { m.wary = 0; m.grudge.fill(0); this.begin(i, ACT.ASLEEP); }
  }

  /** One blow, from the first warning to standing open after it. */
  private swing(i: number, b: { wind: number; strike: number; rest: number; aim: number; hurt: number }, dt: number): void {
    const g = this.st.guards[i], m = this.minds[i], p = this.crew[m.prey], t = m.age - b.wind;
    // It follows you with its eyes until shortly before the blow. After that it is committed.
    if (t < -b.aim && this.prey(p)) this.face(i, Math.atan2(p.x - g.x, p.z - g.z), dt);
    if (t >= 0 && t < b.strike + dt) {
      const s = Math.min(1, t / b.strike);
      if (g.act === ACT.POUNCE) { const was = leap(Math.max(0, t - dt) / b.strike), by = (leap(s) - was) * SWEEP.pounce * (m.hit ? 0 : 1); this.shift(i, Math.sin(g.yaw) * by, Math.cos(g.yaw) * by); }
      for (const q of this.crew) {
        if (!q || m.hit >> q.slot & 1 || q.frame !== FRAME.LAND || this.st.hp[q.slot] <= 0 || !this.lands(g, s, q)) continue;
        m.hit |= 1 << q.slot;
        // The wall takes it, and a heavy one is felt in the wood.
        if (this.behind(g, q)) { if (HEAVY.has(g.act)) this.onWall(); continue; }
        m.idle = 0;
        const dx = q.x - g.x, dz = q.z - g.z, far = Math.hypot(dx, dz) || 1;
        this.land(q, { by: b.hurt, dx: -dx / far, dz: -dz / far, ...THROWN, heavy: HEAVY.has(g.act), met: (how) => { if (how === MET.CLEAN) m.reel = REEL; } });
      }
    }
    if (m.age < b.wind + b.strike + b.rest + m.reel) return;
    m.gap = 0.15 + this.random() * 0.4;
    const idle = m.idle;
    this.begin(i, ACT.HUNTING);
    // Blow after blow that hits nobody still counts as getting nowhere, only more slowly.
    m.idle = Math.max(0, idle - 2.5);
  }
  /** Does the blow reach someone, when it is `s` of the way through? */
  private lands(g: GuardSchema, s: number, q: Vec3): boolean {
    const dx = q.x - g.x, dz = q.z - g.z, sin = Math.sin(g.yaw), cos = Math.cos(g.yaw), out = dx * sin + dz * cos, off = dx * cos - dz * sin, up = q.y - groundHeight(g.x, g.z);
    if (up > 2.6 || up < -2.6) return false;
    if (g.act === ACT.SNAP) return Math.hypot(dx, dz) < SWEEP.snap && Math.abs(Math.atan2(off, out)) < SWEEP.snapArc;
    if (g.act === ACT.POUNCE) return Math.hypot(dx, dz) < SWEEP.pounceWide;
    if (g.act === ACT.SMASH) return Math.hypot(out - SWEEP.smashOut, off) < SWEEP.smashWide;
    return out > 0 && out < SWEEP.throwFar * Math.sin(s * Math.PI / 2) + 0.5 && Math.abs(off) < SWEEP.throwWide;
  }

  private face(i: number, to: number, dt: number): void {
    const g = this.st.guards[i], k = GUARDS[g.kind];
    g.yaw = wrapAngle(g.yaw + clamp(wrapAngle(to - g.yaw), -k.turn * dt, k.turn * dt));
  }
  /** Go that way, round whatever is in the road. */
  private walk(i: number, to: number, speed: number, dt: number): void {
    const g = this.st.guards[i], k = GUARDS[g.kind];
    let near = 3.2, bend = 0;
    if (speed > 0) for (const o of this.posts()) {
      const dx = o.x - g.x, dz = o.z - g.z, wide = o.r + k.body + 0.25, far = Math.hypot(dx, dz), gap = far - wide;
      if (gap > near) continue;
      const off = wrapAngle(to - Math.atan2(dx, dz)), clear = Math.asin(Math.min(1, wide / Math.max(far, 0.01)));
      if (Math.abs(off) < clear) { near = gap; bend = (off < 0 ? -1 : 1) * clear - off; }
    }
    to += bend;
    this.face(i, to, dt);
    // It must turn before it can run.
    const go = speed * clamp(1.25 - Math.abs(wrapAngle(to - g.yaw)), 0, 1) * dt;
    this.shift(i, Math.sin(g.yaw) * go, Math.cos(g.yaw) * go);
  }
  /** Move, but never into the sea or through anything standing. */
  private shift(i: number, dx: number, dz: number): void {
    const g = this.st.guards[i], k = GUARDS[g.kind], dry = (x: number, z: number) => groundHeight(x, z) > GUARD_SHORE + 0.2;
    let x = g.x + dx, z = g.z + dz;
    if (!dry(x, z)) { if (dry(x, g.z)) z = g.z; else if (dry(g.x, z)) x = g.x; else return; }
    for (const o of this.posts()) {
      const px = x - o.x, pz = z - o.z, lim = o.r + k.body, far = Math.hypot(px, pz);
      if (far < lim && far > 1e-6) { x += (px / far) * (lim - far); z += (pz / far) * (lim - far); }
    }
    g.x = x; g.z = z;
  }
  /** Where one stood `ago` steps back, so that a shot goes where the shooter saw it stand. */
  private was(i: number, ago: number): readonly [number, number] {
    const g = this.st.guards[i], n = Math.min(Math.round(ago), PAST - 1, this.kept - 1);
    if (!(n > 0)) return [g.x, g.z];
    const at = (((this.head - n + PAST) % PAST) * GUARD_POSTS.length + i) * 2;
    return [this.trail[at], this.trail[at + 1]];
  }
  private trail = new Float64Array(PAST * GUARD_POSTS.length * 2);
  private head = 0;
  private kept = 0;
  private remember(): void {
    this.head = (this.head + 1) % PAST; this.kept = Math.min(PAST, this.kept + 1);
    this.st.guards.forEach((g, i) => { const at = (this.head * GUARD_POSTS.length + i) * 2; this.trail[at] = g.x; this.trail[at + 1] = g.z; });
  }
  /** They do not stand in one another, nor so close to you that there is nothing to see but skull. It is they who give way. */
  private spread(): void {
    const all = this.st.guards;
    for (let a = 0; a < all.length; a++) {
      const g = all[a], lim = GUARDS[g.kind].body + ROOM;
      if (g.act < ACT.HUNTING || g.act === ACT.DEAD) continue;
      for (const p of this.crew) {
        if (!this.prey(p)) continue;
        const dx = g.x - p.x, dz = g.z - p.z, far = Math.hypot(dx, dz);
        if (far >= lim || far < 1e-6) continue;
        const by = Math.min(0.09, lim - far), x = g.x + dx / far * by, z = g.z + dz / far * by;
        // Not into a rock, though: with one at its back it stands its ground.
        if (!LAIR.posts.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + GUARDS[g.kind].body)) this.shift(a, x - g.x, z - g.z);
      }
    }
    for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
      const g = all[a], h = all[b];
      if (g.act < ACT.HUNTING || h.act < ACT.HUNTING || g.act === ACT.DEAD || h.act === ACT.DEAD) continue;
      const dx = h.x - g.x, dz = h.z - g.z, far = Math.hypot(dx, dz), lim = GUARDS[g.kind].body + GUARDS[h.kind].body;
      if (far >= lim || far < 1e-6) continue;
      const by = Math.min(0.05, (lim - far) / 2);
      this.shift(a, -dx / far * by, -dz / far * by); this.shift(b, dx / far * by, dz / far * by);
    }
  }
  /** Nothing solid between two points: they do not throw at rocks. */
  private clear(ax: number, az: number, bx: number, bz: number, posts: Iterable<{ x: number; z: number; r: number }> = this.posts()): boolean {
    const dx = bx - ax, dz = bz - az, dd = dx * dx + dz * dz || 1;
    for (const o of posts) {
      const t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / dd, 0, 1);
      if (Math.hypot(ax + dx * t - o.x, az + dz * t - o.z) < o.r - 0.05) return false;
    }
    return true;
  }

  // What a blade or a ball can do to them.

  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): { id: number; along: number } | undefined {
    let id = -1, along = Infinity;
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, a = dx * dx + dz * dz;
    for (let i = 0; i < this.minds.length; i++) {
      const g = this.st.guards[i], k = GUARDS[g.kind];
      if (g.act === ACT.DEAD) continue;
      const [gx, gz] = this.was(i, ago), fx = from.x - gx, fz = from.z - gz, r = k.r + radius, foot = groundHeight(gx, gz), low = foot + k.low - radius, high = foot + k.high * (g.act <= ACT.STIRRING ? 0.75 : 1) + radius;
      const b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r;
      let t0 = 0, t1 = 1;
      if (a < 1e-9) { if (c > 0) continue; }
      else { const q = b * b - a * c; if (q < 0) continue; const s = Math.sqrt(q); t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a); }
      if (Math.abs(dy) < 1e-9) { if (from.y < low || from.y > high) continue; }
      else { const p = (low - from.y) / dy, q = (high - from.y) / dy; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
      if (t0 > t1 || t0 >= along) continue;
      along = t0; id = i;
    }
    return id < 0 ? undefined : { id, along };
  }

  strike(id: number, damage: number, _pushX: number, _pushZ: number, slot: number): void {
    const g = this.st.guards[id], m = this.minds[id];
    if (!g || g.act === ACT.DEAD || !(damage > 0)) return;
    const k = GUARDS[g.kind], by = this.crew[slot], reachable = this.prey(by);
    // Shot at from the ship or the shallows, it folds up and waits for you to come ashore.
    m.hp -= damage * (reachable || g.act >= ACT.SNAP || g.act === ACT.HUNTING ? 1 : BRACED);
    g.hp = clamp(m.hp / k.health, 0, 1);
    if (slot >= 0 && slot < BODIES) m.grudge[slot] += damage;
    if (m.hp <= 0) {
      m.hp = 0; g.hp = 0;
      this.begin(id, ACT.DEAD);
      if (!this.alive && !this.quiet) { this.quiet = true; this.send('news', 'lair-quiet'); }
      return;
    }
    if (g.act <= ACT.STIRRING) this.begin(id, ACT.WAKING);
    else if (reachable && (g.act === ACT.SEARCHING || g.act === ACT.HOMING)) this.begin(id, ACT.HUNTING);
  }
}

import {
  ACT, BODIES, CHARM, FRAME, GUARD, GUARDS, GUARD_POSTS, HASTE, HERO, HP, LAIR, MET, PARTS, STATION, SWEEP, VERB, TUG, bearing, blowOf, carried, clamp, drag, footing, groundHeight, headAt, hidden, hitsHead, touches, within, wrapAngle,
  type Blow as Move, type Head, type Vec3,
} from '@dreadmates/shared';
import { land, type Blow } from './blows.ts';
import { Plights } from './plights.ts';
import { doll, isDoll, type Doll, type Mark, type Ruses } from './ruses.ts';
import { GuardSchema, type PlayerSchema, type VoyageState } from './schema.ts';
import { KIND, type Hit, type Targets } from './targets.ts';

/** Steps of their movements kept, for `sweep` to look back on. */
const PAST = 32, KEPT = 9;
/** The gap they leave between themselves and somebody's middle, in metres. The skull reaches a hand's breadth past its own width, so less than this and it is all you see. */
const ROOM = 1.4;
/** Knocked back by a blow: never more than 10 cm a step, like everything that moves a player. */
const THROWN = { out: 5.2, up: 3 } as const;
/** Seconds longer it stands open when a blow of its own is met just in time. */
const REEL = 0.55;
/** The bit in `hit` for whatever it takes for one of us. */
const DOLL = 30;
/** Seconds it hunts without being able to try one blow before it gives up, and looks about before going home. */
const GIVE_UP = 6, LOOK = 1.6;
/** From where it cannot get at you, its shell and timbers turn most of a shot. Nobody left to fight, it folds up for so long after the last one, and heals this share of itself a second. */
const BRACED = 0.12, FOLDED = 4, HEAL = 0.17;
/** Seconds for one of the pair to be on its feet after the other. */
const HEAR = 0.35;
/** Seconds after the hoard is gone before there is another, and everything is asleep beside it again. */
const AGAIN = 600;
/** Leave the island alone this long with the hoard still on it, and whatever you killed there is up again. With its master still standing that takes no time to speak of. */
const RISE = 60, RALLY = 20;
/** How much more there is of them for each one more who comes, and how much a mate counts for. */
const CROWD = { each: [0.5, 0.58], mate: 0.75 } as const;
/** How much harder each blow lands for each one more than two who comes. But no single blow ever fells somebody who is whole. */
const FURY = 0.47, WORST = 90;
/** How much of itself one of the pair has when his bell brings it back. */
const RISEN = 0.6;
/** What each of us who falls gives him back. And how much shorter his rests are for each one more he has to deal with: he is busier, not stronger. */
const FEAST = 0.07, BUSY = 0.18;
/** What gets through from the front of him to the one he faces; what his weak place adds, and a ball in the head there on top of that; and what is left of a blow while he changes. */
const SOAK = { front: 0.5, open: 1.6, head: 1.7, turning: 0.1 } as const;
/**
 * Opening him. Hurt adds up, and fades by `fade` a second. From somebody else than the last one, within `together` seconds, it counts for `other` times as much, and from the same one
 * again hardly at all. At `breaks` he goes down for `down` seconds, and cannot be put down again for `firm` seconds. In a rampage he is easier to stop.
 */
const POISE = { breaks: 420, fade: 26, together: 2.2, other: 1.5, same: 0.5, rampage: 1.7, down: 3.4, firm: 15 } as const;
/** Seconds before he tries each of these again, and the first part of the fight he does them in. */
const RARE: Record<number, { cool: number; part: number }> = {
  [ACT.RAMPAGE]: { cool: 17, part: 0 }, [ACT.WHIRL]: { cool: 24, part: 1 }, [ACT.LEAP]: { cool: 7, part: 1 }, [ACT.PULL]: { cool: 10, part: 0 }, [ACT.RING]: { cool: 9, part: 2 }, [ACT.THROW]: { cool: 3, part: 0 },
  [ACT.RUSH]: { cool: 3.5, part: 0 }, [ACT.FEINT]: { cool: 6, part: 0 }, [ACT.BALK]: { cool: 5, part: 0 },
};
/** How often one blow leads straight into another, and how many may follow, by part. */
const CHAINS = [{ odds: 0.6, most: 2 }, { odds: 0.75, most: 2 }, { odds: 0.85, most: 3 }] as const;
const FOLLOW: Record<number, number[]> = {
  [ACT.SMASH]: [ACT.REAP, ACT.SMASH], [ACT.REAP]: [ACT.SMASH, ACT.REAP], [ACT.RUSH]: [ACT.REAP, ACT.SMASH], [ACT.THROW]: [ACT.RUSH], [ACT.LEAP]: [ACT.REAP, ACT.RING, ACT.SMASH], [ACT.RING]: [ACT.RUSH, ACT.LEAP],
  [ACT.SNAP]: [ACT.SNAP, ACT.RAKE, ACT.BALK], [ACT.RAKE]: [ACT.SNAP], [ACT.POUNCE]: [ACT.SNAP, ACT.RAKE],
};
/** Seconds between a blow and the warning of the one that follows from it. */
const LINK = 0.14;
/** How much of what the heroes do each kind feels. The great one is held for a moment at most, and then not again for a while. */
const FEELS = [0.7, 0.25], HELD = { most: 1, again: 12 } as const, DAZED = 0.15;
/** From how far off something made to look like one of us is taken for one. */
const FOOLED = 16;

interface Mind {
  /** Seconds before he can be held again, what he takes for one of us, and in which parts he has already been fooled, as bits. */ loose: number; doll: Doll | undefined; duped: number;
  age: number; wary: number; heard: number; idle: number; gap: number; hp: number;
  /** Seconds more it stands open, its blow turned. */ reel: number;
  /** What this swing has met already, as bits, which swing it is, and how far into its strike it stands, or -1. */ hit: number; swing: number; struck: number;
  prey: number; /** Seconds on the same one. */ fixed: number; grudge: Float32Array;
  poise: number; by: number; when: number; firm: number;
  /** Blows that may still follow from this one, and seconds before each may be tried again. */
  chain: number; cool: Float32Array;
  stuck: number; lost: number; shot: number; /** Whom the chain has, and how much hurt has been done to loose it. */ caught: number; tugged: number;
}
export interface Felled { t: number; slot: number; act: number; kind: number }

/** The guardians of the black island. The server alone moves them and decides what they hit. */
export class Guards implements Targets {
  readonly kind = KIND.GUARDS | KIND.BEASTS;
  /** What the heroes are doing to each of them, and who set it alight. */
  readonly plights = new Plights(GUARD_POSTS.length); private burner = new Int8Array(GUARD_POSTS.length);
  /** Each of them as something another of them can go for, which of the others it is at odds with, or -1, whether a heart had it a step ago, and whose that was. */
  private likes: Doll[] = GUARD_POSTS.map(() => doll({ frame: FRAME.LAND, x: 0, y: 0, z: 0, girth: 1, tall: 1.7, draws: 1, hit: () => {} }));
  private odds = GUARD_POSTS.map(() => -1); private smitten = GUARD_POSTS.map(() => false); private charmer = new Int8Array(GUARD_POSTS.length);
  /** Told how much harm a charmed one has done. */
  harmed: (slot: number, damage: number) => void = () => {};
  /** What the crew have put up to be taken for one of them, and who goes unseen. */
  ruses: Ruses | undefined;
  /** A row of posts somebody has put up to keep them out, and what is called when a heavy blow falls on it. */
  readonly wall: { x: number; z: number; r: number }[] = [];
  onWall: () => void = () => {};
  private st: VoyageState;
  private land: (p: PlayerSchema, b: Blow, ago: number) => void;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  private minds: Mind[];
  private crew: (PlayerSchema | undefined)[] = new Array(BODIES).fill(undefined);
  private again = 0;
  private alone = 0;
  private quiet = false;
  private now = 0;
  /** Everyone who has come to this fight, by slot: what each counts for. They are not forgotten until it is over. */
  private came = new Float32Array(BODIES);
  private crowd = 1;
  /** When each of the pair last began a blow: never both in one breath. */
  private paired = -9;
  /** The last blow to reach each of us, and whether they were on their feet. */
  private last = Array.from({ length: BODIES }, () => ({ act: 0, kind: 0, t: -9, up: true }));
  private crown: Head = { y: 0, out: 0, r: 0, trunk: 0, neck: 0 };

  /** `strike` takes a blow that has reached somebody, and how many steps ago it was struck, as they saw it. Without one it lands at once. */
  constructor(st: VoyageState, hurt: (p: PlayerSchema, by: number) => void, send: (type: string, m: unknown) => void = () => {}, random: () => number = Math.random, strike?: (p: PlayerSchema, b: Blow, ago: number) => void) {
    this.st = st; this.send = send; this.random = random;
    this.land = strike ?? ((p, b) => { if (b.still?.() !== false) land(p, b, 0, hurt); });
    this.minds = GUARD_POSTS.map(() => ({ age: 0, wary: 0, heard: 0, idle: 0, gap: 0, hp: 0, reel: 0, hit: 0, swing: 0, struck: -1, prey: -1, fixed: 0, grudge: new Float32Array(BODIES), poise: 0, by: -1, when: -9, firm: 0, chain: 0, cool: new Float32Array(32), stuck: 0, lost: 0, loose: 0, doll: undefined, duped: 0, shot: -99, caught: -1, tugged: 0 }));
    for (const g of GUARD_POSTS) { const s = new GuardSchema(); Object.assign(s, { kind: g.kind, x: g.x, z: g.z, yaw: g.yaw, act: ACT.ASLEEP, hp: 1, nth: 0, part: 0, hold: 0, out: 0, wind: 0, plight: 0 }); st.guards.push(s); }
    this.revive();
  }

  /** All of them back at their posts, whole and asleep. */
  revive(): void {
    this.quiet = false; this.kept = 0; this.met.fill(-1); this.came.fill(0); this.crowd = 1; this.plights.clear(); this.odds.fill(-1); this.smitten.fill(false);
    GUARD_POSTS.forEach((o, i) => {
      const g = this.st.guards[i];
      g.x = o.x; g.z = o.z; g.yaw = o.yaw;
      this.whole(i);
      this.begin(i, ACT.ASLEEP);
    });
  }
  private whole(i: number): void {
    const g = this.st.guards[i], m = this.minds[i];
    m.hp = GUARDS[g.kind].health; g.hp = 1; g.part = 0;
    m.wary = m.heard = m.poise = m.firm = m.chain = m.loose = m.duped = 0; m.prey = -1; m.doll = undefined; m.grudge.fill(0); m.cool.fill(0);
    // He does not open with the worst he has.
    m.cool[ACT.RAMPAGE] = 9; m.cool[ACT.PULL] = 5;
  }
  /** Everything wakes: someone has laid hands on the hoard. */
  rouse(): void { this.st.guards.forEach((g, i) => { if (g.act <= ACT.STIRRING || g.act === ACT.HOMING || g.act === ACT.COVER) this.begin(i, ACT.WAKING); }); }
  /** For tests and pictures: the great one alone, or guardian `who`, `far` metres off and facing this one, begins this blow. */
  demand(p: PlayerSchema, o: { act?: number; part?: number; far?: number; who?: number }): void {
    const i = GUARD_POSTS[Number(o.who)] ? Number(o.who) : this.master, g = this.st.guards[i], m = this.minds[i], post = GUARD_POSTS[i], far = Number(o.far) || 3, act = Number(o.act);
    if (!blowOf(act)) return;
    this.st.guards.forEach((o, k) => { if (k !== i && o.act !== ACT.DEAD) this.begin(k, ACT.DEAD); });
    this.whole(i); g.part = clamp(Math.floor(Number(o.part) || 0), 0, 2); g.x = post.x; g.z = post.z; g.yaw = post.yaw;
    p.x = g.x + Math.sin(g.yaw) * far; p.z = g.z + Math.cos(g.yaw) * far; p.y = groundHeight(p.x, p.z); p.frame = FRAME.LAND; p.vx = p.vy = p.vz = 0; p.grounded = true; this.st.hp[p.slot] = HP.full; if (p.station === STATION.DOWN) p.station = STATION.NONE;
    m.prey = p.slot; m.cool.fill(30); this.launch(i, act, p, 0); m.chain = 0;
  }
  get awake(): number { let n = 0; for (const g of this.st.guards) if (g.act !== ACT.ASLEEP && g.act !== ACT.STIRRING && g.act !== ACT.DEAD) n++; return n; }
  get alive(): number { let n = 0; for (const g of this.st.guards) if (g.act !== ACT.DEAD) n++; return n; }
  health(i: number): number { return this.minds[i].hp; }
  /** Is it up and after somebody? */
  hunting(i: number): boolean { const { act } = this.st.guards[i]; return act >= ACT.HUNTING && act !== ACT.DEAD; }
  /** Has nobody been near them for a while, so that they can put things back as they were? */
  get settled(): boolean { return this.alone > 6 && this.awake === 0 && this.alive > 0; }

  /**
   * Once a step, after everyone has moved. `hoard` says whether it still lies where it is guarded, and `lay` puts out a new one.
   * That happens long after the last was taken, and never while anyone is ashore to see it.
   */
  step(dt: number, hoard = true, exists = true, lay: () => boolean = () => false): void {
    this.now += dt;
    this.crew.fill(undefined);
    let visitors = 0, ashore = 0;
    for (const p of this.st.players.values()) {
      this.crew[p.slot] = p;
      if (p.frame !== FRAME.SHIP && Math.hypot(p.x - LAIR.x, p.z - LAIR.z) < LAIR.r + 60) visitors++;
      if (this.prey(p, GUARD.SKULLBACK)) { ashore++; if (this.awake && !this.came[p.slot]) { this.came[p.slot] = p.bot ? CROWD.mate : 1; this.crowd = Math.max(1, this.came.reduce((a, v) => a + v, 0)); } }
    }
    this.fell();
    if (exists) this.again = AGAIN;
    else if ((this.again -= dt) <= 0 && !visitors && lay()) this.revive();
    this.alone = ashore ? 0 : this.alone + dt;
    // Kill one of the pair, go off to rest and come back: it is up again.
    if (hoard && this.alive < this.minds.length && this.alone > (this.alive ? RALLY : RISE)) this.revive();
    if (this.held && !hoard) this.rouse();
    this.held = hoard;
    this.plights.step(dt); this.quarrel();
    for (let i = 0; i < this.minds.length; i++) { if (!this.suffer(i, dt)) this.think(i, dt); this.slide(i); }
    this.spread();
    this.remember();
    for (const q of this.crew) if (q) this.judge(q);
  }
  private held = true;

  /** What the heroes have laid on it. True if it is held fast, and does nothing else. */
  private suffer(i: number, dt: number): boolean {
    const g = this.st.guards[i], k = this.plights, bits = k.bits(i);
    if (g.plight !== bits) g.plight = bits;
    if (this.minds[i].loose > 0) this.minds[i].loose -= dt;
    if (g.act === ACT.DEAD) return false;
    if (k.on(i, VERB.BURN)) this.strike(i, k.on(i, VERB.BURN) * dt, 0, 0, this.burner[i]);
    if (k.drift(i, g.x, g.z, this.pulled, GUARDS[g.kind].body + 0.6)) this.shift(i, this.pulled.x * dt, this.pulled.z * dt);
    // With none of its own to go for, a charmed one stands and gapes.
    return k.on(i, VERB.HOLD) > 0 || this.smitten[i] && this.odds[i] < 0;
  }
  /** Who of them is at odds with whom: a charmed one with the nearest of the others, and that one with it. Their master is not woken for it, and is not charmed himself. */
  private quarrel(): void {
    const { guards } = this.st;
    guards.forEach((g, i) => {
      const on = g.act !== ACT.DEAD && i !== this.master && this.plights.on(i, VERB.CHARM) > 0, before = this.smitten[i];
      this.smitten[i] = on; this.odds[i] = -1;
      if (before !== on && g.act > ACT.STIRRING && g.act !== ACT.DEAD) { this.minds[i].doll = undefined; this.minds[i].prey = -1; this.begin(i, ACT.HUNTING); }
      if (!on) return;
      let near = Infinity;
      guards.forEach((o, k) => { const far = Math.hypot(o.x - g.x, o.z - g.z); if (k !== i && o.act !== ACT.DEAD && (k !== this.master || o.act >= ACT.HUNTING) && far < near) { near = far; this.odds[i] = k; } });
    });
    this.smitten.forEach((on, i) => { const k = this.odds[i]; if (on && k >= 0 && !this.smitten[k]) this.odds[k] = i; });
  }
  /** The one it is at odds with, for it to go for: where its near side is, for they are too broad to get at each other's middle. */
  private rival(i: number): Doll | undefined {
    const k = this.odds[i];
    if (k < 0) return undefined;
    const g = this.st.guards[i], o = this.st.guards[k], d = this.likes[k], far = Math.hypot(o.x - g.x, o.z - g.z) || 1, back = Math.min(far * 0.5, GUARDS[o.kind].body * 0.8);
    d.x = o.x + (g.x - o.x) / far * back; d.z = o.z + (g.z - o.z) / far * back; d.y = footing(o.kind, o.x, o.z);
    return d;
  }
  private pulled = { x: 0, z: 0 };
  each(fn: (id: number, at: Vec3, radius: number) => void, ago = 0): void {
    this.st.guards.forEach((g, i) => { const k = GUARDS[g.kind]; if (g.act === ACT.DEAD) return; const at = this.mid; [at.x, at.z] = this.was(i, ago); at.y = footing(g.kind, at.x, at.z) + k.high / 2; fn(i, at, k.r); });
  }
  private mid: Vec3 = { x: 0, y: 0, z: 0 };
  feel(id: number, verb: number, force: number, seconds: number, slot: number, from: Vec3): number {
    const g = this.st.guards[id], m = this.minds[id];
    if (!g || g.act === ACT.DEAD) return 0;
    const big = g.kind === GUARD.BELLWARDEN, share = big && (verb === VERB.BLIND || verb === VERB.PUSH) ? DAZED : FEELS[g.kind], moves = verb === VERB.PULL || verb === VERB.PUSH;
    // Nobody turns his head for more than a moment.
    if (big && verb === VERB.CHARM) return this.feel(id, VERB.HOLD, 1, seconds, slot, from);
    if (verb === VERB.CHARM) this.charmer[id] = slot;
    let time = moves || verb === VERB.BURN ? seconds : seconds * share;
    if (big && verb === VERB.HOLD) {
      // Nothing stops his great moves, or holds him twice running.
      if (m.loose > 0 || blowOf(g.act)?.open || blowOf(g.act)?.crush || g.act === ACT.WHIRL) return 0;
      time = Math.min(time, HELD.most); m.loose = HELD.again;
    }
    this.plights.lay(id, verb, moves ? force * share : force, time, from);
    if (verb === VERB.BURN) this.burner[id] = slot;
    if (g.act <= ACT.STIRRING) this.begin(id, ACT.WAKING);
    // Taken hold of in the middle of a blow, it must begin again.
    else if (verb === VERB.HOLD && blowOf(g.act)) this.begin(id, ACT.HUNTING);
    // What it really felt of it: whoever holds him shows it for just so long.
    return verb === VERB.HOLD && seconds > 0 ? time / seconds : share;
  }
  /** Everything that stands in their way. */
  private *posts(): Iterable<{ x: number; z: number; r: number }> { yield* LAIR.posts; yield* this.wall; }
  /** Does the wall stand between a blow from here and this one? */
  private behind(x: number, z: number, q: { x: number; z: number }): boolean { return this.wall.length > 0 && hidden(x, z, q.x, q.z, 0.05, this.wall); }

  /** Say what felled each of us. */
  private fell(): void {
    for (let s = 0; s < BODIES; s++) {
      const up = (this.st.hp[s] ?? HP.full) > 0, l = this.last[s];
      if (l.up && !up) this.feast();
      if (l.up && !up && this.now - l.t < 1) this.send('felled', { t: this.st.t, slot: s, act: l.act, kind: l.kind } satisfies Felled);
      l.up = up;
    }
  }

  /** Each one who falls to them puts heart into him: he mends a little, though never back into the part before. */
  private feast(): void {
    const i = this.master, g = this.st.guards[i], m = this.minds[i], k = GUARDS[g.kind];
    if (g.act < ACT.HUNTING || g.act === ACT.DEAD) return;
    m.hp = Math.min(m.hp + k.health * FEAST, k.health * (g.part ? PARTS[g.part - 1] : 1)); g.hp = m.hp / k.health;
  }

  private begin(i: number, act: number, hold = 0): void {
    const g = this.st.guards[i], m = this.minds[i], b = blowOf(act, g.part), was = g.act;
    if (g.act !== act || b) g.nth = (g.nth + 1) & 255;
    g.act = act; g.hold = Math.round(hold * 100); if (g.wind) g.wind = 0;
    m.age = 0; m.hit = 0; m.swing = 0; m.struck = -1; m.reel = 0; m.caught = -1; m.lost = 0; m.stuck = 0;
    if (act === ACT.HUNTING && !blowOf(was, g.part)) m.idle = 0;
    if (b) { m.idle = 0; if (RARE[act]) m.cool[act] = RARE[act].cool; if (g.kind === GUARD.SKULLBACK) this.paired = this.now; }
    if (act === ACT.WAKING) {
      m.wary = 0;
      // The pair wake as one. Their master sleeps on until one of them is in trouble.
      this.st.guards.forEach((o, k) => { if (k !== i && o.kind === GUARD.SKULLBACK && o.act <= ACT.STIRRING && !this.minds[k].heard) this.minds[k].heard = HEAR + this.random() * 0.4; });
    }
    if (act === ACT.DEAD || (g.kind === GUARD.SKULLBACK && b && m.hp < GUARDS[g.kind].health / 2)) this.call();
  }
  private get busy(): number { return Math.max(0.5, 1 - BUSY * (this.crowd - 1)); }
  /** He tolls his bell, and the dead answer it: once there are three of us. */
  private toll(): void {
    if (this.crowd < 2.5) return;
    this.st.guards.forEach((g, i) => {
      if (g.kind !== GUARD.SKULLBACK || g.act !== ACT.DEAD) return;
      this.whole(i); this.minds[i].hp *= RISEN; g.hp = RISEN;
      this.begin(i, ACT.WAKING);
    });
  }
  private call(): void { this.st.guards.forEach((o, k) => { if (o.act <= ACT.STIRRING && !this.minds[k].heard) this.minds[k].heard = HEAR; }); }

  /** Someone it can get at: on their feet, ashore, wading or swimming near the beach. */
  private prey(p: PlayerSchema | undefined, kind: number): p is PlayerSchema { return !!p && this.st.hp[p.slot] > 0 && within(kind, p); }
  /** Whom, or what, it is after, while it is still there to be got at. */
  private quarry(i: number): Mark | undefined {
    const m = this.minds[i], p = this.crew[m.prey], { kind } = this.st.guards[i];
    return m.doll ? (m.doll === this.rival(i) || this.ruses?.dolls.includes(m.doll) ? m.doll : undefined) : this.prey(p, kind) ? p : undefined;
  }
  private get master(): number { return GUARD_POSTS.findIndex((g) => g.kind === GUARD.BELLWARDEN); }
  /** Is its weak place showing? */
  private bare(i: number): boolean {
    const g = this.st.guards[i], b = blowOf(g.act, g.part);
    return g.act === ACT.REELING || (!!b?.open && this.minds[i].age > b.wind + g.hold / 100 + b.strike + 0.1);
  }
  /**
   * The nearest, but one who has hurt it lately seems nearer than they are. The great one tires of anybody after a while and turns on the next.
   * While he is down, the pair go for whoever stands over him.
   */
  private choose(i: number, dt: number): Mark | undefined {
    if (this.plights.on(i, VERB.BLIND)) { this.minds[i].prey = -1; this.minds[i].doll = undefined; return undefined; }
    const other = this.rival(i);
    if (other) { this.minds[i].prey = -1; return this.minds[i].doll = other; }
    const g = this.st.guards[i], m = this.minds[i], w = this.st.guards[this.master], down = i !== this.master && w.act !== ACT.DEAD && this.bare(this.master);
    let best: PlayerSchema | undefined, least = Infinity;
    for (const p of this.crew) {
      // The great one is not taken in by somebody slipping away.
      if (!this.prey(p, g.kind) || (i !== this.master && this.ruses?.unseen(p.slot))) continue;
      const mine = p.slot === m.prey, s = Math.hypot(p.x - g.x, p.z - g.z) - Math.min(9, m.grudge[p.slot] * 0.05) + (mine ? (m.fixed < 8 ? -2.5 : 7) : 0) + (p.frame === FRAME.WATER ? 5 : 0) - (down && Math.hypot(p.x - w.x, p.z - w.z) < 5 ? 9 : 0);
      if (s < least) { least = s; best = p; }
    }
    m.fixed = best && best.slot === m.prey ? m.fixed + dt : 0;
    m.prey = best ? best.slot : -1;
    m.doll = undefined;
    // A likeness fools the pair for as long as it stands, and their master for one blow in each part.
    if (this.ruses && !(i === this.master && m.duped >> g.part & 1)) for (const d of this.ruses.dolls) {
      const far = Math.hypot(d.x - g.x, d.z - g.z);
      if (d.frame === FRAME.LAND && !(d.thing && i === this.master) && far < FOOLED && far * d.draws < Math.max(least, 4)) { m.doll = d; m.prey = -1; return d; }
    }
    return best;
  }

  private think(i: number, dt: number): void {
    const g = this.st.guards[i], m = this.minds[i], k = GUARDS[g.kind], post = GUARD_POSTS[i];
    if (g.act === ACT.DEAD) return;
    m.age += dt; m.struck = -1;
    m.gap = Math.max(0, m.gap - dt); m.firm = Math.max(0, m.firm - dt); m.poise = Math.max(0, m.poise - POISE.fade * dt);
    for (let s = 0; s < BODIES; s++) m.grudge[s] *= 1 - dt * 0.12;
    for (let s = 0; s < m.cool.length; s++) if (m.cool[s] > 0) m.cool[s] -= dt / this.busy;
    const blow = blowOf(g.act, g.part);
    if (blow) return this.swing(i, blow, dt);
    if (g.act === ACT.REELING) { if (m.age > POISE.down) { m.gap = 0; this.begin(i, ACT.HUNTING); } return; }

    if (g.act === ACT.ASLEEP || g.act === ACT.STIRRING) {
      if (m.heard > 0 && (m.heard -= dt) <= 0) { m.heard = 0; return this.begin(i, ACT.WAKING); }
      let near = 0;
      for (const p of this.crew) if (this.prey(p, g.kind)) {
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
    const p = this.choose(i, dt);
    if (g.act === ACT.WAKING) {
      if (p && m.age > k.wake * 0.5) this.face(i, Math.atan2(p.x - g.x, p.z - g.z), dt * 0.5);
      if (m.age >= k.wake) { m.gap = 0.15; this.begin(i, ACT.HUNTING); }
      return;
    }
    if (g.act === ACT.HUNTING) return this.hunt(i, p, dt);
    // Lost them, or shot at from where it cannot go. It heals.
    m.hp = Math.min(k.health, m.hp + k.health * HEAL * dt);
    g.hp = m.hp / k.health;
    while (g.part > 0 && g.hp > PARTS[g.part - 1] + 0.05) g.part--;
    if (g.act === ACT.COVER) {
      if (p) return this.begin(i, ACT.HUNTING);
      if (this.now - m.shot > FOLDED) this.begin(i, ACT.HOMING);
      return;
    }
    if (p && Math.hypot(p.x - g.x, p.z - g.z) < k.notice * (g.act === ACT.SEARCHING ? 1.8 : 1.2) && m.age > 0.5) return this.begin(i, ACT.HUNTING);
    if (g.act === ACT.SEARCHING) { if (m.age > LOOK) this.begin(i, ACT.HOMING); return; }
    const dx = post.x - g.x, dz = post.z - g.z, far = Math.hypot(dx, dz);
    if (far > 0.3) return this.walk(i, Math.atan2(dx, dz), Math.min(k.speed * 0.8, far * 3), dt);
    this.face(i, post.yaw, dt * 0.5);
    if (Math.abs(wrapAngle(post.yaw - g.yaw)) < 0.05 && m.hp >= k.health) {
      this.whole(i); this.begin(i, ACT.ASLEEP);
      if (this.awake === 0) { this.came.fill(0); this.crowd = 1; }
    }
  }

  /** On its feet and after somebody: strike if there is a blow for where they are, or else close in. */
  private hunt(i: number, p: Mark | undefined, dt: number): void {
    const g = this.st.guards[i], m = this.minds[i], k = GUARDS[g.kind];
    // Blind, it stands and feels about.
    if (!p && this.plights.on(i, VERB.BLIND)) return;
    if (!p || (m.idle += dt) > GIVE_UP) return this.begin(i, ACT.SEARCHING);
    const dx = p.x - g.x, dz = p.z - g.z, far = Math.hypot(dx, dz), to = Math.atan2(dx, dz), off = Math.abs(wrapAngle(to - g.yaw));
    const act = m.gap <= 0 ? this.pick(i, p, far, off) : 0;
    if (act) { m.chain = this.random() < CHAINS[g.part].odds / this.busy ? 1 + Math.floor(this.random() * CHAINS[g.part].most) : 0; return this.launch(i, act, p); }
    let speed = far > k.body + ROOM + 0.1 ? k.speed * HASTE[g.part] : 0, way = to;
    if (g.kind === GUARD.SKULLBACK) {
      // One in front, and the other round behind.
      const o = this.partner(i);
      if (o && this.minds[o - 1].prey === m.prey) {
        const q = this.st.guards[o - 1], qx = p.x - q.x, qz = p.z - q.z, near = Math.hypot(qx, qz) || 1;
        if (near < far - 0.3 || (Math.abs(near - far) <= 0.3 && o - 1 < i)) {
          const x = p.x + qx / near * 3.6, z = p.z + qz / near * 3.6, away = Math.hypot(x - g.x, z - g.z);
          if (away > 1.4) {
            way = Math.atan2(x - g.x, z - g.z); speed = k.speed;
            // Round them, not through them.
            if (far < 4 && Math.abs(wrapAngle(way - to)) < 0.9) way = to + (wrapAngle(way - to) < 0 ? -1.1 : 1.1);
          }
        }
      }
    }
    const x = g.x, z = g.z;
    this.walk(i, way, speed, dt);
    m.stuck = speed > 0 && Math.hypot(g.x - x, g.z - z) < speed * dt * 0.3 ? m.stuck + dt : Math.max(0, m.stuck - dt);
  }
  /** The other of the pair, if it is up: its number plus one. */
  private partner(i: number): number { return this.st.guards.findIndex((o, k) => k !== i && o.kind === GUARD.SKULLBACK && o.act >= ACT.HUNTING && o.act !== ACT.DEAD && o.act !== ACT.SEARCHING && o.act !== ACT.HOMING && o.act !== ACT.COVER) + 1; }

  /** Which blow, if any, for somebody this far off. Weighed by what they are doing: backing away, going round, crowding in. */
  private pick(i: number, p: Mark, far: number, off: number): number {
    const g = this.st.guards[i], m = this.minds[i], n = Math.max(far, 0.1), ux = (p.x - g.x) / n, uz = (p.z - g.z) / n;
    const vx = isDoll(p) ? 0 : p.vx, vz = isDoll(p) ? 0 : p.vz, back = vx * ux + vz * uz, round = Math.abs(vx * uz - vz * ux), clear = !hidden(g.x, g.z, p.x, p.z, -0.2), wet = groundHeight(p.x, p.z) < -0.9;
    let total = 0, best = 0;
    const offer = (act: number, weight: number): void => {
      const b = blowOf(act, g.part)!;
      if (weight <= 0 || far < b.from || far > b.to || m.cool[act] > 0) return;
      if ((total += weight) * this.random() < weight) best = act;
    };
    if (g.kind === GUARD.SKULLBACK) {
      if (this.now - this.paired < 0.32) return 0;
      offer(ACT.RAKE, 1 + round * 0.5 + (off > 0.8 ? 3 : 0));
      if (off < 0.4) { offer(ACT.SNAP, 3); offer(ACT.BALK, 1.2); if (clear || m.stuck > 0.5) offer(ACT.POUNCE, 2 + (back > 1.5 ? 2 : 0)); }
      return best;
    }
    let close = 0;
    for (const q of this.crew) if (this.prey(q, g.kind) && Math.hypot(q.x - g.x, q.z - g.z) < SWEEP.reap) close++;
    // Whoever is at his back or his side is not safe there.
    offer(ACT.REAP, (off > 0.7 ? 4 : 1.2) + round * 0.5 + (close > 1 ? 2.5 : 0));
    if (off > 0.4) return best;
    offer(ACT.SMASH, 3); offer(ACT.FEINT, 1.2);
    const rare = (act: number, weight: number) => { if (g.part >= RARE[act].part) offer(act, weight); };
    rare(ACT.RAMPAGE, 4); rare(ACT.WHIRL, 6); rare(ACT.RING, 2.5);
    // Behind a rock is no place to stay: he comes over it.
    if (!wet) { if (!clear || m.stuck > 0.4) { m.cool[ACT.LEAP] = Math.min(m.cool[ACT.LEAP], 1.5); offer(ACT.LEAP, 6); } else rare(ACT.LEAP, 2.2); }
    if (clear) { offer(ACT.THROW, wet ? 5 : 2); offer(ACT.PULL, (wet ? 6 : 1.2) + (back > 1.5 ? 1.5 : 0)); if (!wet) offer(ACT.RUSH, 2 + (back > 1.5 ? 3 : 0)); }
    return best;
  }
  /** Begin a blow. Now and then it hangs a little longer than the last, so that nobody can dodge by counting. */
  private launch(i: number, act: number, p: Mark | undefined, hold = this.random() < 0.4 ? 0.12 + this.random() * (0.14 + this.st.guards[i].part * 0.07) : 0): void {
    this.begin(i, act, act === ACT.TURN || act === ACT.WHIRL ? 0 : hold);
    if (p) this.measure(i, act, p);
    if (i === this.master && this.minds[i].doll && this.odds[i] < 0) this.minds[i].duped |= 1 << this.st.guards[i].part;
  }
  /** How far a leap must go to come down on them, short of anywhere he cannot stand. */
  private measure(i: number, act: number, p: Mark): void {
    if (act !== ACT.LEAP && act !== ACT.POUNCE) return;
    const g = this.st.guards[i], k = GUARDS[g.kind], far = Math.hypot(p.x - g.x, p.z - g.z);
    let out = act === ACT.LEAP ? clamp(far, 3, SWEEP.leap) : clamp(far + 0.9, 4, SWEEP.pounce + 0.8);
    while (out > 0.5 && groundHeight(g.x + Math.sin(g.yaw) * out, g.z + Math.cos(g.yaw) * out) < k.wade) out -= 0.5;
    g.out = Math.round(out * 10);
  }

  /** One blow, from the first warning to standing open after it. */
  private swing(i: number, b: Move, dt: number): void {
    const g = this.st.guards[i], m = this.minds[i], p = this.quarry(i), live = p !== undefined, wind = b.wind + g.hold / 100, t = m.age - wind, many = b.beat !== undefined, act = g.act;
    // It follows you with its eyes until shortly before the blow. After that it is committed.
    if (t < -b.aim && live) { this.face(i, Math.atan2(p.x - g.x, p.z - g.z), dt * HASTE[g.part]); this.measure(i, g.act, p); }
    if (g.act === ACT.WHIRL && t > -0.35) g.wind = TUG.whirl;
    if (t >= 0 && t < b.strike + dt) {
      if (many) this.chase(i, p, live, dt); else this.carry(i, carried(g.act, t, b.strike, g.out / 10) - carried(g.act, t - dt, b.strike, g.out / 10));
      const swing = many ? Math.floor(t / b.beat!) : 0;
      if (swing !== m.swing) { m.swing = swing; m.hit = 0; }
      m.struck = Math.min(t, b.strike);
      // A pounce goes no further than whoever it comes down on.
      if (act === ACT.POUNCE) for (const q of this.crew) if (q && this.st.hp[q.slot] > 0 && this.meets(act, b, m.struck, g.x, g.z, g.yaw, footing(g.kind, g.x, g.z), q)) m.hit |= 1 << q.slot;
      if (b.hurt && m.doll && !(m.hit >> DOLL & 1) && this.meets(g.act, b, Math.min(t, b.strike), g.x, g.z, g.yaw, footing(g.kind, g.x, g.z), m.doll)) { m.hit |= 1 << DOLL; if (this.odds[i] >= 0) this.turned(i, b.hurt); else m.doll.hit(); }
      // Stopped in the middle of it.
      if (g.act !== act) return;
      if (g.act === ACT.RAMPAGE && live) {
        // Out of his sight, he does not know where to swing.
        m.lost = hidden(g.x, g.z, p.x, p.z) ? m.lost + dt : 0;
        if (m.lost > 0.75) { m.gap = 0.9; return this.begin(i, ACT.HUNTING); }
      }
    }
    if (t >= b.strike && g.act === ACT.WHIRL) return this.launch(i, ACT.FLING, p, 0);
    if (t >= b.strike && g.act === ACT.FEINT) return this.launch(i, live && Math.hypot(p.x - g.x, p.z - g.z) < 5 ? (this.random() < 0.5 ? ACT.SMASH : ACT.REAP) : ACT.RUSH, p, 0);
    if (t >= b.strike && g.act === ACT.BALK) return this.launch(i, ACT.POUNCE, p, 0);
    if (m.caught >= 0) return this.reel(i, t - b.strike);
    if (t >= b.strike + LINK && m.chain > 0 && !b.open && !m.reel && live) {
      const far = Math.hypot(p.x - g.x, p.z - g.z), next = (FOLLOW[g.act] ?? []).filter((a) => { const o = blowOf(a, g.part)!; return far >= o.from && far <= o.to + 0.8 && (RARE[a]?.part ?? 0) <= g.part && m.cool[a] <= 0; });
      if (next.length) { m.chain--; return this.launch(i, next[Math.floor(this.random() * next.length)], p); }
      m.chain = 0;
    }
    if (t < b.strike + b.rest * (b.open || g.kind === GUARD.SKULLBACK ? 1 : this.busy) + m.reel) return;
    m.gap = this.random() * [0.45, 0.35, 0.25][g.part] * this.busy;
    this.begin(i, ACT.HUNTING);
  }
  /** One of them has hit another. What it does by a heart counts for whoever threw it. */
  private turned(i: number, by: number): void {
    const k = this.odds[i], g = this.st.guards[k], was = this.minds[k].hp, slot = this.smitten[i] ? this.charmer[i] : -1;
    this.send('able', { t: this.st.t, hero: HERO.JUNO, k: 'turned', slot, x: g.x, y: footing(g.kind, g.x, g.z) + 1.2, z: g.z });
    this.strike(k, by * CHARM.bite, 0, 0, -1, false);
    if (slot >= 0) this.harmed(slot, Math.max(0, was - this.minds[k].hp));
  }
  /** In a blow of many swings he comes after you, turning no faster than such a weight can. */
  private chase(i: number, p: Mark | undefined, live: boolean, dt: number): void {
    const g = this.st.guards[i], spin = g.act === ACT.WHIRL;
    if (!live || !p) return;
    const to = Math.atan2(p.x - g.x, p.z - g.z), far = Math.hypot(p.x - g.x, p.z - g.z), v = (spin ? 1.3 : 4.2) * HASTE[g.part] * dt;
    if (spin) { if (far > 1.8) this.shift(i, Math.sin(to) * v, Math.cos(to) * v); return; }
    g.yaw = wrapAngle(g.yaw + clamp(wrapAngle(to - g.yaw), -2 * dt, 2 * dt));
    if (far > 2.2) this.shift(i, Math.sin(g.yaw) * v, Math.cos(g.yaw) * v);
  }
  private carry(i: number, by: number): void {
    const g = this.st.guards[i], m = this.minds[i], sin = Math.sin(g.yaw), cos = Math.cos(g.yaw);
    if (!by || (g.act === ACT.POUNCE && m.hit)) return;
    if (g.act !== ACT.LEAP && g.act !== ACT.POUNCE) {
      const x = g.x, z = g.z;
      this.shift(i, sin * by, cos * by);
      // Head first into a rock, and it takes him a moment to come round.
      if (g.act === ACT.RUSH && Math.hypot(g.x - x, g.z - z) < Math.abs(by) * 0.4) m.reel = 0.5;
      return;
    }
    // In the air nothing stands in the way. Coming down it slides off whatever is there.
    g.x += sin * by; g.z += cos * by;
  }
  /** Out of any rock it has come down on, or been stopped in the air over. */
  private slide(i: number): void {
    const g = this.st.guards[i], k = GUARDS[g.kind];
    if (g.act === ACT.DEAD) return;
    if (g.act === ACT.LEAP || g.act === ACT.POUNCE) { const b = blowOf(g.act, g.part)!, t = this.minds[i].age - b.wind - g.hold / 100; if (t > 0 && t < b.strike * 0.6) return; }
    for (const o of this.posts()) {
      const px = g.x - o.x, pz = g.z - o.z, lim = o.r + k.body, far = Math.hypot(px, pz);
      if (far < lim - 1e-6 && far > 1e-6) { const by = Math.min(0.2, lim - far); g.x += px / far * by; g.z += pz / far * by; }
    }
  }
  /** Is this one in the way of it, here and now? */
  private meets(act: number, b: Move, t: number, x: number, z: number, yaw: number, foot: number, q: { frame: number; x: number; y: number; z: number }): boolean {
    if (q.frame !== FRAME.LAND && q.frame !== FRAME.WATER) return false;
    // Under water it passes over your head.
    if (q.frame === FRAME.WATER && q.y < -2.2) return false;
    const dx = q.x - x, dz = q.z - z, sin = Math.sin(yaw), cos = Math.cos(yaw);
    return touches(act, b, t, dx * sin + dz * cos, dx * cos - dz * sin, q.frame === FRAME.WATER ? 0 : act === ACT.RING || act === ACT.REAP || act === ACT.FLING ? q.y - groundHeight(q.x, q.z) : q.y - foot);
  }
  /** The moment one of us was looking at, with each of their inputs. */
  saw(slot: number, seen: number | undefined): void { this.eyes[slot] = seen ?? -1; }
  private eyes = new Int32Array(BODIES).fill(-1);
  /** Up to which step each of us has been judged, and the last swing of each guardian to reach each of us. */
  private judged = new Float64Array(BODIES); private met = new Int32Array(GUARD_POSTS.length * BODIES).fill(-1);
  /** Steps between what this one was looking at and now: nothing for a mate, and no more than we remember. */
  private late(slot: number, now: number): number {
    const seen = this.eyes[slot], ago = seen < 0 ? 0 : (now - seen) & 0xffff;
    return ago > 0x7fff ? 0 : Math.max(0, Math.min(ago, this.kept - 1));
  }
  /**
   * Every blow is judged for each of us at the moment they see it: the guardian as he stood then, against where they have got to by then.
   * So what goes through you on your own screen hits you, and what you got out of the way of does not, however far off you play.
   */
  private judge(q: PlayerSchema): void {
    const now = this.steps, last = now - this.late(q.slot, Math.round(this.st.t * 60)), many = GUARD_POSTS.length, T = this.trail;
    const from = Math.max(now - this.kept + 1, this.judged[q.slot] + 1);
    for (let n = from; n <= last; n++) for (let i = 0; i < many; i++) {
      const at = this.place(now - n, i), t = T[at + 8];
      if (t < 0 || this.st.hp[q.slot] <= 0) continue;
      const act = T[at + 4], b = blowOf(act, T[at + 5])!, id = T[at + 6] * 64 + T[at + 7], who = i * BODIES + q.slot;
      if (!b.hurt || this.met[who] === id || !this.meets(act, b, t, T[at], T[at + 1], T[at + 2], footing(this.st.guards[i].kind, T[at], T[at + 1]), q)) continue;
      this.met[who] = id;
      this.hit(i, b, q, act, T[at + 6], T[at], T[at + 1], now - n);
    }
    this.judged[q.slot] = Math.max(this.judged[q.slot], last);
  }
  private hit(i: number, b: Move, q: PlayerSchema, act: number, nth: number, x: number, z: number, ago: number): void {
    if (this.smitten[i]) return;
    const g = this.st.guards[i], m = this.minds[i], { kind } = g, dx = q.x - x, dz = q.z - z, far = Math.hypot(dx, dz) || 1;
    // The wall takes it, unless it comes from above, along the ground or on all sides. A heavy one is felt in the wood.
    if (!b.crush && this.behind(x, z, q)) { if (b.heavy) this.onWall(); return; }
    if (act === ACT.PULL && g.nth === nth && m.caught < 0) { m.caught = q.slot; m.tugged = 0; }
    const l = this.last[q.slot]; l.act = act; l.kind = kind; l.t = this.now;
    this.land(q, {
      by: Math.min(WORST, b.hurt * (1 + FURY * Math.max(0, this.crowd - 2))), dx: -dx / far, dz: -dz / far, out: b.out ?? THROWN.out, up: b.up ?? THROWN.up, heavy: b.heavy, crush: b.crush,
      met: (how) => {
        if (how === MET.CLEAN && g.nth === nth) { m.reel = REEL; if (act === ACT.PULL) this.loose(i); if (act === ACT.RAMPAGE) this.shake(i, 70, q.slot); }
      },
    }, ago);
  }
  /** Somebody is on the end of the chain. In they come, and then the anchor goes up. */
  private reel(i: number, t: number): void {
    const g = this.st.guards[i], m = this.minds[i], p = this.crew[m.caught];
    if (!this.prey(p, g.kind) || t > 2.4) return this.loose(i);
    if (t < 0) return;
    const far = Math.hypot(p.x - g.x, p.z - g.z);
    g.wind = p.slot + 1; g.out = Math.min(250, Math.round(far * 10));
    g.yaw = Math.atan2(p.x - g.x, p.z - g.z);
    if (far < TUG.near + 0.4) { m.prey = p.slot; this.launch(i, ACT.SMASH, p, 0); }
  }
  private loose(i: number): void { const g = this.st.guards[i], m = this.minds[i]; if (g.wind) g.wind = 0; m.caught = -1; }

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
    this.face(i, to, dt * HASTE[g.part]);
    // It must turn before it can run. In the water it goes no faster than it can swim.
    const go = speed * (groundHeight(g.x, g.z) < -0.6 ? 0.78 : 1) * clamp(1.25 - Math.abs(wrapAngle(to - g.yaw)), 0, 1) * dt;
    this.shift(i, Math.sin(g.yaw) * go, Math.cos(g.yaw) * go);
  }
  /** Move, but never out of its depth, through anything standing, or into our ship's side. */
  private shift(i: number, dx: number, dz: number): void {
    const g = this.st.guards[i], k = GUARDS[g.kind], fits = (x: number, z: number) => groundHeight(x, z) > k.wade;
    let x = g.x + dx, z = g.z + dz;
    if (!fits(x, z)) { if (fits(x, g.z)) z = g.z; else if (fits(g.x, z)) x = g.x; else return; }
    for (const o of this.posts()) {
      const px = x - o.x, pz = z - o.z, lim = o.r + k.body, far = Math.hypot(px, pz);
      if (far < lim && far > 1e-6) { x += (px / far) * (lim - far); z += (pz / far) * (lim - far); }
    }
    const s = this.st.ship;
    if (k.floats && s && groundHeight(x, z) < -0.6) for (const o of [-6, -2, 2, 6]) {
      const px = x - s.x - Math.sin(s.heading) * o, pz = z - s.z - Math.cos(s.heading) * o, far = Math.hypot(px, pz);
      if (far < 4.4) return;
    }
    g.x = x; g.z = z;
  }
  /** Where one stood `ago` steps back, so that a shot goes where the shooter saw it stand. */
  private was(i: number, ago: number): readonly [number, number, number] {
    const g = this.st.guards[i], n = Math.min(Math.round(ago), PAST - 1, this.kept - 1);
    if (!(n > 0)) return [g.x, g.z, g.yaw];
    const at = this.place(n, i);
    return [this.trail[at], this.trail[at + 1], this.trail[at + 2]];
  }
  /** Of every step kept and every guardian: place, heading, wind, act, part, which act and swing it was, and how far into the strike. */
  private trail = new Float64Array(PAST * GUARD_POSTS.length * KEPT);
  private place(ago: number, i: number): number { return (((this.head - ago + PAST) % PAST) * GUARD_POSTS.length + i) * KEPT; }
  private head = 0;
  private kept = 0; private steps = 0;
  private remember(): void {
    this.steps++; this.head = (this.head + 1) % PAST; this.kept = Math.min(PAST, this.kept + 1);
    this.st.guards.forEach((g, i) => { const at = this.place(0, i), T = this.trail, m = this.minds[i]; T[at] = g.x; T[at + 1] = g.z; T[at + 2] = g.yaw; T[at + 3] = g.wind; T[at + 4] = g.act; T[at + 5] = g.part; T[at + 6] = g.nth; T[at + 7] = m.swing; T[at + 8] = m.struck; });
  }
  /** They do not stand in one another, nor so close to you that there is nothing to see but skull. It is they who give way. */
  private spread(): void {
    const all = this.st.guards, air = (act: number) => act === ACT.LEAP || act === ACT.POUNCE;
    for (let a = 0; a < all.length; a++) {
      const g = all[a], lim = GUARDS[g.kind].body + ROOM;
      if (g.act < ACT.HUNTING || g.act === ACT.DEAD || g.act === ACT.REELING || air(g.act)) continue;
      for (const p of this.crew) {
        if (!this.prey(p, g.kind)) continue;
        const dx = g.x - p.x, dz = g.z - p.z, far = Math.hypot(dx, dz);
        if (far >= lim || far < 1e-6) continue;
        const by = Math.min(0.09, lim - far), x = g.x + dx / far * by, z = g.z + dz / far * by;
        // Not into a rock, though: with one at its back it stands its ground.
        if (!LAIR.posts.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + GUARDS[g.kind].body)) this.shift(a, x - g.x, z - g.z);
      }
    }
    for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
      const g = all[a], h = all[b];
      if (g.act < ACT.HUNTING || h.act < ACT.HUNTING || g.act === ACT.DEAD || h.act === ACT.DEAD || air(g.act) || air(h.act)) continue;
      const dx = h.x - g.x, dz = h.z - g.z, far = Math.hypot(dx, dz), lim = GUARDS[g.kind].body + GUARDS[h.kind].body;
      if (far >= lim || far < 1e-6) continue;
      const by = Math.min(0.05, (lim - far) / 2);
      this.shift(a, -dx / far * by, -dz / far * by); this.shift(b, dx / far * by, dz / far * by);
    }
  }

  /** Being dragged, by the wind of him or by his chain, as it was when they saw it. Call before each of a player's own steps, as their own page does with the same moment. */
  drag(p: PlayerSchema, dt: number): void {
    if (this.st.hp[p.slot] <= 0 || !this.kept) return;
    // The clock has moved on, and they have not yet.
    const ago = this.late(p.slot, Math.round(this.st.t * 60) - 1);
    this.pulls.forEach((o, i) => { const at = this.place(ago, i), T = this.trail; o.x = T[at]; o.z = T[at + 1]; o.wind = T[at + 3]; });
    drag(this.pulls, p, dt);
  }
  private pulls = GUARD_POSTS.map(() => ({ x: 0, z: 0, wind: 0 }));

  // What a blade or a ball can do to them.

  sweep(from: Vec3, to: Vec3, radius: number, ago = 0): Hit | undefined {
    let id = -1, along = Infinity, head = false;
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, a = dx * dx + dz * dz;
    for (let i = 0; i < this.minds.length; i++) {
      const g = this.st.guards[i], k = GUARDS[g.kind];
      if (g.act === ACT.DEAD) continue;
      const [gx, gz, yaw] = this.was(i, ago);
      const crown = this.crowned(i, gx, gz, yaw, from, to, radius, ago);
      // A bowed head hangs out beyond the rest of it.
      if (crown <= 1 && crown < along) { along = crown; id = i; head = true; }
      const fx = from.x - gx, fz = from.z - gz, r = k.r + radius, foot = footing(g.kind, gx, gz), low = foot + k.low - radius, high = foot + k.high * (g.act <= ACT.STIRRING || g.act === ACT.COVER ? 0.75 : 1) + radius;
      const b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r;
      let t0 = 0, t1 = 1;
      if (a < 1e-9) { if (c > 0) continue; }
      else { const q = b * b - a * c; if (q < 0) continue; const s = Math.sqrt(q); t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a); }
      if (Math.abs(dy) < 1e-9) { if (from.y < low || from.y > high) continue; }
      else { const p = (low - from.y) / dy, q = (high - from.y) / dy; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
      if (t0 > t1 || t0 >= along) continue;
      along = t0; id = i; head = crown <= 1;
    }
    return id < 0 ? undefined : { id, along, head };
  }
  /** How far along a line first touches its head, or 9. */
  private crowned(i: number, gx: number, gz: number, yaw: number, from: Vec3, to: Vec3, radius: number, ago: number): number {
    const g = this.st.guards[i], h = headAt(g.kind, g.act, Math.max(0, this.minds[i].age - ago / 60), g.part, g.hold / 100, this.crown), s = hitsHead(from, to, gx, footing(g.kind, gx, gz), gz, yaw, h, radius * 0.25);
    return s < 0 ? 9 : s;
  }

  strike(id: number, damage: number, _pushX: number, _pushZ: number, slot: number, shot?: boolean, head?: boolean): void {
    const g = this.st.guards[id], m = this.minds[id];
    if (!g || g.act === ACT.DEAD || !(damage > 0)) return;
    // Powder does not care where whoever lit it is. A cannonball comes from the ship.
    const k = GUARDS[g.kind], by = this.crew[slot], powder = slot < 0 && shot === false, fair = powder || this.prey(by, g.kind), open = this.bare(id), big = g.kind === GUARD.BELLWARDEN;
    let hurt = damage;
    if (!fair || g.act === ACT.COVER) { hurt *= BRACED; m.shot = this.now; }
    if (open) hurt *= SOAK.open * (head ? SOAK.head : 1);
    // His front is ship's timber. Whoever he is not looking at finds what is behind it.
    else if (big && g.act > ACT.WAKING && slot === m.prey && Math.abs(bearing(g, by?.x ?? g.x, by?.z ?? g.z)) < 1.2) hurt *= SOAK.front;
    if (g.act === ACT.TURN) hurt *= SOAK.turning;
    const each = CROWD.each[big ? 1 : 0];
    m.hp -= hurt / (1 + each * (this.crowd - 1));
    if (slot >= 0 && slot < BODIES) m.grudge[slot] = Math.min(200, m.grudge[slot] + hurt);
    // One part at a time, however hard he is hit.
    const next = big && g.part < 2 ? k.health * PARTS[g.part] : 0;
    if (next && m.hp <= next) { m.hp = next; g.hp = m.hp / k.health; g.part++; m.poise = 0; m.cool[ACT.WHIRL] = 0; m.cool[ACT.RAMPAGE] = Math.max(m.cool[ACT.RAMPAGE], 8); m.chain = 0; this.toll(); return this.begin(id, ACT.TURN); }
    g.hp = clamp(m.hp / k.health, 0, 1);
    if (m.hp <= 0) {
      m.hp = 0; g.hp = 0;
      this.begin(id, ACT.DEAD);
      if (!this.alive && !this.quiet) { this.quiet = true; this.send('news', 'lair-quiet'); }
      return;
    }
    if (g.act <= ACT.STIRRING) return this.begin(id, ACT.WAKING);
    if (g.act === ACT.SEARCHING || g.act === ACT.HOMING) return this.begin(id, fair && !powder ? ACT.HUNTING : ACT.COVER);
    if (g.wind && g.wind !== TUG.whirl && slot >= 0 && slot !== m.caught && (m.tugged += damage) > 40) this.loose(id);
    if (big && fair && !open) this.shake(id, damage, slot);
  }
  /** Hurt from several of us at once is what brings him to his knees. */
  private shake(i: number, by: number, slot: number): void {
    const g = this.st.guards[i], m = this.minds[i];
    if (g.kind !== GUARD.BELLWARDEN || m.firm > 0 || g.act === ACT.TURN || g.act === ACT.WAKING) return;
    const other = slot !== m.by && this.now - m.when < POISE.together;
    if (slot !== m.by || this.now - m.when > POISE.together) { m.by = slot; m.when = this.now; }
    m.poise += by * (other ? POISE.other : POISE.same) * (g.act === ACT.RAMPAGE ? POISE.rampage : 1);
    if (m.poise < POISE.breaks) return;
    m.poise = 0; m.firm = POISE.firm; m.chain = 0;
    this.begin(i, ACT.REELING);
  }
}

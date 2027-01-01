import { BODIES,
  ACT, BO, BTN, FOOD, FRAME, HELM, HERO, ISLANDS, ITEM, LAIR, LEAK, LOOT, PLAYER, ORDER, RAIDER_SIZE, ROCKS, SHOALS, STATION, TRADER, berthOf, clamp, digSite, foeOf, groundHeight, inWreck, inland, islandAt, isBucket, isClimbing, leakage, onDeck, onFoe, onShip, shutSide, shipToWorld, sightNow, stationById, worldToShip, worldY, wrapAngle,
  NIGH, goesWith, type PlayerInput, type Vec3,
} from '@dreadmates/shared';
import { MOOD } from '../captain.ts';
import { hangs } from '../captain.ts';
import { FOE, type Foe } from '../foe.ts';
import { PRESS } from '../pilot.ts';
import { choose } from './foes.ts';
import type { LootSchema, PlayerSchema } from '../schema.ts';
import { GUNNER, PRIZED, TOLD } from './kinds.ts';
import { prize, struck } from './jobs-loot.ts';
import { JOB, JOBS, ORDERED, SHOWN, needs } from './jobs.ts';
import { DONE, FAIL, Mind, flat, vec, type Job, type World } from './mind.ts';
import { Trail, apart, within } from './company.ts';
import { calling, calls } from './powers.ts';
import { hiding, quick } from './quick.ts';
import { reflex } from './reflex.ts';
import { line, type Line } from './talk.ts';
import { Ways, chart } from './way.ts';

/** Seconds between a mate's second thoughts, and how much better something must be before he drops what he is at. */
const THINK = 0.3, STICK = 9;
/** Seconds he leaves alone what he could not manage. */
const SULK = 14;
/** Seconds after a person's last blow on the black island in which the mates still take it that they are fighting: long enough to get clear, load and eat. */
const LED = 20;
/** Seconds a mate who was knocked down on the black island stays aboard after he wakes. The Bellwarden is not to be worn down by mates who never stop coming. */
const BREATH = 6;
/** Metres from which a raider we are after is one to sail after, and not one to fight. */
const OFF = 150, CLOSE = 80;
/** Metres from a raider within which a swimmer is one of ours on the way back from her. */
const BESIDE = 45;
/** How full of water she is when she is as good as beaten. */
const BEATEN = 0.3;
/** Seconds from sinking at which Bo lets go of the wheel in a fight to patch her, if nobody else has. */
const DROWNING = 45;
/** Seconds from the berth he was sent to within which he passes loose cargo by. */
const NEARLY = 60;

/** The heads of Bo and every hero the server plays. The room asks once a step for what their hands do, and moves them by the ordinary rules. */
export class Brains {
  readonly ways = new Ways();
  readonly world: World;
  readonly minds: Mind[] = [];
  /** Everybody there is, people first. */
  readonly folk: PlayerSchema[] = [];
  readonly random: () => number;
  /** Off, they only steer, haul the anchor and serve the guns. Tests of other things want them out of the way. */
  free = true;
  /** All there are to fight, and the raider we go for: the one a person is aboard, or whoever is marked, or else the most dangerous. */
  foes: readonly Foe[] = [];
  foe: Foe | undefined;
  /** Whom the guns go for. It is the same one, unless there are friends aboard her and another to shoot at. */
  target: Foe | undefined;
  /** When the mark was made. */
  markedAt = -9;
  /** With a person at the wheel and none at a gun, the mate who stays on the guns whatever else is wrong. Only an order takes him off them. */
  gunner: Mind | undefined;
  /** The raider as the helm sees her: also once she has struck, while some of ours are on her deck. */
  prey: Foe | undefined;
  /** Is one of the people aboard her? */
  crossing = false;
  /** Is a person at one of the guns? */
  manned = false;
  holes = 0;
  /** Who minds the ship while she is not at anchor and no person has the wheel. Follow me, or stay there, is not for him, unless he was told so by name. */
  keeper: Mind | undefined;
  /** When T was last used, and whether what it asked for is still to be done. */
  sailedAt = -99;
  /** Beaten raiders that a person at the wheel has sailed away from: Bo does not turn back for them. And the one he lies by. */
  readonly passed = new Set<number>(); private wreck: Foe | undefined; private closest = Infinity;
  get asked(): boolean { return this.sailedAt > 0 && this.world.helm.bent; }
  now = 0;
  /** When each guardian began what it is doing. */
  readonly began: number[] = [];
  private acts: number[] = [];
  private asea = new Map<number, number>(); private still = new Map<number, number>();
  private next = 0;
  private planned = 0;
  private lootGiven = new Map<number, number>();
  private errandAt = -1; private errandSince = 0;
  private a = vec();
  /** What the ship herself is about, when a hand elsewhere than the wheel decides it. */
  doing = -1;

  constructor(world: World, random: () => number = Math.random) { this.world = world; this.random = random; chart(); }

  mindOf(slot: number): Mind | undefined { for (const m of this.minds) if (m.p.slot === slot) return m; return undefined; }
  /** Is another mate at this, or on his way to it? */
  claimed(job: Job, at: number, but: Mind): boolean { for (const m of this.minds) if (m !== but && m.job === job && m.at === at && !m.down) return true; return false; }
  /** How many others are at any job of this kind. */
  count(id: number, but?: Mind): number { let n = 0; for (const m of this.minds) if (m !== but && m.job?.id === id && !m.down) n++; return n; }
  /** How many others are at a job aboard, or have been told to do it and are on their way. */
  working(id: number, order: number, but: Mind): number { let n = 0; for (const m of this.minds) if (m !== but && !m.down && (m.job?.id === id || (m.order === order && onShip(m.p.frame)))) n++; return n; }
  /** A person at this station, or walking up to it. They always have first call on it, until they have stood there a while and not taken it. The wheel is Bo's until somebody takes it with F, however near they come. */
  spoken(station: number): boolean {
    if (station === STATION.HELM) return this.steered;
    const s = stationById(this.world.def, station);
    for (const p of this.folk) {
      if (p.bot || !onShip(p.frame) || this.world.st.hp[p.slot] <= 0) continue;
      if (p.station === station) return true;
      if (!s || p.station !== STATION.NONE || Math.abs(p.y - s.y) > 1) continue;
      const dx = s.x - p.x, dz = s.z - p.z, far = Math.hypot(dx, dz), speed = Math.hypot(p.vx, p.vz);
      if (far > 4 || p.load && !isBucket(p.load)) continue;
      if (speed > 1 ? p.vx * dx + p.vz * dz > 0.88 * far * speed : far < 1.1 && (this.still.get(p.slot) ?? 0) < 1.5 && Math.sin(p.yaw) * (s.prop.x - p.x) + Math.cos(p.yaw) * (s.prop.z - p.z) > 0) return true;
    }
    return false;
  }
  /** A person close by for whom F would be this station, and who has come for it. They have it from whoever holds it. */
  wanted(station: number): PlayerSchema | undefined {
    if (station === STATION.HELM) return undefined;
    const w = this.world, s = stationById(w.def, station);
    if (s) for (const p of this.folk) {
      if (p.bot || p.frame !== FRAME.SHIP || p.station !== STATION.NONE || w.st.hp[p.slot] <= 0) continue;
      const dx = s.prop.x - p.x, dz = s.prop.z - p.z, far = Math.hypot(dx, dz), speed = Math.hypot(p.vx, p.vz);
      if (far > PLAYER.reach || (speed > 1 ? p.vx * dx + p.vz * dz < 0.88 * far * speed : (this.still.get(p.slot) ?? 0) > 1.5)) continue;
      const h = w.haul.handyFor(p, w.pose, w.sea);
      if (h.act === 'station' && h.station!.id === station) return p;
    }
    return undefined;
  }
  /** Is this station a person's, as far as this mate goes? He leaves it alone if somebody is on the way to it, and gives it up when they are there. */
  theirs(m: Mind, station: number): boolean { return m.p.station === station ? !!this.wanted(station) || this.folk.some((p) => !p.bot && onShip(p.frame) && p.station === station) : this.spoken(station); }
  /** A person has what he was holding: he looks for something else at once. */
  bumped(p: PlayerSchema, by: PlayerSchema): void {
    const m = this.mindOf(p.slot);
    if (!m) return;
    m.bumped = by.slot; m.bumpedAt = this.now; m.begin(undefined, -1); m.think = 0;
    this.say(m, 'yours', 12);
  }
  private readonly trails: Trail[] = [];
  trailOf(p: PlayerSchema): Trail { return this.trails[p.slot] ??= new Trail(); }
  person(slot: number): PlayerSchema | undefined { for (const p of this.folk) if (p.slot === slot) return p; return undefined; }
  /** The nearest person to a mate, wherever they stand, in metres over the ground. */
  nearest(p: PlayerSchema): { who: PlayerSchema | undefined; far: number } {
    const near = this.near; near.who = undefined; near.far = Infinity;
    const at = this.at(p, this.a), x = at.x, z = at.z;
    for (const q of this.folk) { if (q.bot || this.world.st.hp[q.slot] <= 0) continue; const o = this.at(q, this.a), far = Math.hypot(o.x - x, o.z - z); if (far < near.far) { near.far = far; near.who = q; } }
    return near;
  }
  private near: { who: PlayerSchema | undefined; far: number } = { who: undefined, far: Infinity };
  /** Where somebody is in the world. */
  at(p: { frame: number; x: number; y: number; z: number }, out: Vec3): Vec3 {
    if (onDeck(p.frame)) return shipToWorld(onShip(p.frame) ? this.world.pose : this.world.battle.foes[foeOf(p.frame)].pose, p.x, p.y, p.z, out);
    out.x = p.x; out.z = p.z; out.y = p.frame === FRAME.WATER ? worldY(p.y, this.world.sea.height(p.x, p.z)) : p.y;
    return out;
  }
  toShip(x: number, y: number, z: number, out: Vec3): Vec3 { return worldToShip(this.world.pose, x, y, z, out); }
  heading(p: { frame: number }): number { return onShip(p.frame) ? this.world.pose.heading : onFoe(p.frame) ? this.world.battle.foes[foeOf(p.frame)].pose.heading : 0; }
  carried(p: PlayerSchema): LootSchema | undefined { return p.load && !isBucket(p.load) ? this.world.haul.carried(p) : undefined; }
  slotOf(a: LootSchema): number { return this.world.st.loot.indexOf(a); }

  private lately: { at: number; text: string[] } = { at: -9, text: [] };
  /** Say something over his head, unless he has only just spoken. */
  say(m: Mind, what: Line, gap = 7, n = 0): void {
    if (this.now - m.said < gap) return;
    m.said = this.now;
    // Two mates do not answer in the same words. The third may only nod.
    let text = line(what, m.p.hero, this.random);
    for (let i = 0; i < 4 && this.now - this.lately.at < 4 && this.lately.text.includes(text); i++) text = line(what, m.p.hero, this.random);
    if (this.now - this.lately.at >= 4) this.lately.text = []; else if (this.lately.text.includes(text)) return;
    this.lately.at = this.now; this.lately.text.push(text);
    this.world.tell('say', { t: this.now, slot: m.p.slot, text: text.replace('{n}', `${n}`) });
  }

  /** Say just this, now. */
  tells(m: Mind, text: string): void { m.said = this.now; this.world.tell('say', { t: this.now, slot: m.p.slot, text }); }

  /** T on an enemy: every mate's gun that can bear goes for her, until she is gone or another is marked. */
  mark(id: number, by = 0): void {
    const { st } = this.world;
    const { helm, sim, battle } = this.world, e = battle.foes.find((f) => f.id === id && f.sailing), again = st.mark === id + 1, bo = this.mindOf(BO);
    if (!e) return;
    if (again && helm.hunt) {
      // The second T must come from the same hand: two friends who each point at her once mean no more than one. But whoever answers his warning has heard it.
      if (!this.markers.has(by) && !(this.warned && !helm.reck)) { this.markers.add(by); return; }
      // Marked already: each press brings us a step nearer, side by side and then rail to rail, and the next is gun range again. If he has said that we would sink of it, this one is his answer and no step.
      const reck = this.warned && !helm.reck;
      if (this.steered) return;
      if (reck) helm.reck = true; else { helm.nigh = helm.nigh >= NIGH.RAIL ? NIGH.GUNS : helm.nigh + 1; this.stepped = this.now; }
      if (!bo) return;
      bo.order = ORDER.NONE; bo.named = false; bo.think = 0;
      // Pressed quickly, he answers only the last.
      if (!bo.down) { this.answers = this.answers.filter((a) => a.m !== bo); this.answers.push({ m: bo, at: this.now + 0.25, what: reck ? 'reck' : helm.nigh === NIGH.RAIL ? 'close' : helm.nigh === NIGH.BESIDE ? 'beside' : 'range' }); }
      return;
    }
    battle.provoke();
    st.mark = id + 1; this.markedAt = this.now;
    this.markers.clear(); this.markers.add(by);
    helm.quit(); helm.after(); this.unseen = 0; this.cried = this.warned = false;
    // It is his work, whatever he was told before, unless it was to lay us alongside her: for that he must close with her all the same.
    if (bo && bo.order !== ORDER.FIGHT && !this.steered) { bo.order = ORDER.NONE; bo.named = false; bo.think = 0; }
    // Far off already, with the wheel his: that is said of the wheel, and not of the guns.
    if (again || (flat(e, sim) > OFF && !this.steered)) return;
    for (const m of this.minds) m.think = 0;
    const m = this.gunner ?? this.minds.find((o) => !o.down && !o.kept);
    if (m) this.answers.push({ m, at: this.now + 0.25, what: 'mark' });
  }
  /** When T last changed how near we are to lie. */
  private stepped = -99;
  /** Told to board her, and nothing said of how near we are to lie since? */
  private crosses(m: Mind): boolean { return m.order === ORDER.FIGHT && (!this.world.helm.hunt || m.told >= this.stepped); }
  /** Who has marked the raider we are after. */
  private readonly markers = new Set<number>();
  /** Seconds since the raider we are after was last to be seen, and whether he has said that he is after her. */
  private unseen = 0; private cried = false;
  /** He has warned that she would sink if he took her in, and waits to be told again. */
  private warned = false;
  /** The raider some of ours are aboard, a person before a mate, or are swimming back from. */
  private left: Foe | undefined;
  private visited(over: PlayerSchema | undefined): Foe | undefined {
    const { battle, st } = this.world, one = over ?? this.folk.find((p) => onFoe(p.frame) && st.hp[p.slot] > 0), her = one ? battle.foes[foeOf(one.frame)] : this.left;
    this.left = her?.boardable && (one || this.folk.some((p) => p.frame === FRAME.WATER && st.hp[p.slot] > 0 && flat(p, her) < BESIDE)) ? her : undefined;
    return this.left;
  }
  /** Which raiders have been near enough to fight us. */
  private met = 0;
  /** One that has fought us and is beaten does not get away to mend herself: with no other order he goes after her, while she can be seen and we are fit for it. */
  private press(): void {
    const { st, sim, helm, battle } = this.world, e = this.foe, bo = this.mindOf(BO), was = helm.press;
    for (const f of battle.foes) if (!f.sailing) this.met &= ~(1 << f.id); else if (flat(f, sim) < OFF) this.met |= 1 << f.id;
    const far = e ? flat(e, sim) : 0;
    helm.press = !!e && !!bo && !bo.down && bo.order === ORDER.NONE && !this.steered && !helm.hunt && helm.loose && sim.anchor < 0.02 && (this.met >> e.id & 1) === 1
      && (e.flood > BEATEN || e.captain.mood === MOOD.AWAY) && far < PRESS && far < sightNow(st.t, st.storm) + RAIDER_SIZE && !helm.unfit(sim);
    if (helm.press && !was && far > OFF) this.say(bo!, 'after', 30);
  }
  /** After her for as long as she can be seen, and nobody has said anything newer. */
  private pursue(dt: number): void {
    const { st, sim, helm } = this.world;
    if (!helm.hunt) return;
    const e = this.foes.find((f) => f.id === st.mark - 1);
    if (!e) { helm.quit(); return; }
    const far = flat(e, sim), m = this.mindOf(BO);
    this.unseen = far > sightNow(st.t, st.storm) + RAIDER_SIZE ? this.unseen + dt : 0;
    // On toward where she was last seen.
    if (this.unseen > 5) { helm.quit(); if (!this.steered && helm.told !== 'go') helm.sail(Math.atan2(e.x - sim.x, e.z - sim.z), false); if (m && !m.down) this.say(m, 'lost', 0); return; }
    if (!m || m.down) return;
    const unfit = helm.unfit(sim);
    if (!unfit) this.warned = helm.reck = false;
    else if (!this.warned && !this.steered) { this.warned = this.cried = true; this.answers.push({ m, at: this.now + 0.25, what: 'unfit' }); }
    if (far > OFF && !this.cried && !this.steered) { this.cried = true; this.answers.push({ m, at: this.now + 0.25, what: 'after' }); }
  }
  /** Has a person the wheel? */
  private get steered(): boolean { return this.folk.some((p) => !p.bot && onShip(p.frame) && p.station === STATION.HELM); }
  /** Is she we are after too far off for the guns to tell, so that all there is to do is sail? */
  get chasing(): boolean { const { helm, sim } = this.world; return helm.hunt && !!this.foe && flat(this.foe, sim) > CLOSE && helm.fights(sim, this.foe); }
  /** May the guns fire on her? Not with friends aboard her, and not close by when we mean to take her, unless she was marked since. */
  fair(e: Foe, told: boolean): boolean {
    if (e.boarded) return false;
    if (told || !this.world.helm.war.board || flat(e, this.world.sim) >= PRIZED) return true;
    return this.world.st.mark === e.id + 1 && this.minds.every((m) => m.order !== ORDER.FIGHT || m.told < this.markedAt);
  }
  /** Seconds until she goes down if nobody does anything. */
  get doom(): number { const { sim, st } = this.world; return this.holes ? (1 - sim.flood) / (leakage(st.holes, st.hull, shutSide(st.works)) * LEAK.rate) * this.world.def.roomy : 999; }
  private crying = 999;
  /** Who stays on the guns. It keeps to one mate for as long as it can. */
  private post(): void {
    const { st, sim, def } = this.world, was = this.gunner, far = GUNNER.ready + (was ? 25 : 0);
    this.gunner = undefined;
    const { steered } = this;
    if (steered && !this.manned && sim.flood < 1 && this.foes.some((e) => flat(e, sim) < far && this.fair(e, false))) {
      let best = -1;
      for (const m of this.minds) {
        if (m.down || !onShip(m.p.frame) || st.hp[m.p.slot] <= 0 || (m.order !== ORDER.NONE && m.order !== ORDER.GUNS)) continue;
        const fit = (m === was ? 16 : 0) + (m.order === ORDER.GUNS ? 8 : 0) + (def.cannons[m.p.station - STATION.CANNON] ? 4 : 0) + (m.p.hero === HERO.EMBER ? 2 : m.p.slot === BO ? 1 : 0) - (m.kept ? 32 : 0);
        if (!this.gunner || fit > best) { best = fit; this.gunner = m; }
      }
    }
    if (this.gunner !== was) { if (was) was.think = 0; if (this.gunner) this.gunner.think = 0; }
    // With nobody else to mend her he says how long there is, and stays where he was put.
    const left = this.doom, m = this.gunner;
    if (!m || left > 90 || this.minds.some((o) => o !== m && !o.down && onShip(o.p.frame))) { this.crying = 999; return; }
    const said = Math.round(left / 5) * 5;
    if (said >= 5 && said <= 60 && said < this.crying * 0.66) { this.crying = said; this.say(m, 'doom', 0, said); }
  }

  /** An order from somebody to one mate, or to all of them (-1). */
  order(from: PlayerSchema, order: number, who: number, yaw = from.yaw + this.heading(from), pitch = 0): void {
    if (order === ORDER.ABILITY || order === ORDER.ULTIMATE) return calls(this, from, order, who, yaw, pitch);
    if (!((order > ORDER.NONE && order <= ORDER.FREE) || order === ORDER.SAVE || order === ORDER.CARRY)) return;
    let n = 0;
    const all = who < 0 && this.minds.length > 1, few = all ? this.pick(order) : undefined, bring = (goesWith(order) || order === ORDER.FIGHT) && from.frame === FRAME.LAND && !within(this, from);
    for (const m of this.minds) {
      if (who >= 0 && m.p.slot !== who) continue;
      // As many as it takes. The rest go on with what they were told before, or find work.
      if (few && !few.includes(m)) { if (m.order === order || order === ORDER.GUNS) { m.order = ORDER.NONE; m.think = 0; } if (m.job && ORDERED[order]!.includes(m.job.id) && order !== ORDER.GUNS) { m.begin(undefined, -1); m.think = 0; } continue; }
      m.named = !all && order !== ORDER.FREE; this.drops(m);
      m.saving = order === ORDER.SAVE;
      m.order = order === ORDER.FREE ? ORDER.NONE : m.saving ? this.saves(m, few ?? [m]) : order; m.by = from.slot; m.told = this.now; m.think = 0;
      if (order === ORDER.HOLD) Object.assign(m.post, { frame: m.p.frame, x: m.p.x, y: m.p.y, z: m.p.z });
      // Answers come one after another, not in chorus.
      m.said = this.now - 9;
      if (!m.down) this.answers.push({ m, at: this.now + 0.25 + n++ * 0.55, what: bring && onShip(m.p.frame) ? 'bring' : this.fits(order) ? (`yes${order}` as Line) : (`no${order}` as Line) });
    }
    if (order === ORDER.FIGHT && this.world.helm.hunt) this.world.helm.nigh = NIGH.RAIL;
    // The newest word counts: to come for somebody, to go for loot, or to leave it to him.
    if (order === ORDER.FETCH || order === ORDER.LOOT || order === ORDER.FREE) this.world.helm.quit();
    if (order === ORDER.FETCH && from.frame === FRAME.LAND) { const isle = islandAt(from.x, from.z); if (isle) this.world.helm.go(isle, true); }
  }
  /** Somebody told to save her: does he mend, or bail? The first mends while there is a hole, unless she is all but full, and a second bails. */
  private saves(m: Mind, all: readonly Mind[]): number {
    const { flood } = this.world.sim, wet = flood >= 0.03;
    if (!wet) return ORDER.MEND;
    if (!needs(this) || (all.length < 2 ? flood > 0.8 : all.indexOf(m) % 2 === 1)) return ORDER.BAIL;
    return this.holes ? ORDER.MEND : ORDER.BAIL;
  }
  /** Told to all of them: who does it? Two patch or bail, and only one while there is a fight on. All go to the guns but one at the wheel and one for the holes. Anything else is for everybody. */
  private pick(order: number): Mind[] | undefined {
    const { MEND, BAIL, GUNS } = ORDER;
    if (order !== MEND && order !== BAIL && order !== GUNS && order !== ORDER.SAVE) return undefined;
    const fit = (m: Mind, work: number): number => {
      const { p } = m;
      return (onShip(p.frame) ? 40 : 0) + (m.down ? -60 : 0) + (m.job?.id === work ? 12 : 0) + (p.hero === (work === JOB.MEND ? HERO.TULLY : HERO.NIX) ? 8 : 0) + (m.order === ORDER.NONE ? 6 : m.named ? -10 : 0) - (m === this.keeper ? 30 : 0) - (m === this.gunner ? 25 : 0) - (m.kept ? 50 : 0);
    };
    const best = (work: number): Mind[] => [...this.minds].sort((a, b) => fit(b, work) - fit(a, work));
    // About to go down, everybody who can be spared.
    if (order === ORDER.SAVE) return best(this.holes ? JOB.MEND : JOB.BAIL).slice(0, this.foe && this.doom > 30 ? 1 : 2);
    if (order !== GUNS) return best(order === MEND ? JOB.MEND : JOB.BAIL).slice(0, this.foe ? 1 : 2);
    const guns = this.minds.filter((m) => m !== this.keeper), mender = this.holes && guns.length > 1 ? best(JOB.MEND).find((m) => guns.includes(m)) : undefined;
    return guns.filter((m) => m !== mender);
  }
  /** He is no longer to bring anybody the thing they pointed at. */
  private drops(m: Mind): void { m.bring.item = -1; m.bring.held = false; }
  /** T on something lying about: the nearest mate with nothing in his arms brings it aboard, and comes back to whoever asked if they are off the ship. Bo only if he is off her already, or there is nobody else. Gives who goes. */
  bring(from: PlayerSchema, item: number): Mind | undefined {
    const { st, sim } = this.world, a = st.loot[item];
    if (!a?.kind || a.by || onShip(a.frame) || (a.deep && a.frame !== FRAME.WATER)) return undefined;
    // Already on his way to it.
    const had = this.minds.find((m) => m.bring.item === item && !m.down);
    if (had) return had;
    const at = this.at(a, vec()), fit = (m: Mind): number => {
      const { p } = m;
      if (m.down || m.kept || st.hp[p.slot] <= 0 || (p.load && !isBucket(p.load)) || m.bring.item >= 0 || m === this.gunner) return Infinity;
      const ashore = !onShip(p.frame);
      // From the ship only while she lies still, or with a hook as she goes by.
      if (!ashore && sim.speed > 1.5 && a.frame !== FRAME.WATER) return Infinity;
      if (!ashore && !within(this, { frame: a.frame, x: at.x, z: at.z })) return Infinity;
      return flat(this.at(p, this.a), at) + (p.slot === BO && !ashore ? 1000 : 0) + (m === this.keeper ? 500 : 0) + (st.hp[p.slot] < 50 ? 60 : 0);
    };
    let best: Mind | undefined, least = Infinity;
    for (const m of this.minds) { const far = fit(m); if (far < least) { least = far; best = m; } }
    if (!best) { const m = this.minds.find((o) => !o.down && !o.kept); if (m) this.say(m, 'busy', 2); return undefined; }
    Object.assign(best.bring, { item, kind: a.kind, by: from.slot, held: false });
    best.think = 0; best.told = this.now; best.said = this.now - 9;
    this.answers.push({ m: best, at: this.now + 0.2, what: 'bring1' });
    return best;
  }
  /** How it stands with what he was to bring: in his arms, stowed, or gone. Then he goes back to whoever asked, if they are not aboard. */
  private brings(m: Mind): void {
    const o = m.bring;
    if (o.item < 0) return;
    const a = this.world.st.loot[o.item];
    // Fruit is in the larder as soon as he has it.
    const eaten = !o.held && !a.kind && o.kind === LOOT.FRUIT;
    if (!o.held && !eaten) { if (this.carried(m.p)) o.held = true; else if (!a.kind || a.by || m.down) this.drops(m); return; }
    if (m.p.load) return;
    this.drops(m);
    const p = this.person(o.by);
    if (p && !onShip(p.frame) && this.world.st.hp[p.slot] > 0) { m.order = ORDER.FOLLOW; m.by = p.slot; m.told = this.now; m.named = true; }
    m.think = 0;
  }

  /** T: somebody has said where the ship should go, or that she should stop. That is Bo's work, whatever he was told before. */
  sailed(what: 'sail' | 'stop' | 'here'): void {
    this.sailedAt = this.now; this.world.helm.quit();
    const m = this.mindOf(BO);
    if (!m) return;
    m.order = ORDER.NONE; m.named = false; m.told = this.now; m.think = 0; this.drops(m);
    if (!m.down) this.answers.push({ m, at: this.now + 0.25, what });
  }
  /** The player in this place has left for good: what they told anybody goes with them, and is not owed to whoever takes the place next. */
  forget(slot: number): void { this.markers.delete(slot); for (const m of this.minds) if (m.order !== ORDER.NONE && m.by === slot) { m.order = ORDER.NONE; m.named = m.saving = false; m.think = 0; } }
  /** May he go ashore? Only somebody who was told something that takes him there. Whoever is ashore already may do what there is to do. */
  leave(m: Mind): boolean { return !onShip(m.p.frame) || goesWith(m.order) || m.order === ORDER.FIGHT || m.order === ORDER.LOOT; }
  /** Has he been told to be ashore? Then nobody waits for him. */
  staying(m: Mind): boolean { const p = goesWith(m.order) ? this.person(m.by) : undefined; return m.order === ORDER.HOLD || (!!p && !onShip(p.frame)); }
  /** Who should mind her. Nobody need, at anchor or with a person at the wheel. */
  private minder(): Mind | undefined {
    const { sim, st } = this.world;
    if (sim.flood >= 1 || sim.anchor > 0.6 || this.steered) return undefined;
    let who: Mind | undefined, best = -Infinity;
    for (const m of this.minds) {
      if (m.down || st.hp[m.p.slot] <= 0 || (m.named && m.order !== ORDER.FETCH && m.order !== ORDER.NONE)) continue;
      // Somebody aboard, before somebody who must swim for it.
      const fit = (onShip(m.p.frame) ? 100 : 0) + (m.p.slot === BO ? 50 : 0) + (m === this.keeper ? 5 : 0) - (m.kept ? 30 : 0);
      if (fit > best) { best = fit; who = m; }
    }
    return who;
  }
  /** Those we were told to go to are ashore somewhere, and she is not there: she goes to them, and then we do. Unless T has said something else since. */
  private summon(): void {
    const { helm, def, sim } = this.world;
    for (const m of this.minds) {
      if ((!goesWith(m.order) && m.order !== ORDER.FIGHT) || !onShip(m.p.frame)) continue;
      const p = this.person(m.by), isle = p && p.frame === FRAME.LAND && this.world.st.hp[p.slot] > 0 && !within(this, p) ? islandAt(p.x, p.z) : undefined;
      if (!isle || (helm.hunt && m.told < this.markedAt) || helm.bound === isle || helm.docked(def, sim) === isle || (m.told < this.sailedAt && (helm.bent || helm.told === 'stop'))) continue;
      helm.quit();
      return helm.go(isle, true);
    }
  }
  private toldShy = false;
  private answers: { m: Mind; at: number; what: Line }[] = [];
  /** Is there anything to be done about an order? */
  private fits(order: number): boolean {
    const { st, sim } = this.world;
    if (order === ORDER.BAIL) return sim.flood > 0.03;
    if (order === ORDER.MEND) return needs(this);
    if (order === ORDER.SAVE) return sim.flood > 0.03 || needs(this);
    if (order === ORDER.FIGHT) return !!this.foe || st.guards.some((g) => g.act >= 2 && g.act !== 6) || this.prowling();
    return true;
  }
  /** Is what he was told to do done with? Told to bail, he stops when she is dry; told to follow, only when told something else. */
  private settled(m: Mind): boolean {
    const { st, sim } = this.world;
    if (this.now - m.told < 2) return false;
    if (m.order === ORDER.BAIL) return sim.flood < 0.03;
    if (m.order === ORDER.MEND) return !needs(this);
    if (m.order === ORDER.FIGHT && (this.prowling() || this.crossing)) return false;
    if (m.order === ORDER.GUNS || m.order === ORDER.FIGHT) return !this.world.battle.foes.some((f) => f.sailing) && this.now - m.told > 25 && !(m.order === ORDER.FIGHT && st.guards.some((g) => g.act >= ACT.WAKING && g.act !== ACT.DEAD));
    if (m.order === ORDER.FETCH) { const p = this.person(m.by); return !p || onShip(p.frame); }
    if (m.order === ORDER.LOOT) return this.now - m.told > 20 && this.idleFor > 25;
    return false;
  }
  /** Is there truly nobody left to fight? Guardians we ran from are not done with. */
  private get beaten(): boolean { const { guards } = this.world.st, { foes } = this.world.battle; if (foes.some((f) => f.sailing)) return false; return foes.some((f) => f.is !== FOE.NONE) || (guards.length > 0 && guards.every((g) => g.act === ACT.DEAD)); }
  private idleFor = 0;
  /** Is a guardian awake and near enough to matter? */
  hunted(p: PlayerSchema): boolean { return this.world.st.guards.some((g) => g.act >= ACT.WAKING && g.act !== ACT.DEAD && flat(g, p) < 40); }
  /** Is a person standing on the black island with anything there still to be fought? */
  prowling(): boolean {
    return this.world.st.guards.some((g) => g.act !== ACT.DEAD) && this.folk.some((p) => !p.bot && p.frame === FRAME.LAND && this.world.st.hp[p.slot] > 0 && Math.hypot(p.x - LAIR.x, p.z - LAIR.z) < LAIR.r);
  }

  /** Is he still getting his breath back aboard, after they knocked him down over there? Helped up where he fell, he fights on at once. */
  spent(m: Mind): boolean { return this.now - m.fell < BREATH && m.p.frame !== FRAME.LAND && this.prowling(); }
  /** Is a person fighting on the black island, on their feet, and not only standing about there? */
  get led(): boolean { return this.now - this.fought < LED && this.prowling(); }
  private fought = -99;
  private readonly struck = new Int16Array(BODIES).fill(-1);
  private lead(): void {
    for (const p of this.folk) if (!p.bot) {
      if (p.blows !== this.struck[p.slot] && this.struck[p.slot] >= 0 && p.frame === FRAME.LAND && Math.hypot(p.x - LAIR.x, p.z - LAIR.z) < LAIR.r + 10 && this.hunted(p)) this.fought = this.now;
      this.struck[p.slot] = p.blows;
    }
  }

  /** Once a step, before anybody moves. */
  begin(dt: number): void {
    const w = this.world, { st } = w;
    this.now = st.t; this.doing = -1;
    this.ways.begin();
    this.folk.length = 0;
    for (const p of st.players.values()) if (!p.bot) this.folk.push(p);
    let n = 0;
    for (const [id, p] of st.players) if (p.bot) {
      this.folk.push(p);
      let m = this.mindOf(p.slot);
      if (!m) { m = new Mind(); this.minds.push(m); }
      m.p = p; m.kept = p.slot !== BO && !id.startsWith('mate:'); n++;
    }
    if (this.minds.length > n) for (let i = this.minds.length - 1; i >= 0; i--) if (!this.folk.includes(this.minds[i].p) || !this.minds[i].p.bot || st.players.size === 0) this.minds.splice(i, 1);
    this.foes = w.battle.about(); this.lead();
    // One that has given us up, and that somebody has marked all the same.
    if (w.helm.hunt && !this.foes.length) { const e = w.battle.foes[st.mark - 1]; if (e?.sailing) this.foes = [e]; }
    if (st.mark && !this.foes.some((f) => f.id === st.mark - 1)) st.mark = 0;
    this.holes = w.battle.openHoles;
    const war = w.helm.war;
    war.holes = this.holes; war.hull = st.hull; war.side = 0;
    const over = this.folk.find((p) => !p.bot && onFoe(p.frame) && st.hp[p.slot] > 0), seen = this.visited(over), sailed = seen?.kept;
    // One that we sail ourselves needs nobody beside her while there is another to fight.
    const theirs = sailed && this.foes.some((f) => !f.fled) ? undefined : seen;
    this.crossing = over !== undefined && !sailed;
    this.foe = this.foes.find((f) => f === theirs) ?? choose(this.foes, st.mark - 1, w.sim, this.foe);
    this.target = this.foe?.boarded ? choose(this.foes, st.mark - 1, w.sim, this.target, true) ?? this.foe : this.foe;
    // Some of ours are on her, whether she has struck or not: he lies beside her until they are off.
    // And beside a beaten one whose hold the mates were told to empty.
    const spoils = theirs || this.foe ? undefined : prize(this);
    // And beside any that has struck, until she sinks. One that still fights comes first, but not one that only runs.
    for (const f of w.battle.foes) if (f.is !== FOE.TAKEN) this.passed.delete(f.id);
    const was = this.wreck, busy = this.foe && (!this.foe.fled || w.helm.hunt);
    this.wreck = theirs || busy ? undefined : struck(this, was, this.closest, this.steered);
    if (this.wreck) { const far = flat(this.wreck, w.sim); this.closest = this.wreck === was ? Math.min(this.closest, far) : far; }
    if (this.wreck && this.wreck !== was && this.wreck.held < 5) { const m = this.mindOf(BO); if (m && !m.down) this.answers.push({ m, at: this.now + 1.2, what: this.steered ? 'goods' : 'prize' }); }
    // The second of two who leaves us to the first. He says so once, when the first is upon us.
    const [near, shy] = w.battle.foes, hanging = hangs(shy, near), far = hanging ? flat(near, w.sim) : Infinity;
    if (!hanging) this.toldShy = false;
    else if (!this.toldShy && far < 110 && flat(shy, w.sim) > far + 15) { const m = this.mindOf(BO); if (m && !m.down) { this.toldShy = true; this.answers.push({ m, at: this.now + 0.25, what: 'shy' }); } }
    this.prey = theirs?.is === FOE.TAKEN ? theirs : busy ? this.foe : spoils ?? this.wreck ?? this.foe;
    war.won = this.prey?.is === FOE.TAKEN;
    // Told to one mate, it is still Bo who must bring us there, unless he has orders of his own.
    const bo = this.mindOf(BO), own = bo?.order === ORDER.NONE || bo?.order === ORDER.FIGHT;
    war.board = theirs !== undefined && !sailed || w.helm.close || (own && this.minds.some((m) => this.crosses(m))); war.aboard = theirs !== undefined && !sailed; war.beside = w.helm.nigh === NIGH.BESIDE || theirs !== undefined && !!sailed;
    if (st.nigh !== w.helm.nigh) st.nigh = w.helm.nigh;
    if (spoils || (this.wreck && this.prey === this.wreck) || (this.foe && this.foe === prize(this))) war.board = true;
    let guns = 0; this.manned = false;
    for (const p of this.folk) if (onShip(p.frame)) { const c = w.def.cannons[p.station - STATION.CANNON]; if (c) { guns++; if (!p.bot) { this.manned = true; war.side = war.side && war.side !== c.side ? 0 : c.side; } } }
    war.guns = guns > 0;
    for (const p of this.folk) this.asea.set(p.slot, p.frame === FRAME.WATER && st.hp[p.slot] > 0 ? (this.asea.get(p.slot) ?? 0) + dt : 0);
    for (const p of this.folk) this.still.set(p.slot, p.held || Math.hypot(p.vx, p.vz) > 1.2 ? 0 : (this.still.get(p.slot) ?? 0) + dt);
    for (let i = 0; i < st.guards.length; i++) { const g = st.guards[i], id = g.nth * 32 + g.act; if (id !== this.acts[i]) { this.acts[i] = id; this.began[i] = st.t; } }
    for (const p of this.folk) if (!p.bot) this.trailOf(p).mark(p);
    this.press(); this.pursue(dt);
    this.keeper = this.minder();
    this.post();
    if ((this.planned -= dt) <= 0) { this.planned = 0.4; this.plan(); }
    for (let i = this.answers.length - 1; i >= 0; i--) if (this.answers[i].at <= this.now) { const { m, what } = this.answers.splice(i, 1)[0]; m.said = -9; this.say(m, what, 0); }
    this.report();
    // One mate thinks in any one step.
    for (const m of this.minds) m.think -= dt;
    for (let k = 0; k < this.minds.length; k++) {
      const m = this.minds[(this.next + k) % this.minds.length];
      if (m.think > 0 && m.job) continue;
      this.next = (this.next + k + 1) % this.minds.length;
      m.think = THINK;
      this.think(m);
      break;
    }
  }

  /** The deck under them is not the one they knew: everyone looks about afresh. */
  moved(): void { for (const m of this.minds) { m.begin(undefined, -1); m.think = 0; } }

  /** How long somebody has been in the water. */
  afloat(p: PlayerSchema): number { return this.asea.get(p.slot) ?? 0; }
  /** In the water and doing nothing about it: knocked out, or nobody at the keys. */
  limp(p: PlayerSchema): boolean { return p.station === STATION.DOWN || (this.still.get(p.slot) ?? 0) > 3; }
  /** Would the ship do well to go to someone in the water? Not in the shallows, where they are only wading ashore. */
  adrift(p: PlayerSchema): boolean {
    // A mate who has gone over the side of a ship lying still comes back by himself.
    if (p.bot && !this.limp(p) && this.world.sim.speed < 1 && flat(p, this.world.sim) < 45) return false;
    if (p.frame !== FRAME.WATER || this.afloat(p) < 1.5 || this.world.st.hp[p.slot] <= 0) return false;
    const i = islandAt(p.x, p.z);
    return !(i && inland(i, p.x, p.z) > -22) && groundHeight(p.x, p.z) < -5;
  }

  /** What the ship herself should be doing, beyond her orders: picking up swimmers, then loot, then the next leg of a voyage somebody asked for. */
  private plan(): void {
    const { st, sim, helm, def } = this.world;
    helm.errand = undefined;
    if (!this.free || sim.flood >= 1) return;
    this.summon();
    let best: PlayerSchema | undefined, least = Infinity;
    for (const p of this.folk) {
      const asked = this.minds.some((m) => (m.order === ORDER.FETCH || (goesWith(m.order) && m.told > this.sailedAt && !within(this, p))) && m.by === p.slot) && p.frame === FRAME.WATER;
      if (!asked && !this.adrift(p)) continue;
      // From close by a ship at anchor they swim back quicker than she can be got under way.
      if (!asked && sim.anchor > 0.6 && flat(p, sim) < (p.bot ? 32 : 12)) continue;
      const far = flat(p, sim) + (p.bot ? 60 : 0) - (asked ? 500 : 0);
      if (far < least) { least = far; best = p; }
    }
    if (best) { helm.errand = { x: best.x, z: best.z, doing: HELM.FETCHING }; this.errandAt = -1; return; }
    const loot = this.minds.some((m) => m.order === ORDER.LOOT), told = helm.told;
    if (this.prey) { this.errandAt = -1; return; }
    if (helm.docked(def, sim)) { this.errandAt = -1; if (loot && !helm.bent) this.voyage(); return; }
    // Something floating near our way, or anywhere about if we have nothing better to do.
    if (told !== 'stop') {
      // Nearly in: a barrel is not worth turning back out for. A chest is.
      const { bound } = helm, berth = told === 'go' && bound && !loot ? berthOf(bound, def.beam) : undefined, nearly = !!berth && flat(berth, sim) < NEARLY * Math.max(5, sim.speed);
      let at = -1, near = loot || told === 'keep' ? 150 : 80;
      for (let i = 0; i < st.loot.length; i++) {
        const a = st.loot[i];
        if (!a.kind || a.by || a.frame !== FRAME.WATER || (this.lootGiven.get(i) ?? 0) > this.now) continue;
        if ((a.kind === LOOT.FRUIT && this.full) || (a.deep && inWreck(a.x, a.z))) continue;
        if (a.deep ? !loot && a.kind !== LOOT.CHEST && a.kind !== LOOT.HOARD && told !== 'keep' : false) continue;
        if (nearly && a.kind !== LOOT.CHEST && a.kind !== LOOT.HOARD) continue;
        const isle = islandAt(a.x, a.z);
        if (isle && inland(isle, a.x, a.z) > -14) continue;
        const far = flat(a, sim), off = Math.abs(wrapAngle(Math.atan2(a.x - sim.x, a.z - sim.z) - sim.heading));
        if (far > near || (!loot && (told === 'keep' ? sim.speed < 1 && far > 35 : off > 0.7))) continue;
        if (sim.anchor > 0.6 && !loot) continue;
        // With nobody to haul it in but himself, no mate and no person with their hands free, he does not stop a ship under way for it.
        if (!loot && !this.others && sim.speed > 1 && this.errandAt !== i && !this.folk.some((p) => !p.bot && onShip(p.frame) && !p.load && p.station === STATION.NONE && st.hp[p.slot] > 0)) continue;
        // The anchor stays down while somebody is over the side for it.
        if (sim.anchor > 0.6 && this.minds.some((m) => m.job?.id === JOB.SWIM && m.at === i)) continue;
        near = far; at = i;
      }
      if (at !== this.errandAt) { this.errandAt = at; this.idled = sim.speed <= 1; this.errandSince = this.now; }
      // Long enough at one thing: leave it.
      if (at >= 0 && this.now - this.errandSince > 75) { this.lootGiven.set(at, this.now + 150); this.errandAt = -1; at = -1; }
      if (at >= 0) { const a = st.loot[at]; helm.errand = { x: a.x, z: a.z, doing: HELM.SALVAGE }; this.idleFor = 0; return; }
    }
    if (loot && !helm.bent) this.voyage();
  }
  /** Told to go looting, with nothing at hand: the X, then the trader. */
  private voyage(): void {
    const { st, helm, haul, def, sim } = this.world, chest = haul.chest;
    this.idleFor += 0.4;
    // Everyone must be aboard, and no hands full.
    for (const p of this.folk) if (!onShip(p.frame) || this.carried(p)) { this.idleFor = 0; return; }
    // Between one armful and the next he is aboard with his hands free, and far from done.
    if (this.minds.some((m) => m.job && LOOTING.includes(m.job.id)) || this.idleFor < 2) { if (this.idleFor >= 2) this.idleFor = 0; return; }
    const here = helm.docked(def, sim);
    if (chest.kind && chest.frame === FRAME.LAND && chest.deep && here !== digSite(st.site).isle) { this.idleFor = 0; return helm.go(digSite(st.site).isle, false); }
    let goods = false;
    for (const a of st.loot) if (a.kind && a.kind !== LOOT.FRUIT && a.kind !== LOOT.PLANKS && !a.kept && !a.by && a.frame === FRAME.SHIP) goods = true;
    if (goods && here !== TRADER) { this.idleFor = 0; return helm.go(TRADER, false); }
  }
  /** What Bo is about, for the display: one of HELM. */
  shown(): number {
    const what = SHOWN[this.mindOf(BO)?.job?.id ?? 0], { helm, sim, def } = this.world;
    if (what !== undefined) return what;
    if (helm.fights(sim, this.prey)) return helm.fighting;
    // Between the wheel and the capstan he is still about the voyage he was sent on.
    if (helm.bent) return helm.arriving(def, sim) ? HELM.MOORING : sim.anchor > 0.02 ? HELM.CASTING : HELM.SAILING;
    return HELM.WAITING;
  }
  /** What each mate was told and is about, for whoever gives the orders. */
  private report(): void {
    const { st } = this.world;
    for (const m of this.minds) {
      const i = m.p.slot, told = m.saving && (m.order === ORDER.MEND || m.order === ORDER.BAIL) ? ORDER.SAVE : m.order;
      const doing = m.p.slot === BO ? this.shown() : SHOWN[m.job?.id ?? 0] ?? (m.p.station === STATION.HELM ? HELM.SAILING : HELM.WAITING);
      if (st.told[i] !== told) st.told[i] = told;
      if (st.doing[i] !== doing) st.doing[i] = doing;
    }
  }
  get full(): boolean { return this.world.st.food >= FOOD.most; }

  /** Are any of a raider's men on our deck, or is she hauling on a line to it? */
  get trespass(): boolean { return this.world.battle.foes.some((f) => f.sailing && (f.tricks.hooked || f.crew!.fencers.men.some((o, i) => o.over && (f.men >> i & 1) === 1))); }
  /** Bo has the wheel of a ship under way. He keeps it: only an order takes him off, boarders, a friend's life, the anchor, or a ship that leaks with no raider near or is about to go down. */
  private wedded(m: Mind): boolean { return m.p.slot === BO && m.p.station === STATION.HELM && m.job?.id === JOB.STEER && (m.order === ORDER.NONE || m.order === ORDER.HOLD || goesWith(m.order)) && this.world.sim.anchor <= 0.6; }
  /** Was Bo told to stay where he is when that was the wheel? Then he stays at it, and steers. */
  posted(m: Mind): boolean { const s = stationById(this.world.def, STATION.HELM); return m.p.slot === BO && m.order === ORDER.HOLD && onShip(m.post.frame) && !!s && Math.hypot(m.post.x - s.x, m.post.z - s.z) < 1; }
  /** Is there a hired mate aboard and on their feet, to do what Bo would have to leave the wheel for? */
  private get others(): boolean { return this.minds.some((m) => m.p.slot !== BO && !m.down && !m.kept && onShip(m.p.frame)); }
  /** Did she lie still when he first saw the thing he is beside now? Then he may see to it himself, for no ship under way loses her helmsman by it. */
  private idled = false;
  private worth(job: Job): boolean {
    const { helm, sim, def } = this.world;
    switch (job.id) {
      case JOB.STEER: case JOB.WEIGH: case JOB.MOOR: case JOB.RESCUE: case JOB.REVIVE: case JOB.FOLLOW: case JOB.BRING: return true;
      case JOB.FIGHT: return this.trespass;
      case JOB.MEND: case JOB.BAIL: return this.doom < DROWNING || (!this.foe && !this.others);
      // Lying still beside what she was brought to, with nobody else to do it.
      case JOB.HOOK: case JOB.RAISE: return !this.foe && !this.others && this.idled && !!helm.errand && sim.speed < 1.2 && flat(helm.errand, sim) < def.beam + 9;
      default: return false;
    }
  }

  /** Weigh up everything there is to do. */
  private think(m: Mind): void {
    const { st } = this.world, p = m.p;
    this.brings(m);
    if (st.hp[p.slot] <= 0) { m.begin(undefined, -1); return; }
    if (m.saving && (m.order === ORDER.MEND || m.order === ORDER.BAIL) && this.settled(m) && (needs(this) || st.ship.flood > 0.03)) m.order = m.order === ORDER.MEND ? ORDER.BAIL : ORDER.MEND;
    else if (m.order && this.settled(m)) { const was = m.order; m.order = ORDER.NONE; if (was !== ORDER.FIGHT || this.beaten) this.say(m, `did${was}` as Line, 1); }
    let best: Job | undefined, at = -1, top = -Infinity;
    const wanted = ORDERED[m.order], wedded = this.wedded(m), trespass = this.trespass;
    for (const job of JOBS) {
      if (wedded && !this.worth(job)) continue;
      if (!this.free && !job.old) continue;
      if (m === this.gunner && !ON_GUNS.includes(job.id) && !(trespass && job.id === JOB.FIGHT)) continue;
      if (m.kept && (!SAFE.includes(job.id) || (p.load && !job.laden && job.id !== JOB.IDLE))) continue;
      job.seek(this, m, (to, score) => {
        const mine = m.job === job && m.at === to;
        if (!job.shared && !mine && this.claimed(job, to, m)) return;
        if (m.sulking(job, to, this.now)) return;
        if (wanted?.includes(job.id)) score += TOLD;
        if (mine) score += STICK;
        if (score > top) { top = score; best = job; at = to; }
      });
    }
    if (best !== m.job || at !== m.at) m.begin(best, at);
  }

  /** What a mate's hands do this step. */
  hands(p: PlayerSchema, dt: number): readonly PlayerInput[] {
    const m = this.mindOf(p.slot), w = this.world;
    if (!m) return NOTHING;
    const heading = this.heading(p), { body } = m;
    m.stale = true; m.age += dt; m.wait -= dt;
    const hp = w.st.hp[p.slot];
    if (hp <= 0) m.fell = this.now; m.hurt = hp < m.hp ? 0 : m.hurt + dt; m.hp = hp;
    body.begin(p, heading);
    if (m.job?.id !== JOB.FIGHT) body.input.item = ITEM.HANDS;
    if (hp > 0 && p.station !== STATION.DOWN) {
      let who: PlayerSchema | undefined;
      const { job } = m, holds = p.station !== STATION.NONE && !isClimbing(p.station);
      if (isClimbing(p.station)) { if (p.station === STATION.CLIMB_MAST) body.work(0, -1); }
      else if (reflex(this, m, dt)) { if (holds) body.press(BTN.USE); }
      else if (calling(this, m, dt)) { /* what somebody has asked him for */ }
      // A person wants what he is holding: it is theirs, and he finds something else.
      else if (holds && (who = this.wanted(p.station))) { body.press(BTN.USE); this.bumped(p, who); }
      // Hands off the last thing before the next.
      else if (holds && job?.station?.(m.at) !== p.station) body.press(BTN.USE);
      // He has it. Now to carry it, before he thinks of the next.
      else if (job?.fills && p.load && !isBucket(p.load)) { m.begin(undefined, -1); m.think = 0; }
      else if (job && p.load && !job.laden && !m.kept && !isBucket(p.load) && this.putDown(m)) { /* setting it down */ }
      else if (quick(this, m)) { /* a hero's own trick, over in a moment */ }
      else if (job) {
        const how = job.act(this, m, dt);
        apart(this, m);
        if (how === FAIL || body.hopeless) { m.sulk(job, m.at, this.now + SULK * (0.8 + this.random() * 0.5)); m.begin(undefined, -1); }
        else if (how === DONE) m.begin(undefined, -1);
      }
    }
    if (hiding(this, m)) body.input.buttons &= ~BTN.FIRE;
    return body.finish(heading, this.now, dt);
  }
  /** Let go of what he carries, facing inboard so it does not go over the side. True while he is at it. */
  putDown(m: Mind): boolean {
    const { p, body } = m, act = m.handy(this).act;
    if (act === 'drop' || act === 'stow') { body.press(BTN.USE); return true; }
    if (onShip(p.frame)) body.face(p.x > 0 ? -Math.PI / 2 : Math.PI / 2); else body.face(body.input.yaw + 1);
    return act !== '';
  }
  /** Nothing in our way on this heading for so many seconds? */
  clearAhead(seconds: number): boolean {
    const s = this.world.sim, far = Math.max(3, s.speed) * seconds + 12, sin = Math.sin(s.heading), cos = Math.cos(s.heading), wide = this.world.def.beam + 7;
    const hits = (x: number, z: number, r: number): boolean => { const dx = x - s.x, dz = z - s.z, along = clamp(dx * sin + dz * cos, 0, far); return Math.hypot(dx - sin * along, dz - cos * along) < r + wide; };
    return !ROCKS.some((r) => hits(r.x, r.z, r.r)) && !SHOALS.some((r) => hits(r.x, r.z, r.r)) && !ISLANDS.some((i) => hits(i.x, i.z, i.r * 1.1 + 4)) && Math.hypot(s.x + sin * far, s.z + cos * far) < 1040;
  }
}
const NOTHING: readonly PlayerInput[] = [];
/** What may be done with a friend's body while they are away. */
const SAFE: readonly number[] = [JOB.MEND, JOB.BAIL, JOB.HANG, JOB.HOME, JOB.IDLE, JOB.GUN, JOB.REVIVE];
/** What the mate on the guns may still think of: the guns, and a friend's life. */
const ON_GUNS: readonly number[] = [JOB.GUN, JOB.RESCUE, JOB.REVIVE, JOB.HOME, JOB.IDLE];
const LOOTING: readonly number[] = ORDERED[ORDER.LOOT]!;

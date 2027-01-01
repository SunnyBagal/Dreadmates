import { ACE, ACES, GRAND, HP, RAIDER, RAIDERS, GRANDS, HERO, PLAY, SWELL, VERB, clamp, hullHalfWidth, onShip, packAces, shipToWorld, worldToShip, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { MOOD } from './captain.ts';
import { veiled } from './tricks.ts';
import type { Foe, Sim } from './foe.ts';
import type { VoyageState } from './schema.ts';

/** When anybody's last big thing began or will be over: theirs come one at a time, whichever ship they are on. */
export interface Stage { free: number; /** Which raider's ultimate is only waiting for its turn, and until when that holds: nobody slips in before it. */ next?: number; until?: number; /** Which of them had the last turn: the other goes first now. */ last?: number }

/** How they judge: see `worth`. `least`: what anything must be worth to be done at all, where 1 is the very moment for it. `losing`: how much worse off than us she is before they wait for nothing better. `risk`: what it takes off that one of us has a rifle on him. `late`: seconds into a fight after which an ultimate is not kept any longer, and `dying`: nor by one with no more of himself left than this. `fit`: what a man must have left to be taken along on Rook's.
 * Her broadside: how far off it is still worth heating, where nearly all of it strikes, and how square to us she must lie. And metres a second at which we count as slowed. `room`: seconds for which she keeps off for the great wave. `after`: seconds for which the other raider has the next turn, if she wants it. `long`: a long wait, in seconds. */
export const MIND = { least: 0.5, losing: -0.15, risk: 0.3, late: 200, dying: 0.4, fit: 0.55, shot: 56, sure: 34, bears: 0.86, slow: 4, room: 24, after: 1.5, long: 12 } as const;

/** The heroes aboard one raider, and what they are up to. One at a time: first the warning, in which he can be stopped, then the thing itself. */
export class Aces {
  heroes: number[] = []; play: number = PLAY.READY;
  /** Which of them is at it. */
  private which = 0; /** How many of them, from the first on, use a power. */ private able = 0; private left = 0; private rest = ACE.men.map(() => 0); private pause = 0;
  /** It is an ultimate that is being called, or runs. Whether they still have theirs, one between them all, and seconds until they may. */
  private grand = false; private has = false; private due = 0;
  /** Shared by both raiders. */
  stage: Stage = { free: 0 };
  /** So many seconds before any gun of ours can be fired. */
  wets: (seconds: number) => void = () => {};
  /** What share of our guns could go off within a second, and how much better off she is than the ship she fights, below nothing for worse. The battle says. */
  loads: () => number = () => 1; edge: (prey: Sim) => number = () => 0;
  /** How things stand, as her heroes judge them: taken down afresh before anybody decides. */
  private now = { far: 0, mood: 0, /** we lie across the way from her to us */ across: false, /** her broadside bears, and is in use */ fires: false, /** seconds until the first of those guns is loaded */ gun: 0, hidden: false, slow: false, wet: false, loads: 0, losing: false, deck: 0, weakest: 1, over: 0, prize: false };
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  private foe: Foe; private st: VoyageState;
  constructor(st: VoyageState, foe: Foe) { this.st = st; this.foe = foe; }

  /** `gentle`: a crew's very first raider. They meet the faces and the names, one power, and no ultimate. */
  deal(heroes: number[], gentle = false): void { this.heroes = heroes; this.able = gentle ? ACE.gentle : heroes.length; this.play = PLAY.READY; this.which = this.left = this.pause = 0; this.rest = ACE.men.map((_, k) => ACE.first + k * ACE.then); this.grand = false; this.due = GRAND.first; this.has = !gentle && heroes.some((h) => GRANDS[h]); this.show(); }
  /** The man who is at it, or was last. */
  private get man(): number { return ACE.men[this.which]; }
  get hero(): number { return this.heroes[this.which] ?? 0; }
  /** The tests' way to have it now. */
  hasten(): void { this.due = this.pause = 0; }
  /** She is hidden, by Silk or by Smoke. */
  get hidden(): boolean { return this.play === PLAY.ON && (this.hero === HERO.SILK || this.hero === HERO.SMOKE); }
  /** Gale has our wind. */
  get becalms(): boolean { return this.play === PLAY.ON && !this.grand && this.hero === HERO.GALE; }
  /** One of hers has hold of our way, by a line or by the wind. Her gunners know how we will move, and are not put off by it. */
  get leads(): boolean { return this.play === PLAY.ON && !this.grand && (this.hero === HERO.GALE || this.hero === HERO.MARLOW); }
  /** Does this man play one whose power brings him over to us? */
  crosser(i: number): boolean { const h = this.heroes[(ACE.men as readonly number[]).indexOf(i)]; return h === HERO.ROOK || h === HERO.NIX; }
  /** Is this man at it now? */
  at(i: number): boolean { return this.play === PLAY.WARNING && i === this.man; }
  /** This man has been hurt, or held, or blinded. */
  struck(i: number, send: (type: string, m: unknown) => void): void { if (!this.at(i)) return; if (this.grand) this.cry('lost', send); this.end(); send('news', 'trick-spoilt'); }
  private cry(k: 'call' | 'on' | 'lost', send: (type: string, m: unknown) => void): void { send('ult', { t: this.st.t, k, slot: -1, hero: this.hero, foe: this.foe.id, man: this.man }); }
  private end(): void { this.grand = false; this.stage.free = Math.max(this.stage.free, this.st.t + GRAND.apart); this.play = PLAY.READY; this.rest[this.which] = (ACES[this.hero]?.again ?? 0) / this.foe.wit; this.pause = ACE.apart; this.show(); }
  private show(): void { const f = this.st.foes[this.foe.id], n = packAces(this.heroes, this.play, this.which, this.grand); if (f.aces !== n) f.aces = n; }

  /** Once a step, while she is about. `prey` is whom she is after: our ship, or one we have taken from them and sail. */
  step(ours: Sim, def: ShipDef, pose: Pose, quiet: boolean, send: (type: string, m: unknown) => void, dt: number, prey: Sim = ours): void {
    const { foe } = this, { crew } = foe;
    if (!this.heroes.length) return;
    if (!foe.sailing || !crew || foe.adrift || foe.boarded || quiet) { if (this.play) this.end(); return; }
    for (let k = 0; k < this.rest.length; k++) this.rest[k] -= dt; this.pause -= dt;
    const far = Math.hypot(foe.x - ours.x, foe.z - ours.z), off = prey === ours ? far : Math.hypot(foe.x - prey.x, foe.z - prey.z);
    // Whatever the others are up to meanwhile.
    if (off < 120) this.due -= dt;
    const ready = this.play === PLAY.READY, due = this.has && this.due <= 0 && (this.play === PLAY.ON || ready), { stage, st } = this;
    if (ready || due) this.judge(prey, prey !== ours, off);
    const call = due ? this.best(off) : -1;
    if (call >= 0 && !((stage.until ?? 0) > st.t)) { stage.next = foe.id; stage.until = st.t + 0.1; }
    if (ready) {
      if (this.pause > 0 || foe.tricks.warns || st.t < stage.free + (stage.last === foe.id && st.foes.some((o, i) => i !== foe.id && o.is === foe.is) ? MIND.after : 0) || (stage.until ?? 0) > st.t && stage.next !== foe.id) return;
      if (call >= 0) return this.calls(call, send);
      // Of all who could, whoever has most to gain by it, and nobody for too little. What is too little comes down while he waits.
      let best = -1, most = 0;
      for (let k = 0; k < this.able; k++) {
        const h = this.heroes[k];
        if (!ACES[h] || this.rest[k] > 0 || off > ACES[h].near || !this.free(k, h === HERO.ROOK || h === HERO.NIX)) continue;
        const over = this.worth(h, k) - this.bar(-this.rest[k], ACE.patient);
        if (over >= 0 && (best < 0 || over > most)) { best = k; most = over; }
      }
      if (best < 0) return;
      const h = this.heroes[best];
      this.which = best; this.play = PLAY.WARNING; this.left = ACES[h].warn; this.stage.free = this.st.t + this.left + GRAND.apart; stage.last = foe.id; this.show();
      send('news', `ace-${h}`);
      return;
    }
    this.left -= dt;
    const h = this.hero, { lasts } = (this.grand ? GRANDS : ACES)[h];
    if (this.play === PLAY.WARNING) {
      if (!crew.up(this.man)) { if (this.grand) this.cry('lost', send); return this.end(); }
      if (this.left > 0) return;
      if (this.grand) { this.cry('on', send); this.strikes(h, ours, def, pose); } else this.does(h, def, pose, send);
      if (!lasts) return this.end();
      this.play = PLAY.ON; this.left = lasts; this.show();
    }
    if (this.left <= 0 || h === HERO.MARLOW && far > ACE.parts) return this.end();
    if (h === HERO.MARLOW && ours.speed > ACE.tow) ours.speed += (ACE.tow - ours.speed) * (1 - Math.exp(-2 * dt));
    if (!this.grand && h === HERO.GALE && ours.speed > ACE.slow) ours.speed += (ACE.slow - ours.speed) * (1 - Math.exp(-2.5 * dt));
  }
  /** Is this one on his feet, his own master, and aboard her? A hammer or a wheel he can let go of for it, but to cross over he must be at his place. */
  private free(k: number, post = false): boolean { const crew = this.foe.crew!, i = ACE.men[k], m = crew.fencers.men[i]; return crew.up(i) && !crew.plights.on(i, VERB.DAZE) && !m.over && !m.leap && !(post && m.errand) && !m.reel && !crew.fencers.busy(i); }
  /** What is worth doing at all, after so many seconds of waiting: at first only the very moment for it, later anything with some sense in it. Whoever is losing waits for nothing better. */
  private bar(waited: number, patient: number): number { return this.now.losing ? MIND.least : 1 - (1 - MIND.least) * clamp(waited / patient, 0, 1); }
  /** Who should call their one ultimate now: whoever has the best moment for it, or -1. */
  private best(far: number): number {
    if (this.st.calling?.hero) return -1;
    const crew = this.foe.crew!, bar = this.foe.fought > MIND.late ? MIND.least : this.bar(-this.due, GRAND.patient);
    let k = -1, most = 0;
    this.heroes.forEach((h, i) => {
      const g = GRANDS[h]; if (!g || far < g.from || far > g.near || !this.free(i)) return;
      // One who is nearly done for does not take it with him.
      const over = this.grandly(h, i) - (crew.health(ACE.men[i]) < MIND.dying ? MIND.least : bar);
      if (over >= 0 && (k < 0 || over > most)) { k = i; most = over; }
    });
    return k;
  }
  private calls(k: number, send: (type: string, m: unknown) => void): void {
    const g = GRANDS[this.heroes[k]];
    this.which = k; this.grand = true; this.has = false; this.play = PLAY.WARNING; this.left = g.warn;
    this.stage.free = this.st.t + g.warn + g.lasts + GRAND.apart;
    this.show(); this.cry('call', send);
  }
  private judge(prey: Sim, prize: boolean, far: number): void {
    const { foe, now: n } = this, { mood } = foe.captain, crew = foe.crew!, /* In our fog they see neither us nor our deck. */ lost = foe.ruses.lost?.(foe) ?? false, to = Math.atan2(prey.x - foe.x, prey.z - foe.z) - foe.heading, side = Math.sin(to);
    n.far = far; n.mood = mood; n.prize = prize; n.hidden = veiled(foe) > 1; n.slow = prey.speed < MIND.slow; n.across = Math.abs(Math.sin(to + foe.heading - prey.heading)) > 0.7;
    n.fires = !lost && far < MIND.shot && Math.abs(side) > MIND.bears && crew.hands > 0 && mood !== MOOD.AWAY && !foe.tricks.heating && !foe.holds;
    n.gun = Infinity; RAIDER.cannons.forEach((c, g) => { if (c.side * side > 0) n.gun = Math.min(n.gun, foe.guns[g]); });
    n.loads = prize ? 1 : this.loads(); n.wet = !prize && n.loads === 0; n.losing = this.edge(prey) < MIND.losing;
    n.deck = 0; n.weakest = 1; if (!lost) for (const p of this.st.players.values()) if (onShip(p.frame) && this.st.hp[p.slot] > 0) { n.deck++; n.weakest = Math.min(n.weakest, this.st.hp[p.slot] / HP.full); }
    n.over = 0; for (let i = 1; i < crew.fencers.men.length; i++) if (crew.up(i) && crew.fencers.men[i].over) n.over++;
  }
  /** Rook may soon take all of them over with him. He waits for that, but not for ever. */
  private get gathers(): boolean { return this.has && this.heroes.includes(HERO.ROOK) && this.due < 5 && this.due > -GRAND.patient; }
  /** Gale has the great wave to call, and wants more water for it than she keeps for her guns. Not for ever, nor while Rook may take them all over from close by. */
  get room(): boolean { const k = this.has ? this.heroes.indexOf(HERO.GALE) : -1; return k >= 0 && !this.gathers && this.due < 3 && this.due > -MIND.room && !this.st.swell.from && !!this.foe.crew?.up(ACE.men[k]); }
  /** Has one of them who crosses over his power ready, or nearly? */
  private crossing(): boolean { return this.heroes.some((h, k) => (h === HERO.ROOK || h === HERO.NIX) && k < this.able && this.rest[k] < 3 && this.foe.crew!.game(ACE.men[k])) || this.gathers; }
  /** What his power would do just now: 1 is the very moment for it, and under `MIND.least` it would be thrown away. They see what the others have done, on either ship, by how we lie: slowed, or with wet powder. So one sets up the next. */
  private worth(h: number, k: number): number {
    const { foe, now: n } = this, crew = foe.crew!, man = ACE.men[k], { open } = foe.hurts, parting = n.mood === MOOD.BOARD || n.mood === MOOD.RAKE || n.mood === MOOD.AWAY;
    // Somebody has a rifle on him: one hit would stop it.
    const risk = crew.aimedAt(man) ? MIND.risk : 0;
    switch (h) {
      // Her next balls must be fired, and strike: not from far off, nor out of her own smoke, nor while she holds her fire.
      case HERO.EMBER: return !n.fires || n.hidden || foe.tricks.hot ? 0 : 0.8 + (n.slow ? 0.3 : 0) + (n.far < MIND.sure ? 0.2 : 0) - risk;
      // Her broadside comes right after it, so it is worth most while that is far from loaded, or red hot.
      case HERO.MARLOW: return n.prize || n.hidden || n.slow && !foe.tricks.hot || !n.fires && n.mood !== MOOD.BOARD ? 0 : 0.6 + (foe.tricks.hot ? 0.4 : 0) + (n.gun > ACES[h].warn + 1 ? 0.3 : 0) + (n.mood === MOOD.BOARD || n.mood === MOOD.CLOSE ? 0.3 : 0) - risk;
      // Only if there is powder to wet, and we could see to shoot.
      case HERO.JUNO: return n.prize || n.loads < 0.5 || n.hidden ? 0 : 0.6 + (parting || n.over || this.crossing() ? 0.4 : 0) + (open > 2 ? 0.2 : 0) - risk;
      // Nobody runs from her, nor after her, nor turns his stern out of her way.
      case HERO.GALE: return n.prize || n.slow ? 0 : 0.5 + (parting ? 0.5 : 0) + (foe.tricks.hot && n.fires ? 0.4 : 0) - risk;
      // What hides her spoils her own gunners' aim as well. So it is for when they are silent or have just gone off, and our guns are not. After a long wait most of the time between two broadsides will do.
      case HERO.SILK: case HERO.SMOKE: return n.wet || n.hidden || n.fires && !foe.gag && n.gun < ACES[h].warn + (this.rest[k] < -MIND.long ? 1.5 : 3.5) && open < 4 ? 0 : 0.5 + (parting ? 0.5 : 0) + (open > 2 || foe.flood > 0.25 ? 0.3 : 0) + (n.fires && n.gun > 7 ? 0.3 : 0) - risk;
      case HERO.TULLY: return !open ? 0 : open >= ACE.shut ? 1 : (open > 1 ? 0.7 : MIND.least) + (foe.flood > 0.2 ? 0.3 : 0);
      case HERO.SAFFRON: { let gives = 0; crew.fencers.men.forEach((_, i) => { if (crew.up(i)) gives += Math.min(ACE.soup, (1 - crew.health(i)) * RAIDERS.health); }); return gives < 25 ? 0 : 0.4 + gives / 150; }
      // To somebody who stands there: best to one alone, or hurt, or whose guns are wet, or behind another of hers. And not by himself while he could soon take the rest along.
      case HERO.ROOK: case HERO.NIX: return n.prize || !n.deck || h === HERO.ROOK && this.gathers || !(foe.raw || crew.game(man)) ? 0 : 0.6 + (n.weakest < 0.6 ? 0.3 : 0) + (n.over || n.mood === MOOD.BOARD ? 0.3 : 0) + (n.wet ? 0.3 : 0) + (n.fires ? 0 : 0.2) + (n.deck < 2 ? 0.1 : 0) - (n.deck > 3 ? 0.1 : 0) - (crew.hands < 2 ? 0.2 : 0) - risk;
      default: return 0;
    }
  }
  /** The same for an ultimate. */
  private grandly(h: number, k: number): number {
    const { foe, now: n, st } = this, crew = foe.crew!, { men } = crew.fencers, { open } = foe.hurts, weak = st.hull < 0.7 || n.loads < 0.5, risk = crew.aimedAt(ACE.men[k]) ? MIND.risk : 0;
    if (h === HERO.TULLY) return open < 3 ? 0 : 0.5 + (open - 3) * 0.15 + (foe.flood > 0.3 ? 0.35 : 0);
    if (h === HERO.EMBER) return !n.fires || n.hidden || n.far > MIND.sure + 8 ? 0 : 0.6 + (n.slow ? 0.2 : 0) + (weak ? 0.2 : 0) + (n.far < MIND.sure ? 0.2 : 0) - risk;
    // The more of them are down the better, but one of them must be left to cook.
    if (h === HERO.SAFFRON) { let down = 0, hurt = 0; men.forEach((m, i) => { if (crew.up(i)) hurt += 1 - crew.health(i); else if (!m.over) down++; }); return !down && hurt < 1.2 ? 0 : down * 0.5 + hurt * 0.3; }
    if (h === HERO.ROOK) { let fit = 0; for (let i = 1; i < men.length; i++) if (crew.up(i) && crew.health(i) > MIND.fit && !men[i].over && !men[i].leap && !men[i].reel) fit++; return n.prize || !n.deck || fit < 2 ? 0 : 0.5 + fit * 0.1 + (n.weakest < 0.6 ? 0.25 : 0) + (n.wet ? 0.25 : 0) + (n.deck < 3 ? 0.2 : 0) - risk; }
    // It rolls a ship over that lies across it, and her own captain has room to turn.
    if (h === HERO.GALE) return n.prize || st.swell.from ? 0 : 0.7 + (n.across ? 0.3 : 0) + (n.mood === MOOD.AWAY || weak ? 0.3 : 0) - risk;
    return 0;
  }
  private strikes(h: number, ours: Sim, def: ShipDef, pose: Pose): void {
    const { foe } = this, crew = foe.crew!;
    if (h === HERO.ROOK) { let n = 0; for (let i = 1; i < ACE.men.length; i++) { const m = crew.fencers.men[i]; if (crew.up(i) && crew.health(i) > MIND.fit && !m.over && !m.leap && !m.reel) this.crosses(i, def, pose, (n++ - 1) * 3.2); } }
    if (h === HERO.EMBER) { foe.tricks.hot = GRAND.balls; foe.guns.fill(0); }
    if (h === HERO.TULLY) for (let w = foe.hurts.worst(), n = 0; w && n < 20; w = foe.hurts.worst(), n++) foe.hurts.patch(w, 99);
    if (h === HERO.SAFFRON) crew.rouse(GRAND.up);
    if (h === HERO.GALE) { const dir = Math.atan2(ours.x - foe.x, ours.z - foe.z), on = SWELL.off + GRAND.ahead; Object.assign(this.st.swell, { x: foe.x + Math.sin(dir) * on, z: foe.z + Math.cos(dir) * on, dir, from: this.st.t }); }
  }
  /** On a rope from her deck to ours, `along` metres from where it would have put him. */
  private crosses(i: number, def: ShipDef, pose: Pose, along = 0, under = 0): void {
    const { p } = this.foe.crew!.fencers.men[i], w = shipToWorld(this.foe.pose, p.x, p.y, p.z, this.w), l = worldToShip(pose, w.x, w.y, w.z, w), z = Math.min(def.bow - 3.5, Math.max(def.stern + 4, l.z + along));
    this.foe.crew!.fencers.launch(i, true, l, Math.sign(l.x) * (hullHalfWidth(def, z) - 1.1), def.deck, z, under);
  }
  private does(h: number, def: ShipDef, pose: Pose, send: (type: string, m: unknown) => void): void {
    const { foe } = this, crew = foe.crew!, i = this.man;
    if (h === HERO.EMBER) foe.tricks.hot = Math.max(foe.tricks.hot, ACE.hot);
    if (h === HERO.TULLY) for (let n = 0; n < ACE.shut; n++) { const w = foe.hurts.worst(); if (w) foe.hurts.patch(w, 99); }
    if (h === HERO.SAFFRON) crew.feed(ACE.soup);
    if (h === HERO.ROOK) this.crosses(i, def, pose);
    if (h === HERO.MARLOW) for (let g = 0; g < foe.guns.length; g++) foe.guns[g] = Math.min(foe.guns[g], ACE.follow);
    // Aft of where anybody looks for him.
    if (h === HERO.NIX) this.crosses(i, def, pose, -4, ACE.dive);
    if (h === HERO.JUNO) { this.wets(ACE.wet); send('news', 'figs'); }
  }
}

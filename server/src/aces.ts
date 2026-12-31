import { ACE, ACES, GRAND, GRANDS, HERO, PLAY, SWELL, VERB, hullHalfWidth, onShip, packAces, shipToWorld, worldToShip, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { MOOD } from './captain.ts';
import type { Foe, Sim } from './foe.ts';
import type { VoyageState } from './schema.ts';

/** When anybody's last big thing began or will be over: theirs come one at a time, whichever ship they are on. */
export interface Stage { free: number }

/** The heroes aboard one raider, and what they are up to. One at a time: first the warning, in which he can be stopped, then the thing itself. */
export class Aces {
  heroes: number[] = []; play: number = PLAY.READY;
  /** Which of them is at it. */
  private which = 0; /** How many of them, from the first on, use a power. */ private able = 0; private left = 0; private rest = ACE.men.map(() => 0); private pause = 0;
  /** It is an ultimate that is being called, or runs. Which of them has one, or -1, and seconds until they may. */
  private grand = false; private has = -1; private due = 0;
  /** Shared by both raiders. */
  stage: Stage = { free: 0 };
  /** So many seconds before any gun of ours can be fired. */
  wets: (seconds: number) => void = () => {};
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  private foe: Foe; private st: VoyageState;
  constructor(st: VoyageState, foe: Foe) { this.st = st; this.foe = foe; }

  /** `gentle`: a crew's very first raider. They meet the faces and the names, one power, and no ultimate. */
  deal(heroes: number[], gentle = false): void { this.heroes = heroes; this.able = gentle ? ACE.gentle : heroes.length; this.play = PLAY.READY; this.which = this.left = this.pause = 0; this.rest = ACE.men.map((_, k) => ACE.first + k * ACE.then); this.grand = false; this.due = GRAND.first; const able = heroes.map((_, k) => k).filter((k) => GRANDS[heroes[k]]); this.has = able.length && !gentle ? able[(heroes.reduce((n, h) => n * 11 + h, 0)) % able.length] : -1; this.show(); }
  /** The man who is at it, or was last. */
  private get man(): number { return ACE.men[this.which]; }
  get hero(): number { return this.heroes[this.which] ?? 0; }
  /** Which hero of hers still has an ultimate to call, or 0. */
  get grandest(): number { return this.heroes[this.has] ?? 0; }
  /** The tests' way to have it now. */
  hasten(): void { this.due = this.pause = 0; }
  /** She is hidden, by Silk or by Smoke. */
  get hidden(): boolean { return this.play === PLAY.ON && (this.hero === HERO.SILK || this.hero === HERO.SMOKE); }
  /** Gale has our wind. */
  get becalms(): boolean { return this.play === PLAY.ON && !this.grand && this.hero === HERO.GALE; }
  /** Does this man play one whose power brings him over to us? */
  crosser(i: number): boolean { const h = this.heroes[(ACE.men as readonly number[]).indexOf(i)]; return h === HERO.ROOK || h === HERO.NIX; }
  /** Is this man at it now? */
  at(i: number): boolean { return this.play === PLAY.WARNING && i === this.man; }
  /** This man has been hurt, or held, or blinded. */
  struck(i: number, send: (type: string, m: unknown) => void): void { if (!this.at(i)) return; if (this.grand) this.cry('lost', send); this.end(); send('news', 'trick-spoilt'); }
  private cry(k: 'call' | 'on' | 'lost', send: (type: string, m: unknown) => void): void { send('ult', { t: this.st.t, k, slot: -1, hero: this.hero, foe: this.foe.id, man: this.man }); }
  private end(): void { this.grand = false; this.stage.free = Math.max(this.stage.free, this.st.t + GRAND.apart); this.play = PLAY.READY; this.rest[this.which] = (ACES[this.hero]?.again ?? 0) / this.foe.wit; this.pause = ACE.apart; this.show(); }
  private show(): void { const f = this.st.foes[this.foe.id], n = packAces(this.heroes, this.play, this.which, this.grand); if (f.aces !== n) f.aces = n; }

  /** Once a step, while she is about. */
  step(ours: Sim, def: ShipDef, pose: Pose, quiet: boolean, send: (type: string, m: unknown) => void, dt: number): void {
    const { foe } = this, { crew } = foe;
    if (!this.heroes.length) return;
    if (!foe.sailing || !crew || foe.adrift || foe.boarded || quiet) { if (this.play) this.end(); return; }
    for (let k = 0; k < this.rest.length; k++) this.rest[k] -= dt; this.pause -= dt;
    const far = Math.hypot(foe.x - ours.x, foe.z - ours.z);
    if (this.play === PLAY.READY) {
      if (far < 120) this.due -= dt;
      if (this.pause > 0 || foe.tricks.warns || this.st.t < this.stage.free) return;
      if (this.calls(far, send)) return;
      for (let k = 0; k < this.able; k++) {
        const h = this.heroes[k];
        if (!ACES[h] || this.rest[k] > 0 || far > ACES[h].near || !this.free(k) || !this.wants(h) || !this.ripe(h, k)) continue;
        this.which = k; this.play = PLAY.WARNING; this.left = ACES[h].warn; this.stage.free = this.st.t + this.left + GRAND.apart; this.show();
        send('news', `ace-${h}`);
        return;
      }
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
  /** Is this one on his feet at his place, with nothing else to do? */
  private free(k: number): boolean { const crew = this.foe.crew!, i = ACE.men[k], m = crew.fencers.men[i]; return crew.up(i) && !crew.plights.on(i, VERB.DAZE) && !m.over && !m.leap && !m.errand && !m.reel && !crew.fencers.busy(i); }
  /** Their one ultimate, once there is something to be had by it. Whoever has it falls, and another takes it up. */
  private calls(far: number, send: (type: string, m: unknown) => void): boolean {
    if (this.has < 0 || this.due > 0 || this.st.calling?.hero) return false;
    if (!this.foe.crew!.up(ACE.men[this.has])) this.has = this.heroes.findIndex((h, k) => GRANDS[h] && this.foe.crew!.up(ACE.men[k]));
    const k = this.has, h = this.heroes[k], g = GRANDS[h];
    if (!g || far < g.from || far > g.near || !this.free(k) || !this.worth(h)) return false;
    this.which = k; this.grand = true; this.has = -1; this.play = PLAY.WARNING; this.left = g.warn;
    this.stage.free = this.st.t + g.warn + g.lasts + GRAND.apart;
    this.show(); this.cry('call', send);
    return true;
  }
  /** Is this the moment for it? */
  private worth(h: number): boolean {
    const { foe } = this, crew = foe.crew!, n = crew.fencers.men.length, hurt = crew.fencers.men.reduce((s, _, i) => s + 1 - crew.health(i), 0);
    if (h === HERO.TULLY) return foe.hurts.open > 2;
    if (h === HERO.SAFFRON) return hurt > n * 0.2;
    if (h === HERO.ROOK) return this.wants(h) && crew.hands > 1;
    if (h === HERO.GALE) return !this.st.swell.from;
    return true;
  }
  private strikes(h: number, ours: Sim, def: ShipDef, pose: Pose): void {
    const { foe } = this, crew = foe.crew!;
    if (h === HERO.ROOK) { let n = 0; for (let i = 1; i < ACE.men.length; i++) { const m = crew.fencers.men[i]; if (crew.up(i) && !m.over && !m.leap && !m.reel) this.crosses(i, def, pose, (n++ - 1) * 3.2); } }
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
  /** They work together: what hides her or slows us is kept for when she comes in to board, crosses our stern or runs to mend. Not for ever. */
  private ripe(h: number, k: number): boolean {
    if (h !== HERO.SILK && h !== HERO.SMOKE && h !== HERO.GALE || this.rest[k] < -ACE.patient) return true;
    const { mood } = this.foe.captain;
    return mood === MOOD.BOARD || mood === MOOD.RAKE || mood === MOOD.AWAY;
  }
  /** Is there any point in it now? */
  private wants(h: number): boolean {
    const { foe } = this, crew = foe.crew!;
    if (h === HERO.TULLY) return foe.hurts.open > 0;
    if (h === HERO.SAFFRON) return crew.fencers.men.some((_, i) => crew.up(i) && crew.health(i) < 0.75);
    // Not to an empty deck, nor half dead.
    if (h === HERO.ROOK || h === HERO.NIX) return (foe.raw || crew.game(ACE.men[this.heroes.indexOf(h)])) && [...this.st.players.values()].some((p) => onShip(p.frame) && this.st.hp[p.slot] > 0);
    return true;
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

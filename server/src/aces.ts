import { ACE, ACES, HERO, PLAY, VERB, hullHalfWidth, onShip, packAces, shipToWorld, worldToShip, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import type { Foe, Sim } from './foe.ts';
import type { VoyageState } from './schema.ts';

/** The two heroes aboard one raider, and what they are up to. One at a time: first the warning, in which he can be stopped, then the thing itself. */
export class Aces {
  heroes: number[] = []; play: number = PLAY.READY;
  /** Which of the two is at it. */
  private which = 0; private left = 0; private rest = [0, 0]; private pause = 0;
  private w: Vec3 = { x: 0, y: 0, z: 0 };
  private foe: Foe; private st: VoyageState;
  constructor(st: VoyageState, foe: Foe) { this.st = st; this.foe = foe; }

  deal(heroes: number[]): void { this.heroes = heroes; this.play = PLAY.READY; this.which = this.left = this.pause = 0; this.rest = [ACE.first, ACE.first + 5]; this.show(); }
  get hero(): number { return this.heroes[this.which] ?? 0; }
  /** She is hidden by Silk. */
  get hidden(): boolean { return this.play === PLAY.ON && this.hero === HERO.SILK; }
  /** Gale has our wind. */
  get becalms(): boolean { return this.play === PLAY.ON && this.hero === HERO.GALE; }
  /** Is this man at it now? */
  at(i: number): boolean { return this.play === PLAY.WARNING && i === ACE.man + this.which; }
  /** This man has been hurt, or held, or blinded. */
  struck(i: number, send: (type: string, m: unknown) => void): void { if (this.at(i)) { this.end(); send('news', 'trick-spoilt'); } }
  private end(): void { this.play = PLAY.READY; this.rest[this.which] = ACES[this.hero]?.again ?? 0; this.pause = ACE.apart; this.show(); }
  private show(): void { const f = this.st.foes[this.foe.id], n = packAces(this.heroes[0] ?? 0, this.heroes[1] ?? 0, this.play, this.which); if (f.aces !== n) f.aces = n; }

  /** Once a step, while she is about. */
  step(ours: Sim, def: ShipDef, pose: Pose, quiet: boolean, send: (type: string, m: unknown) => void, dt: number): void {
    const { foe } = this, { crew } = foe;
    if (!this.heroes.length) return;
    if (!foe.sailing || !crew || foe.adrift || foe.boarded || quiet) { if (this.play) this.end(); return; }
    this.rest[0] -= dt; this.rest[1] -= dt; this.pause -= dt;
    if (this.play === PLAY.READY) {
      if (this.pause > 0 || foe.tricks.warns) return;
      const far = Math.hypot(foe.x - ours.x, foe.z - ours.z);
      for (let k = 0; k < this.heroes.length; k++) {
        const i = ACE.man + k, h = this.heroes[k], m = crew.fencers.men[i];
        if (this.rest[k] > 0 || far > ACES[h].near || !crew.up(i) || crew.plights.on(i, VERB.DAZE) || m.over || m.leap || m.errand || m.reel || crew.fencers.busy(i) || !this.wants(h)) continue;
        this.which = k; this.play = PLAY.WARNING; this.left = ACES[h].warn; this.show();
        send('news', `ace-${h}`);
        return;
      }
      return;
    }
    this.left -= dt;
    const h = this.hero;
    if (this.play === PLAY.WARNING) {
      if (!crew.up(ACE.man + this.which)) return this.end();
      if (this.left > 0) return;
      this.does(h, def, pose);
      if (!ACES[h].lasts) return this.end();
      this.play = PLAY.ON; this.left = ACES[h].lasts; this.show();
    }
    if (this.left <= 0) return this.end();
    if (h === HERO.GALE && ours.speed > ACE.slow) ours.speed += (ACE.slow - ours.speed) * (1 - Math.exp(-2.5 * dt));
  }
  /** Is there any point in it now? */
  private wants(h: number): boolean {
    const { foe } = this, crew = foe.crew!;
    if (h === HERO.TULLY) return foe.hurts.open > 0;
    if (h === HERO.SAFFRON) return crew.fencers.men.some((_, i) => crew.up(i) && crew.health(i) < 0.75);
    // Not to an empty deck.
    if (h === HERO.ROOK) return [...this.st.players.values()].some((p) => onShip(p.frame) && this.st.hp[p.slot] > 0);
    return true;
  }
  private does(h: number, def: ShipDef, pose: Pose): void {
    const { foe } = this, crew = foe.crew!, i = ACE.man + this.which;
    if (h === HERO.EMBER) foe.tricks.hot = Math.max(foe.tricks.hot, ACE.hot);
    if (h === HERO.TULLY) for (let n = 0; n < ACE.shut; n++) { const w = foe.hurts.worst(); if (w) foe.hurts.patch(w, 99); }
    if (h === HERO.SAFFRON) crew.feed(ACE.soup);
    if (h === HERO.ROOK) {
      const { p } = crew.fencers.men[i], w = shipToWorld(foe.pose, p.x, p.y, p.z, this.w), l = worldToShip(pose, w.x, w.y, w.z, w), z = Math.min(def.bow - 3.5, Math.max(def.stern + 4, l.z));
      crew.fencers.launch(i, true, l, Math.sign(l.x) * (hullHalfWidth(def, z) - 1.1), def.deck, z);
    }
  }
}

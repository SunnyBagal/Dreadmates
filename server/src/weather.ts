import { FRAME, STORM, stormAt, stormOver, inHaven, windDirection, type ShipDef } from '@dreadmates/shared';
import type { PlayerSchema, VoyageState } from './schema.ts';

/** When storms come, where lightning strikes, and what it does. The rules are in `shared/src/weather.ts`. */
export class Weather {
  private st: VoyageState;
  private def: ShipDef;
  private hurt: (p: PlayerSchema, by: number) => void;
  private send: (type: string, m: unknown) => void;
  private random: () => number;
  /** When the next one arrives. */
  private next = Infinity;
  /** When the next bolt falls. When our mast is struck in this storm, if it is, and whether it hums already. */
  private bolt = 0; private strike = Infinity; private hums = false; private here = false;

  constructor(st: VoyageState, def: ShipDef, hurt: (p: PlayerSchema, by: number) => void, send: (type: string, m: unknown) => void, random: () => number) {
    this.st = st; this.def = def; this.hurt = hurt; this.send = send; this.random = random;
  }
  /** From now on storms come by themselves. */
  begin(): void { this.next = this.st.t + STORM.first + this.random() * STORM.spread; }
  /** One arrives in so many seconds. */
  call(within: number): void { this.next = this.st.t + within; this.st.front.from = 0; }
  /** Tests: a bolt for the mast, with its warning. */
  aim(): void { this.strike = this.st.t + STORM.hums; }

  /** How hard it should blow, or undefined while no storm is about and the weather is whatever it was last told to be. */
  step(): number | undefined {
    const { st, random } = this, g = st.front;
    this.lightning();
    if (!g.from) {
      if (st.t < this.next - STORM.seen) return undefined;
      Object.assign(g, { from: this.next, dir: windDirection(this.next) + Math.PI, holds: STORM.least + random() * STORM.more });
      this.here = false;
      this.strike = random() < STORM.strikes ? g.from + STORM.build + 10 + random() * (g.holds - 20) : Infinity;
      if (this.next - st.t > 20) this.send('news', 'storm-seen');
    }
    const age = st.t - g.from;
    if (!this.here && age > 12) { this.here = true; this.send('news', 'storm-here'); }
    if (stormOver(age, g.holds)) {
      g.from = 0; this.next = st.t + STORM.calm + random() * STORM.spread;
      this.send('news', 'storm-gone');
      return 0;
    }
    return stormAt(age, g.holds);
  }

  private lightning(): void {
    const { st, random } = this, s = st.ship, age = st.front.from ? st.t - st.front.from : -Infinity, over = st.storm > STORM.thunder, coming = age > -STORM.seen * 0.7 && age < 0;
    if (st.t >= this.strike - STORM.hums && !this.hums && this.strike < Infinity) {
      // Not at a pier or an anchorage, and not a ship that is going down.
      if (!over || inHaven(s.x, s.z) || s.flood >= 1) this.strike = Infinity;
      else { this.hums = true; this.send('news', 'mast-hums'); }
    }
    if (this.hums && st.t >= this.strike) { this.hums = false; this.strike = Infinity; this.hit(); return; }
    if (st.t < this.bolt) return;
    if (!over && !coming) { this.bolt = st.t + 2; return; }
    // Leave the sky quiet round the one that matters.
    if (this.hums || Math.abs(this.strike - st.t) < STORM.apart) { this.bolt = this.strike + STORM.apart; return; }
    const g = coming && !over ? st.front.dir + (random() - 0.5) * 0.9 : random() * 6.283, far = coming && !over ? 650 + random() * 350 : STORM.near + random() ** 1.4 * (STORM.far - STORM.near);
    this.fall(s.x + Math.sin(g) * far, s.z + Math.cos(g) * far, 0);
  }
  private fall(x: number, z: number, mast: number): void {
    this.bolt = this.st.t + STORM.apart + this.random() * (STORM.most - STORM.apart);
    this.send('bolt', { t: this.st.t, x, z, mast });
  }
  /** Down our own mast. */
  private hit(): void {
    const { st, def } = this, m = def.mast, c = Math.cos(st.ship.heading), sin = Math.sin(st.ship.heading);
    this.fall(st.ship.x + sin * m.z, st.ship.z + c * m.z, 1);
    for (const p of st.players.values()) if (p.frame === FRAME.SHIP && st.hp[p.slot] > 0 && p.y > def.deck - 0.6 && Math.hypot(p.x, p.z - m.z) < STORM.reach) this.hurt(p, STORM.harm);
    st.hull = Math.max(0.05, st.hull - STORM.scorch / def.stout);
    this.send('news', 'mast-struck');
  }
}

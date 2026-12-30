import { StateView } from '@colyseus/schema';
import type { Client } from '@colyseus/core';
import { DRAWN, FRAME, LAIR, PIT, RAIDER_SIZE, approach, onFoe, shipToWorld, sightNow, type Pose, type ShipDef, type Vec3 } from '@dreadmates/shared';
import { SEEN, type PlayerSchema, type VoyageState } from './schema.ts';

/**
 * Seconds ahead we judge the light, and metres added for what closes in while a message is on its way.
 * A thing is let go only `keep` metres further out than it was taken up, so one that hovers at the edge is not sent and unsent over and over.
 */
const AHEAD = 2, LEAD = 14, KEEP = 25;
/** The raider's own guns give her away for six seconds, on the compass and to the eye. */
const FLASH = 7;

/** What one player is being sent, beyond what everybody is. */
interface Eyes { view: StateView; foe: boolean; guards: boolean; loot: boolean[] }

/**
 * Sends each player only what they could see: the raider, the guardians, and loot adrift.
 * What the dark, the haze or the distance hides never leaves the server, so nobody can cheat by reading it, and it costs nothing.
 * Everything is sent well before it could be seen, so nothing ever pops in.
 * It works by tags on the owner's fields: taking a tag back deletes the field at the other end. Taking back the object itself would leave a stale copy there.
 */
export class Lookout {
  private eyes = new Map<Client, Eyes>();
  private st: VoyageState;
  private ours: Pose;
  /** The crew may change ships, so this is asked afresh each time. */
  private def: ShipDef;
  private flashed = -99;
  private boarded = false;
  private at: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(st: VoyageState, def: ShipDef, ours: Pose) { this.st = st; this.ours = ours; this.def = def; }

  /** The raider has fired, and everyone sees the flash. */
  flash(): void { this.flashed = this.st.t; }

  /** Before every update, and as soon as someone joins. `calm` is where the storm is heading. Players on a new connection are picked up here by themselves. */
  look(clients: Iterable<Client>, calm: number): void {
    const st = this.st, ahead = approach(st.storm, calm, AHEAD / 25);
    const sight = Math.max(sightNow(st.t, st.storm), sightNow(st.t + AHEAD, ahead)), here = new Set<Client>();
    // Whoever is aboard her is placed by where she is, so then the whole crew must know it.
    this.boarded = false; for (const p of st.players.values()) if (onFoe(p.frame)) this.boarded = true;
    for (const c of clients) {
      here.add(c);
      const p = st.players.get(c.sessionId);
      if (p) this.show(this.open(c), p, sight);
    }
    // Gone, or back on a new connection. Their view must be handed back, or the next one to use it would see what they saw.
    for (const [c, e] of this.eyes) if (!here.has(c)) { e.view.dispose(); this.eyes.delete(c); }
  }

  private open(c: Client): Eyes {
    let e = this.eyes.get(c);
    if (!e) { e = { view: new StateView(), foe: false, guards: false, loot: [] }; c.view = e.view; this.eyes.set(c, e); }
    return e;
  }

  private show(e: Eyes, p: PlayerSchema, sight: number): void {
    // The camera is not in your head: at the wheel it hangs well astern.
    const { st, def } = this, back = (def.bow - def.stern) * 1.15 + 4, me = p.frame === FRAME.SHIP ? shipToWorld(this.ours, p.x, p.y, p.z, this.at) : onFoe(p.frame) ? st.enemy : p, x = me.x, z = me.z;
    const near = (ox: number, oz: number, reach: number, had: boolean): boolean => Math.hypot(ox - x, oz - z) < reach + back + LEAD + (had ? KEEP : 0);

    const foe = st.foe !== 0 && (this.boarded || st.t - this.flashed < FLASH || near(st.enemy.x, st.enemy.z, sight + RAIDER_SIZE, e.foe));
    if (foe !== e.foe) { e.foe = foe; if (foe) e.view.add(st, SEEN.FOE); else e.view.remove(st, SEEN.FOE); }

    const guards = near(LAIR.x, LAIR.z, Math.min(DRAWN.guards, sight + LAIR.r), e.guards);
    if (guards !== e.guards) { e.guards = guards; if (guards) e.view.add(st, SEEN.GUARDS); else e.view.remove(st, SEEN.GUARDS); }

    for (let i = 0; i < st.loot.length; i++) {
      const a = st.loot[i], had = e.loot[i] ?? false;
      // What the map and the crew already know of is no secret: the pit, whatever is ashore, aboard or in someone's arms, and their own lost chest.
      const seen = a.frame !== FRAME.WATER || a.by > 0 || i < PIT || near(a.x, a.z, a.deep ? DRAWN.gulls : Math.min(DRAWN.afloat, sight), had);
      if (seen === had) continue;
      e.loot[i] = seen;
      if (seen) e.view.add(a, SEEN.AFLOAT); else e.view.remove(a, SEEN.AFLOAT);
    }
  }
}

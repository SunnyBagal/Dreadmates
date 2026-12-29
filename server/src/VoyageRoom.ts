import { Room, type Client } from '@colyseus/core';
import {
  BTN, FRAME, LADDERS, MAX_CREW, PATCH_MS, PLAYER, SHIP, SPAWNS, STATION, Sea, TICK_RATE, approach, clamp,
  hullHalfWidth, isClimbing, ladderInReach, railTop, shipPose, shipToWorld, stationInReach, stepPlayer, stepShip, worldToShip,
  type Pose, type ShipState, type Vec3,
} from '@dreadmates/shared';
import { InputSchema, PlayerSchema, ShipSchema, VoyageState } from './schema.ts';

const finite = (v: unknown, lo: number, hi: number, or: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : or;

/** Metres from the ship at which a swimmer may be hauled back aboard. */
const RESCUE_DISTANCE = 25;

export class VoyageRoom extends Room<{ state: VoyageState; input: InputSchema }> {
  maxClients = MAX_CREW;
  patchRate = PATCH_MS;
  state = new VoyageState();
  inputs = this.defineInput(InputSchema, {
    bufferMaxSize: 64,
    sanitize: { mx: [-1, 1], mz: [-1, 1] },
  });

  private sea = new Sea();
  private pose: Pose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 };
  /** Full-precision ship. The synced copy is written from it each step. */
  private sim: ShipState & { turn: number } = { x: 0, z: 0, heading: 0, speed: 0, flood: 0, wheel: 0, sail: 0, trim: 0, anchor: 1, turn: 0 };
  private stormTarget = 0;
  private v: Vec3 = { x: 0, y: 0, z: 0 };
  private w: Vec3 = { x: 0, y: 0, z: 0 };

  onCreate(options: { t?: number; storm?: number; seed?: number } = {}): void {
    // Seed only shifts where in the wind and wave pattern a voyage starts.
    this.state.t = finite(options.t, 0, 1e6, (finite(options.seed, 0, 1e6, Math.random() * 1000) * 7.3) % 3600);
    this.state.ship = new ShipSchema();
    this.stormTarget = finite(options.storm, 0, 1, 0);
    this.state.storm = this.stormTarget;
    this.syncShip();
    this.onMessage('weather', (_c, v: unknown) => { this.stormTarget = finite(v, 0, 1, this.stormTarget); });
    if (process.env.DM_TEST === '1') this.onMessage('test', (c, m: unknown) => this.testCommand(c, (m ?? {}) as Record<string, unknown>));
    this.setFixedTimestep((ctx) => this.step(ctx.dt), TICK_RATE);
  }

  onJoin(client: Client): void {
    const used = new Set([...this.state.players.values()].map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const p = new PlayerSchema();
    p.slot = slot;
    // Unset fields would reach other players as undefined.
    p.yaw = p.pitch = p.ctl = p.ctl2 = p.held = 0;
    p.frame = FRAME.SHIP;
    this.placeOnDeck(p);
    this.state.players.set(client.sessionId, p);
  }
  onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);
  }

  /** Only wired up when the server runs with DM_TEST=1: jumps straight to a situation worth testing. */
  private testCommand(client: Client, m: Record<string, unknown>): void {
    const p = this.state.players.get(client.sessionId), s = this.sim;
    if (!p) return;
    s.sail = finite(m.sail, 0, 1, s.sail);
    s.speed = finite(m.speed, 0, 12, s.speed);
    s.anchor = finite(m.anchor, 0, 1, s.anchor);
    s.trim = finite(m.trim, -1, 1, s.trim);
    s.wheel = finite(m.wheel, -1, 1, s.wheel);
    if (typeof m.storm === 'number') this.state.storm = this.stormTarget = finite(m.storm, 0, 1, 0);
    const station = finite(m.station, 0, 3, 0);
    if (station) { p.station = station; p.ctl = station === STATION.HELM ? s.wheel : station === STATION.SAIL ? s.sail : s.anchor; p.ctl2 = s.trim; }
    if (Array.isArray(m.place)) { this.placeOnDeck(p); p.x = Number(m.place[0]); p.y = Number(m.place[1]); p.z = Number(m.place[2]); }
    if (m.swim) { const w = shipToWorld(this.pose, 9, 0, 0, this.w); p.frame = FRAME.WATER; p.x = w.x; p.y = PLAYER.float; p.z = w.z; p.station = STATION.NONE; }
  }

  private placeOnDeck(p: PlayerSchema): void {
    const s = SPAWNS[p.slot % SPAWNS.length];
    p.frame = FRAME.SHIP;
    p.x = s.x; p.y = SHIP.deck; p.z = s.z;
    p.vx = p.vy = p.vz = 0;
    p.grounded = true;
    p.station = STATION.NONE;
  }

  private step(dt: number): void {
    const st = this.state;
    st.t += dt;
    st.storm = approach(st.storm, this.stormTarget, dt / 25);
    this.sea.set(st.t, st.storm);

    for (const [id, p] of st.players) {
      let n = 0;
      // Normally one input per tick. Late ones may catch up, but a client cannot bank a burst of speed.
      for (const input of this.inputs.get(id)) {
        const fresh = (input.buttons & ~p.held & BTN.USE) !== 0;
        const was = p.station;
        stepPlayer(p, input, dt);
        if (fresh && was === STATION.NONE) this.use(p);
        if (++n >= 4) break;
      }
      this.applyStation(p);
    }
    stepShip(this.sim, st.t, st.storm, dt);
    this.syncShip();

    shipPose(this.sim, this.sim.turn, this.sea, this.pose);
    for (const p of st.players.values()) this.changeFrame(p, dt);
  }

  private use(p: PlayerSchema): void {
    if (p.frame === FRAME.WATER) {
      const l = this.toShip(p);
      const ladder = ladderInReach(l.x, l.y, l.z);
      if (ladder) {
        p.frame = FRAME.SHIP;
        p.x = l.x; p.y = l.y; p.z = l.z;
        p.vx = p.vy = p.vz = 0;
        p.station = ladder.id;
      } else if (Math.hypot(p.x - this.sim.x, p.z - this.sim.z) > RESCUE_DISTANCE) this.placeOnDeck(p);
      return;
    }
    const s = stationInReach(p, p.yaw);
    if (!s || !p.grounded) return;
    for (const o of this.state.players.values()) if (o.station === s.id) return;
    p.station = s.id;
    const ship = this.sim;
    p.ctl = s.id === STATION.HELM ? ship.wheel : s.id === STATION.SAIL ? ship.sail : ship.anchor;
    p.ctl2 = ship.trim;
  }

  private applyStation(p: PlayerSchema): void {
    if (p.station === STATION.HELM) this.sim.wheel = p.ctl;
    else if (p.station === STATION.SAIL) { this.sim.sail = p.ctl; this.sim.trim = p.ctl2; }
    else if (p.station === STATION.CAPSTAN) this.sim.anchor = p.ctl;
  }

  private toShip(p: PlayerSchema): Vec3 {
    return worldToShip(this.pose, p.x, p.y + this.sea.height(p.x, p.z), p.z, this.v);
  }

  /** Only the server moves someone between ship and water. */
  private changeFrame(p: PlayerSchema, dt: number): void {
    if (p.frame === FRAME.SHIP) {
      if (isClimbing(p.station) || p.y > railTop(p.z)) return;
      const out = Math.abs(p.x) > hullHalfWidth(p.z) + 0.15 || p.z < SHIP.stern || p.z > SHIP.bow;
      if (!out) return;
      const w = shipToWorld(this.pose, p.x, p.y, p.z, this.w);
      const y = w.y - this.sea.height(w.x, w.z);
      if (y > 0.1) return;
      const { sin, cos } = { sin: Math.sin(this.sim.heading), cos: Math.cos(this.sim.heading) };
      const vx = cos * p.vx + sin * p.vz + sin * this.sim.speed;
      const vz = -sin * p.vx + cos * p.vz + cos * this.sim.speed;
      p.frame = FRAME.WATER;
      p.x = w.x; p.y = y; p.z = w.z;
      p.vx = vx; p.vz = vz;
      p.grounded = false;
      return;
    }
    // Keep swimmers out of the hull, pushing them to the nearer side.
    const l = this.toShip(p);
    const w = hullHalfWidth(l.z) + PLAYER.radius + 0.1;
    if (l.z < SHIP.stern || l.z > SHIP.bow || Math.abs(l.x) >= w || l.y > 2.5 || l.y < SHIP.keel - 2) return;
    const side = l.x === 0 ? LADDERS[0].side : Math.sign(l.x);
    const push = approach(Math.abs(l.x), w, 14 * dt) * side - l.x;
    p.x += Math.cos(this.sim.heading) * push;
    p.z -= Math.sin(this.sim.heading) * push;
  }

  private syncShip(): void {
    const a = this.state.ship, b = this.sim;
    a.x = b.x; a.z = b.z; a.heading = b.heading; a.speed = b.speed; a.flood = b.flood;
    a.wheel = b.wheel; a.sail = b.sail; a.trim = b.trim; a.anchor = b.anchor;
  }
}

import { FRAME, ITEM, RAIDER, onFoe, clamp, strays, wrapAngle, type PlayerInput, type ShipDef } from '@dreadmates/shared';
import type { PlayerSchema } from '../schema.ts';
import { deckOf, shoreAt, type Net, type Ways } from './way.ts';

/** How fast a mate turns his head and shoulders, in radians a second, and how quickly that builds up. */
const TURN = { most: 6.5, ease: 9, gather: 45 } as const;
/** Seconds of getting nowhere before he tries another way round, and before he gives up. */
const STUCK = { nudge: 0.8, give: 4 } as const;

/**
 * The hands and feet of a mate. The brain says where to go, what to face and which keys to press; this turns it into the same
 * input a person's keyboard makes, one step at a time. All positions are in the frame he is in.
 */
export class Body {
  readonly input: PlayerInput = { mx: 0, mz: 0, yaw: 0, pitch: 0, buttons: 0, item: ITEM.HANDS, aimYaw: 0, aimPitch: 0, seen: 0 };
  /** The room takes a list of inputs from everyone. */
  readonly inputs: readonly PlayerInput[] = [this.input];
  /** Seconds in all of wanting to move and not moving, for the tests. */
  lost = 0;
  /** He has been stuck here so long that it is time to do something else. */
  get hopeless(): boolean { return this.stuck > STUCK.give; }
  private p!: PlayerSchema;
  private wx = 0; private wz = 0;
  private sx = 0; private sz = 0;
  private look: number | undefined;
  private pitch = 0;
  private spin = 0;
  private frame = -1;
  /** Which way the deck he last stood on pointed, or 0. */
  private stood = 0;
  private aimed = false; private wide = { yaw: 0, pitch: 0 };
  private stuck = 0;
  private ax = 0; private az = 0; private since = 0;
  private lx = 0; private lz = 0; private recheck = 0; private goal = -1; private net: Net | undefined;

  /** Before the brain has its say. `heading` is that of the ship he is on, or 0. */
  begin(p: PlayerSchema, heading: number): void {
    this.p = p;
    const i = this.input;
    if (this.frame < 0) i.yaw = p.yaw;
    else if (this.frame !== p.frame) {
      // The way he looks is measured from the ship while he is aboard, and from the world otherwise.
      i.yaw = wrapAngle(i.yaw + this.stood - heading);
      this.goal = -1; this.stuck = 0; this.sx = this.sz = 0;
    }
    this.frame = p.frame; this.stood = heading;
    i.mx = i.mz = i.buttons = 0; i.hands = 0;
    this.wx = this.wz = 0; this.look = undefined; this.pitch = 0; this.aimed = false;
  }
  /** Turn to face this way. */
  face(yaw: number, pitch = 0): void { this.look = yaw; this.pitch = pitch; }
  facing(yaw: number, within = 0.25): boolean { return Math.abs(wrapAngle(yaw - this.input.yaw)) < within; }
  toward(x: number, z: number): number { return Math.atan2(x - this.p.x, z - this.p.z); }
  /** Point a weapon, in the world. `heading` is the ship's if he is aboard, or 0. */
  aim(yaw: number, pitch: number, heading: number): void { this.input.aimYaw = yaw; this.input.aimPitch = pitch; this.face(wrapAngle(yaw - heading), pitch); this.aimed = true; }
  /** A fresh press: let go first if it is still down. True on the step it goes down. */
  press(button: number): boolean { if (this.p.held & button) return false; this.input.buttons |= button; return true; }
  hold(button: number): void { this.input.buttons |= button; }
  /** Move this way at up to `pace`, 1 being a run. No thought about what is in the way. */
  drift(dx: number, dz: number, pace = 1): void { const n = Math.hypot(dx, dz); if (n > 1e-4) { this.wx += dx / n * pace; this.wz += dz / n * pace; } }

  /** Which way he means to go this step. */
  get wishX(): number { return this.wx; }
  get wishZ(): number { return this.wz; }
  /** Others are in the way: slower, and a little to the side. */
  crowd(slow: number, x: number, z: number): void { this.wx = this.wx * slow + x; this.wz = this.wz * slow + z; }

  /** Walk to a spot, round whatever is in the way. True once he is within `near` of it. */
  walk(d: ShipDef, ways: Ways, x: number, y: number, z: number, near: number, pace = 1, dt = 1 / 60): boolean {
    const p = this.p, far = Math.hypot(x - p.x, z - p.z);
    if (far < near && Math.abs(y - p.y) < 0.9) { this.stuck = 0; return true; }
    const net = p.frame === FRAME.SHIP ? deckOf(d) : onFoe(p.frame) ? deckOf(RAIDER) : shoreAt(p.x, p.z);
    const from = net ? net.near(p.x, p.y, p.z) : -1, to = net ? net.near(x, y, z, 2) : -1;
    if (!net || from < 0 || to < 0) { this.steer(x, z, pace, far); this.watch(dt); return false; }
    if ((this.recheck -= dt) <= 0 || this.goal !== to || this.net !== net) {
      const field = ways.to(net, to, from);
      if (!field) { if (ways.never(net, to, from)) this.stuck += dt * 2; return false; }
      this.goal = to; this.net = net; this.recheck = 0.12;
      // As far down the way as he could walk in a straight line.
      let at = from, seen = from;
      for (let k = 0; k < 18; k++) { const on = field.next(at); if (on === at) break; at = on; if (k && (k & 1 || k < 2) && !net.clear(from, p.x, p.z, net.x(at), net.z(at))) break; seen = at; }
      this.lx = net.x(seen); this.lz = net.z(seen);
      if (seen === to || from === to) { this.lx = x; this.lz = z; }
    }
    this.steer(this.lx, this.lz, pace, far);
    this.watch(dt);
    return false;
  }
  private steer(x: number, z: number, pace: number, left: number): void {
    // Nobody runs the last step.
    const ease = Math.min(1, 0.25 + left * 0.9), side = this.stuck > STUCK.nudge ? (Math.floor(this.stuck / 0.7) % 2 ? 1.2 : -1.2) : 0;
    const to = Math.atan2(x - this.p.x, z - this.p.z) + side;
    if (Math.hypot(x - this.p.x, z - this.p.z) > 0.02) this.drift(Math.sin(to), Math.cos(to), pace * ease);
  }
  /** Is he getting anywhere? */
  private watch(dt: number): void {
    this.since += dt;
    if (this.since < 0.4) return;
    const p = this.p, moved = Math.hypot(p.x - this.ax, p.z - this.az);
    if (moved < 0.12) { this.stuck += this.since; this.lost += this.since; } else this.stuck = Math.max(0, this.stuck - this.since * 2);
    this.ax = p.x; this.az = p.z; this.since = 0;
  }
  /** Starting on something new: old troubles are forgotten. */
  fresh(): void { this.stuck = 0; this.since = 0; this.recheck = 0; this.ax = this.p?.x ?? 0; this.az = (this.p?.z ?? 0) + 1; }

  /** After the brain has had its say. */
  finish(heading: number, clock: number, dt: number): readonly PlayerInput[] {
    const i = this.input, going = Math.hypot(this.wx, this.wz), k = 1 - Math.exp(-dt * 12);
    if (going > 1) { this.wx /= going; this.wz /= going; }
    this.sx += (this.wx - this.sx) * k; this.sz += (this.wz - this.sz) * k;
    const pace = Math.hypot(this.sx, this.sz);
    if (this.look === undefined && going > 0.15) this.look = Math.atan2(this.wx, this.wz);
    let turning = 0;
    if (this.look !== undefined) {
      const off = wrapAngle(this.look - i.yaw), rate = clamp(off * TURN.ease, -TURN.most, TURN.most);
      this.spin += clamp(rate - this.spin, -TURN.gather * dt, TURN.gather * dt);
      turning = off;
    } else this.spin *= Math.exp(-dt * 10);
    i.yaw = wrapAngle(i.yaw + this.spin * dt);
    i.pitch += (this.pitch - i.pitch) * (1 - Math.exp(-dt * 8));
    if (pace > 0.02) {
      // He turns into his stride instead of sliding off sideways.
      const slow = this.aimed ? 1 : clamp(1.35 - Math.abs(turning) * 0.5, 0.25, 1), s = Math.sin(i.yaw), c = Math.cos(i.yaw);
      i.mz = clamp((s * this.sx + c * this.sz) * slow, -1, 1);
      i.mx = clamp((s * this.sz - c * this.sx) * slow, -1, 1);
    }
    if (!this.aimed) { i.aimYaw = i.yaw + heading; i.aimPitch = i.pitch; }
    // Struck silly, he shoots as wide as anybody.
    if (this.p.daze) { strays(this.p, this.wide); i.aimYaw = i.aimYaw! + this.wide.yaw; i.aimPitch = i.aimPitch! + this.wide.pitch; }
    i.seen = Math.round(clock * 60) & 0xffff;
    return this.inputs;
  }
  /** At a wheel, an anchor or a gun: the hands do exactly this. */
  work(mx: number, mz: number): void { this.input.mx = mx; this.input.mz = mz; this.sx = this.sz = 0; }
}

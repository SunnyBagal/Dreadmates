import { ACT, FRAME, GRAVITY, LAIR, PLAYER, SWEEP, WIND, blowOf, carried, footing, groundHeight, touches, type Blow } from '@dreadmates/shared';

/** A blow somebody has seen coming: whose, and how long ago it began. */
export interface Threat { g: { kind: number; act: number; part: number; hold: number; out: number; x: number; z: number; yaw: number }; age: number }
export interface Way { x: number; z: number; jump: boolean; /** How much it is expected to hurt all the same. */ cost: number }

const AHEAD = 1.25, STEP = 0.05, WAYS = 12;
/** Stay well off these from the first warning. */
const DREAD: Record<number, number> = { [ACT.WHIRL]: 11, [ACT.RAMPAGE]: 8 };

/** How quickly feet answer on the ground, and in the air. */
const FOOT = Math.min(1, 16 * STEP), AIR = 3.5 * STEP, DRIFT = 0.3 * STEP;
/** Would standing here, going that way, be hurt by it? `dx`, `dz` is a direction, or nothing at all. */
/** Seconds until the first of them lands, by the last few ways looked at. */
let soon = 9;
interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; frame: number; grounded: boolean }
function harm(o: Threat, b: Blow, p: Body, dx: number, dz: number, jump: boolean): number {
  const { g } = o, wind = b.wind + g.hold / 100, now = o.age - wind, wet = p.frame === FRAME.WATER, pace = wet ? PLAYER.swim : PLAYER.walk, foot = footing(g.kind, g.x, g.z), rise = p.y - groundHeight(p.x, p.z);
  let sum = 0, x = p.x, z = p.z, vx = p.vx, vz = p.vz, gx = g.x, gz = g.z, yaw = g.yaw, beat = -1;
  for (let s = STEP; s <= AHEAD; s += STEP) {
    const t = now + s, up = wet ? 0 : p.grounded ? rise + (jump ? Math.max(0, PLAYER.jump * s - GRAVITY * s * s / 2) : 0) : Math.max(0, rise + p.vy * s - GRAVITY * s * s / 2), quick = up > 0.02 ? (dx || dz ? AIR : DRIFT) : FOOT;
    vx += (dx * pace - vx) * quick; vz += (dz * pace - vz) * quick;
    x += vx * STEP; z += vz * STEP;
    const ox = x - gx, oz = z - gz, far = Math.hypot(ox, oz) || 0.01;
    if (g.act === ACT.WHIRL && t > -0.35 && far < WIND.far) { x -= ox / far * WIND.pace * 0.8 * STEP; z -= oz / far * WIND.pace * 0.8 * STEP; }
    // Until it commits itself it turns with you.
    if (t < -b.aim) yaw = Math.atan2(ox, oz);
    if (t < 0) continue;
    if (t > b.strike + STEP) break;
    if (b.beat) { const by = (g.act === ACT.WHIRL ? 1.3 : 4.2) * STEP; if (far > 2) { gx += ox / far * by; gz += oz / far * by; } yaw = Math.atan2(ox, oz); }
    else { const by = carried(g.act, t, b.strike, g.out / 10) - carried(g.act, t - STEP, b.strike, g.out / 10); gx += Math.sin(yaw) * by; gz += Math.cos(yaw) * by; }
    const nth = b.beat ? Math.floor(t / b.beat) : 0;
    if (nth === beat) continue;
    const qx = x - gx, qz = z - gz, sin = Math.sin(yaw), cos = Math.cos(yaw);
    // Give it a hand's breadth more than it needs, and the ground may rise under a jump.
    const hit = (k: number) => touches(g.act, b, Math.min(t, b.strike), (qx * sin + qz * cos) * k, (qx * cos - qz * sin) * k, g.act === ACT.RING || g.act === ACT.REAP || g.act === ACT.FLING ? up - (up > 0 ? 0.25 : 0) : p.y - foot);
    if (hit(1) || hit(0.92)) { beat = nth; soon = Math.min(soon, s); sum += b.hurt * (1.3 - s * 0.4); }
  }
  const dread = DREAD[g.act];
  if (dread && now < b.strike) sum += Math.max(0, dread - Math.hypot(x - gx, z - gz)) * 4;
  return sum;
}
const best: Way = { x: 0, z: 0, jump: false, cost: 0 };
/** The best way out of everything on its way: which way to go, and whether to jump. Nothing, if where they stand is as good as anywhere. */
export function dodge(list: readonly Threat[], p: Body): Way | undefined {
  if (!list.length) return undefined;
  const all = (x: number, z: number, jump: boolean): number => { let c = 0; for (const o of list) { const b = blowOf(o.g.act, o.g.part); if (b) c += harm(o, b, p, x, z, jump); } return c; };
  soon = 9;
  // Jump too soon and you come down on it.
  const stay = all(0, 0, false), jumps = p.grounded && soon < 0.4 && list.some((o) => o.g.act === ACT.RING || o.g.act === ACT.REAP || o.g.act === ACT.FLING);
  if (stay < 1) return undefined;
  best.x = best.z = 0; best.jump = false; best.cost = stay;
  for (let j = 0; j < (jumps ? 2 : 1); j++) for (let k = 0; k <= WAYS; k++) {
    const a = k / WAYS * Math.PI * 2, x = k < WAYS ? Math.sin(a) : 0, z = k < WAYS ? Math.cos(a) : 0;
    let c = all(x, z, j === 1) + (k < WAYS ? 0.5 : 0) + j;
    if (k < WAYS) {
      if (LAIR.posts.some((o) => Math.hypot(o.x - p.x - x * 1.3, o.z - p.z - z * 1.3) < o.r + 0.35)) c += 25;
      if (p.frame === FRAME.LAND && groundHeight(p.x + x * 3, p.z + z * 3) < -0.6) c += 6;
    }
    if (c < best.cost - 1e-6) { best.x = x; best.z = z; best.jump = j === 1; best.cost = c; }
  }
  return best;
}
/** How far off a blow can still matter. */
export const reachOf = (b: Blow, act: number): number => (act === ACT.WHIRL ? WIND.far : act === ACT.RING ? SWEEP.ring + 1 : act === ACT.TURN || act === ACT.FLING ? 8 : b.to + 4);

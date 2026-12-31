import { FOG, clamp, smoothstep, type Vec3 } from '@dreadmates/shared';

/** A cloud as it stands now: its middle, from there to its edge, how thick, 0 to 1, and how much it hides at most from somebody inside. */
export interface Veil { x: number; y: number; z: number; wide: number; high: number; thick: number; veil: number }
/** How fast it closes with the way one looks through it, in shares of its size. */
export const CLOSES = 2.2;

/** How much of whoever is at `b` this cloud hides from an eye at `a`, 0 to 1: the sum the cloud itself is drawn by. From outside it is a skin that nothing shows through. */
export function hides(c: Veil, a: Vec3, b: Vec3): number {
  if (c.thick <= 0) return 0;
  const ox = (a.x - c.x) / c.wide, oy = (a.y - c.y) / c.high, oz = (a.z - c.z) / c.wide, dx = (b.x - a.x) / c.wide, dy = (b.y - a.y) / c.high, dz = (b.z - a.z) / c.wide;
  const q = dx * dx + dy * dy + dz * dz, p = ox * dx + oy * dy + oz * dz, r = ox * ox + oy * oy + oz * oz - 1, root = p * p - q * r;
  if (q < 1e-9 || root <= 0) return 0;
  // From here to there, how much of the way lies in it.
  const s = Math.sqrt(root), way = Math.max(0, Math.min(1, (s - p) / q) - Math.max(0, (-p - s) / q)) * Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), size = Math.min(c.wide, c.high);
  return c.thick * (r > 0 ? smoothstep(0, 0.35, way / size) : c.veil * (1 - Math.exp(-way / size * CLOSES)));
}
/** So much of him gone, and nobody can make out who he is: as much as the great fog hides of a man at the distance its rules say one sees. */
const LOST = 0.8 * (1 - Math.exp(-FOG.sees / FOG.high * CLOSES));
/** How much of a name goes with that much of the man: nothing while he is plain, all of it once he is lost. */
export const unnamed = (hidden: number): number => smoothstep(LOST * 0.4, LOST, clamp(hidden, 0, 1));

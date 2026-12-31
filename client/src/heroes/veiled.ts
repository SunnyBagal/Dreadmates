import { FOG, clamp, smoothstep, type Vec3 } from '@dreadmates/shared';

/** A cloud as it stands now: its middle, from there to its edge, how thick, 0 to 1, and how much it hides at most from somebody inside. */
export interface Veil { x: number; y: number; z: number; wide: number; high: number; thick: number; veil: number }
/** How fast it closes with the way one looks through it, in shares of its size. */
export const CLOSES = 2.2;
/** The great fog: how much its cloud hides at most from somebody inside, and how thick the haze is that comes with it, over everything. Together they hide a ship at seventy metres. */
export const GREAT = { veil: 0.4, haze: 0.029 } as const;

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
/** How much a haze this thick hides of what is so far off, 0 to 1: the sum everything in it is drawn by. */
export const hazed = (thick: number, far: number): number => 1 - Math.exp(-((thick * far) ** 2));
/** Two things that hide him, one behind the other. */
export const both = (a: number, b: number): number => 1 - (1 - a) * (1 - b);
/** So much of him gone, and nobody can make out who he is: as much as the great fog, cloud and haze, hides of a man at the distance its rules say one sees. */
const LOST = both(GREAT.veil * (1 - Math.exp(-FOG.sees / FOG.high * CLOSES)), hazed(GREAT.haze, FOG.sees));
/** How much of a name goes with that much of the man: nothing while he is plain, all of it once he is lost. */
export const unnamed = (hidden: number): number => smoothstep(LOST * 0.4, LOST, clamp(hidden, 0, 1));

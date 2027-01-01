import { BLADE, STROKES, grip, gripAt, rng } from '@dreadmates/shared';

/**
 * The sounds of blades, worked out sample by sample. Nothing here is a recording. The same code runs in the browser and in
 * `tools/ring.mjs`, which writes them to files and measures them.
 */
export const BLADES = ['fall', 'back', 'cleave', 'lunge', 'draw', 'sheathe', 'steel', 'turned', 'wood', 'flesh', 'shell'] as const;
export type BladeSound = (typeof BLADES)[number];
/** Loudest sample of each, 0 to 1. Blows are louder than air. */
const PEAK: Record<BladeSound, number> = { fall: 0.38, back: 0.36, cleave: 0.52, lunge: 0.36, draw: 0.26, sheathe: 0.24, steel: 0.6, turned: 0.7, wood: 0.6, flesh: 0.6, shell: 0.55 };

/** A filter whose pitch can move from one sample to the next. Gives the band round `f`, or everything below it. */
class Filter {
  private a = 0; private b = 0; low = 0;
  private rate: number;
  constructor(rate: number) { this.rate = rate; }
  run(x: number, f: number, q: number): number {
    const g = Math.tan(Math.PI * Math.min(0.45, f / this.rate)), k = 1 / q, h = 1 / (1 + g * (g + k)), v3 = x - this.b, v1 = h * (this.a + g * v3), v2 = this.b + g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.low = v2;
    return v1 * k;
  }
}
/** A struck bar or plate: each part is [pitch in hertz, loudness, seconds until it has all but gone]. */
type Part = readonly [number, number, number];
const ringing = (parts: readonly Part[], t: number): number => { let s = 0; for (const [f, g, d] of parts) s += g * Math.sin(2 * Math.PI * f * t) * Math.exp(-5 * t / d); return s; };
/** Rises to 1 at `top`, from 0 at the start to 0 at the end. */
const bell = (u: number, top: number): number => { if (u <= 0 || u >= 1) return 0; const x = u < top ? u / top : (1 - u) / (1 - top); return x * x * (3 - 2 * x); };

/** How fast the point goes through a stroke, as a share of its quickest, for each sixtieth of a second from the click: from the very path the eye sees and the server cuts with, so the rush is heard as the steel goes by. */
function pace(cut: number): number[] {
  const { wind, sweep } = STROKES[cut], a = grip(), b = grip(), out: number[] = [];
  const at = (n: number): number => { const u = (n - wind) / sweep; return u <= 1 ? Math.max(0, u) : 1 + (1 - Math.exp(-(u - 1) * 1.6)) * 0.62; };
  for (let n = 0; n < wind + sweep + 14; n++) { gripAt(cut, at(n - 0.5), a); gripAt(cut, at(n + 0.5), b); out.push(Math.hypot(...[0, 1, 2].map((k) => b.hand[k] - a.hand[k] + (b.dir[k] - a.dir[k]) * BLADE))); }
  // Air takes a moment to be torn and a longer one to settle, without moving the moment of the rush.
  for (let n = out.length - 2; n >= 0; n--) out[n] = Math.max(out[n], out[n + 1] * 0.66); for (let n = 1; n < out.length; n++) out[n] = Math.max(out[n], out[n - 1] * 0.82);
  const most = Math.max(...out); return out.map((v) => v / most);
}
/**
 * Air torn by an edge. What sings is the wake behind it, so the pitch follows how fast the blade goes, and the loudness much more steeply.
 * `from` and `span` are the pitch at rest and what speed adds. Then how much there is of each: `body` the low whoomph at `low`, `sing` the thin note
 * of the edge, `hiss` the tearing on top, `cloth` the sleeve as the arm draws back.
 */
interface Cut { cut: number; tail: number; from: number; span: number; q: number; body: number; low: number; sing: number; hiss: number; cloth: number }
const CUTS: Record<'fall' | 'back' | 'cleave' | 'lunge', Cut> = {
  fall: { cut: 0, tail: 0.15, from: 240, span: 900, q: 1.7, body: 0.9, low: 150, sing: 0.5, hiss: 0.26, cloth: 0.1 },
  back: { cut: 1, tail: 0.14, from: 320, span: 1300, q: 1.9, body: 0.8, low: 190, sing: 0.6, hiss: 0.24, cloth: 0.08 },
  cleave: { cut: 2, tail: 0.24, from: 130, span: 640, q: 1.4, body: 1.2, low: 92, sing: 0.45, hiss: 0.24, cloth: 0.12 },
  lunge: { cut: 3, tail: 0.14, from: 400, span: 1350, q: 2, body: 0.8, low: 150, sing: 0.5, hiss: 0.24, cloth: 0.2 },
};

/** One of them, a little different for every `seed`. */
export function forge(kind: BladeSound, seed: number, rate = 44100): Float32Array<ArrayBuffer> {
  const r = rng(seed * 7919 + BLADES.indexOf(kind) * 131 + 1), noise = () => r() * 2 - 1, off = (by: number) => 1 + noise() * by;
  const f1 = new Filter(rate), f2 = new Filter(rate), f3 = new Filter(rate);
  const make = (seconds: number, at: (t: number, u: number) => number): Float32Array<ArrayBuffer> => {
    const n = Math.round(seconds * rate), out = new Float32Array(n);
    let most = 1e-9, dc = 0;
    for (let i = 0; i < n; i++) { const x = at(i / rate, i / n); dc += (x - dc) * 0.002; out[i] = x - dc; }
    // No click at either end.
    const edge = Math.round(rate * 0.002), tail = Math.round(rate * 0.012);
    for (let i = 0; i < edge; i++) out[i] *= i / edge;
    for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
    for (let i = 0; i < n; i++) most = Math.max(most, Math.abs(out[i]));
    for (let i = 0; i < n; i++) out[i] *= PEAK[kind] / most;
    return out;
  };
  if (kind === 'fall' || kind === 'back' || kind === 'cleave' || kind === 'lunge') {
    const c = CUTS[kind], { wind, sweep } = STROKES[c.cut], go = pace(c.cut), pitch = off(0.08), flutter = 34 * off(0.3), turn = r() * 6, f4 = new Filter(rate), f5 = new Filter(rate), top = go.indexOf(1) / 60;
    const shiver: Part[] = [1, 2.76, 5.4].map((k, i) => [1120 * k * off(0.03), 1 / (i + 1), 0.24 / (i + 1)]);
    return make((wind + sweep) / 60 + c.tail * off(0.1), (t, u) => {
      const n = Math.min(go.length - 1.001, t * 60), i = Math.floor(n), v = (go[i] + (go[i + 1] - go[i]) * (n - i)) * Math.min(1, (1 - u) * 5), past = t - top;
      // It comes toward the ear and goes away again, and the note drops as it passes.
      const f = (c.from + c.span * v) * pitch * (1 - 0.13 * Math.tanh(past * 30)), x = noise(), beat = 1 + 0.16 * Math.sin(2 * Math.PI * flutter * t + turn);
      const wake = f1.run(x, f, c.q), sing = f2.run(x, f * 2.1, 11), hiss = f4.run(x, 2800 + 2400 * v, 0.9), low = f3.run(x, c.low * (0.7 + v), 1.3), cloth = f5.run(x, 620, 0.9);
      return (wake * 1.5 * v ** 2.2 + sing * 3 * c.sing * v ** 2.6) * beat + hiss * c.hiss * v ** 4 + low * 3.2 * c.body * v ** 1.5 + cloth * c.cloth * bell(t * 60 / wind, 0.5) + (past > 0 ? ringing(shiver, past) * Math.min(1, past * 60) * 0.03 : 0);
    });
  }
  // A cutlass rings like any free bar: its parts stand in the ratios 1, 2.76, 5.4 and 8.93, which is why steel does not sound like a bell.
  const bar = (root: number, long: number, bright: number): Part[] => [1, 2.76, 5.4, 8.93, 13.3].map((k, i) => [root * k * off(0.012), (i ? bright ** i : 0.5) * off(0.25), long / (1 + i * 0.55)] as const).filter(([f]) => f < rate * 0.42);
  if (kind === 'draw' || kind === 'sheathe') {
    const out = kind === 'draw', long = (out ? 0.34 : 0.22) * off(0.06), ring = bar(930 * off(0.03), out ? 0.5 : 0.14, 0.75), grain = 95 * off(0.12);
    const knock: Part[] = [[210 * off(0.08), 1, 0.07], [470 * off(0.08), 0.5, 0.05]];
    return make(long + (out ? 0.42 : 0.14), (t) => {
      const u = t / long, x = noise(), slide = u < 1 ? (out ? 0.25 + 0.75 * u : 1 - 0.6 * u) * Math.min(1, u * 9) * Math.min(1, (1 - u) * 14) : 0;
      // The edge drags over the scabbard's throat: a rough scrape that climbs as more of the blade is free.
      const rough = 0.55 + 0.45 * Math.abs(Math.sin(Math.PI * grain * t * (0.7 + u * 0.6))), f = out ? 1900 + 2900 * Math.min(1, u) : 4100 - 2300 * Math.min(1, u);
      const scrape = (f1.run(x, f, 2.2) + f2.run(x, f * 1.9, 3) * 0.5) * slide * rough, after = t - long * (out ? 0.9 : 0.96);
      return scrape * 1.3 + (after > 0 ? ringing(ring, after) * (out ? 0.16 : 0.05) + (out ? 0 : ringing(knock, after) * 0.75) : 0);
    });
  }
  if (kind === 'steel' || kind === 'turned') {
    // Two blades, not quite alike, a scrape as one slides along the other, and the blow itself. A clean parry rings on.
    const clean = kind === 'turned', a = bar(1180 * off(0.05), clean ? 1.0 : 0.42, clean ? 0.8 : 0.72), b = bar(1430 * off(0.05), clean ? 0.8 : 0.3, 0.68), slip = 0.05 + r() * 0.03;
    return make(clean ? 1 : 0.5, (t) => {
      const x = noise(), hit = f1.run(x, 3600, 0.8) * Math.exp(-t * 170) * 3 + Math.sin(2 * Math.PI * 240 * t) * Math.exp(-t * 60) * 0.7;
      const slide = t < slip + 0.09 ? f2.run(x, 5200 - t * 14000, 3) * Math.min(1, t * 90) * Math.max(0, 1 - t / (slip + 0.09)) : 0;
      return hit + ringing(a, t) * 0.55 + (t > 0.004 ? ringing(b, t - 0.004) * 0.45 : 0) + slide * (clean ? 1.1 : 0.7);
    });
  }
  if (kind === 'wood') {
    const plank: Part[] = [[172 * off(0.08), 1, 0.13], [391 * off(0.08), 0.6, 0.085], [742 * off(0.1), 0.32, 0.05]], ring = bar(1050 * off(0.05), 0.12, 0.6), split = 0.018 + r() * 0.02;
    return make(0.3, (t) => ringing(plank, t) + f1.run(noise(), 1700, 0.8) * Math.exp(-t * 95) * 1.6 + (t > split ? f2.run(noise(), 2900, 2) * Math.exp(-(t - split) * 120) * 0.9 : 0) + ringing(ring, t) * 0.12);
  }
  if (kind === 'shell') {
    const hollow: Part[] = [[318 * off(0.08), 0.9, 0.11], [655 * off(0.08), 0.7, 0.08], [1240 * off(0.1), 0.45, 0.05]], ring = bar(1320 * off(0.05), 0.16, 0.6);
    return make(0.26, (t) => ringing(hollow, t) + f1.run(noise(), 2600, 0.9) * Math.exp(-t * 130) * 1.7 + ringing(ring, t) * 0.18);
  }
  // Coat and body: a thud with hardly any top to it, and cloth giving way.
  const thud = 142 * off(0.1);
  return make(0.26, (t) => { const f = 1 + 0.9 * Math.exp(-t * 45); f1.run(noise(), 900, 0.7); return Math.sin(2 * Math.PI * thud * t * f) * Math.exp(-t * 24) + f1.low * Math.exp(-t * 34) * 2.6 + f2.run(noise(), 1900, 1.2) * bell(t / 0.09, 0.2) * 1.5; });
}

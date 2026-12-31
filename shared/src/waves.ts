import { clamp } from './constants.ts';
import { shelter, shelterGLSL } from './islands.ts';
import { ebb, ebbGLSL } from './tides.ts';
import { PITS, mawAt, noPit, pitGLSL, sunkBy, type Maw, type Pit } from './funnel.ts';
import { footAt, type Tornado } from './tornado.ts';
import { crestAt, noCrest, swellGLSL, swellShape, type Swell } from './swell.ts';

/**
 * The one wave table. The ocean shader, the client and the server all read it.
 * `calm` and `storm` are amplitudes in metres; weather blends between them. Wavelength,
 * direction and speed never change, so weather can shift without the sea jumping.
 */
interface Wave { length: number; dir: number; calm: number; storm: number }
const TABLE: Wave[] = [
  { length: 92, dir: 0.35, calm: 0.34, storm: 1.75 },
  { length: 61, dir: -0.22, calm: 0.27, storm: 1.15 },
  { length: 39, dir: 0.78, calm: 0.18, storm: 0.62 },
  { length: 26, dir: -0.65, calm: 0.13, storm: 0.36 },
  { length: 17.5, dir: 1.25, calm: 0.09, storm: 0.2 },
  { length: 12.1, dir: 0.1, calm: 0.06, storm: 0.12 },
  { length: 8.6, dir: -1.1, calm: 0.045, storm: 0.07 },
  { length: 6.3, dir: 0.6, calm: 0.03, storm: 0.04 },
];
export const WAVE_COUNT = TABLE.length;
const G = 9.81;
export const WAVES = TABLE.map((w) => {
  const k = (Math.PI * 2) / w.length;
  return { ...w, k, dx: Math.sin(w.dir), dz: Math.cos(w.dir), omega: Math.sqrt(G * k) };
});

/** The same table as plain rows of numbers, for `Sea`. */
const DX = Float64Array.from(WAVES, (w) => w.dx), DZ = Float64Array.from(WAVES, (w) => w.dz), KX = Float64Array.from(WAVES, (w) => w.k * w.dx), KZ = Float64Array.from(WAVES, (w) => w.k * w.dz);

export const waveAmplitude = (i: number, storm: number): number =>
  WAVES[i].calm + (WAVES[i].storm - WAVES[i].calm) * clamp(storm, 0, 1);
/** Phase is wrapped here in double precision, so the shader stays accurate in long sessions. */
export const wavePhase = (i: number, t: number): number => (WAVES[i].omega * t) % (Math.PI * 2);

/**
 * GLSL for the summed displacement, unrolled to plain scalar maths. Keeping it scalar lets the
 * unit test run this exact text as JavaScript and compare it with `displace`.
 * Inputs: px, pz, uAmp[], uPhase[], uTide, the great wave's (see `swellGLSL`) and the holes' (see `pitGLSL`). Outputs: ox, oy, oz, the great wave's, and lee, how much of the waves the islands let through here.
 */
export function waveBodyGLSL(): string {
  const f = (n: number) => { const s = n.toPrecision(9); return /[.e]/.test(s) ? s : `${s}.0`; };
  let s = shelterGLSL() + 'float ox = 0.0; float oy = 0.0; float oz = 0.0;\n';
  WAVES.forEach((w, i) => {
    s += `float a${i} = ${f(w.k * w.dx)} * px + ${f(w.k * w.dz)} * pz - uPhase[${i}];\n`;
    s += `float c${i} = cos(a${i}) * uAmp[${i}] * lee;\n`;
    s += `ox -= ${f(w.dx)} * sin(a${i}) * uAmp[${i}] * lee; oz -= ${f(w.dz)} * sin(a${i}) * uAmp[${i}] * lee; oy += c${i};\n`;
  });
  return s + swellGLSL() + pitGLSL() + 'oy += (swell - pit) * lee;\n' + ebbGLSL() + 'oy -= ebb;\n';
}

/** Weather and time folded into the numbers every wave sample needs. */
export class Sea {
  readonly amp = new Float64Array(WAVE_COUNT);
  readonly phase = new Float64Array(WAVE_COUNT);
  t = 0;
  storm = 0;
  /** The great wave, if one was ever called. Hand over the state's own, and `set` keeps up with it. */
  swell: Swell | undefined;
  /** Where that wave is now. */
  readonly crest = noCrest();
  /** Nix's whirlpool, handed over the same way, and every hole in the sea as it is now: hers is the first, a tornado's foot the second. */
  maw: Maw | undefined;
  tornado: Tornado | undefined;
  readonly pits: Pit[] = Array.from({ length: PITS }, noPit);

  set(t: number, storm: number): this {
    this.t = t;
    this.storm = storm;
    for (let i = 0; i < WAVE_COUNT; i++) {
      this.amp[i] = waveAmplitude(i, storm);
      this.phase[i] = wavePhase(i, t);
    }
    crestAt(this.swell, t, this.crest);
    mawAt(this.maw, t, this.pits[0]); footAt(this.tornado, t, this.pits[1]);
    return this;
  }

  /** Where the water particle that rests at (px, pz) is now, relative to rest. */
  displace(px: number, pz: number, out: { x: number; y: number; z: number }): void {
    this.shift(px, pz, out);
    out.y = this.lift(px, pz);
  }

  /** The sideways part of `displace`. Only the waves have one. */
  private shift(px: number, pz: number, out: { x: number; z: number }): void {
    const { amp, phase } = this;
    let x = 0, z = 0;
    for (let i = 0; i < WAVE_COUNT; i++) {
      const s = Math.sin(KX[i] * px + KZ[i] * pz - phase[i]) * amp[i];
      x -= DX[i] * s;
      z -= DZ[i] * s;
    }
    const lee = shelter(px, pz);
    out.x = x * lee; out.z = z * lee;
  }

  /** The upward part: the waves, the great wave, the holes and the tide. */
  private lift(px: number, pz: number): number {
    const { amp, phase, crest, pits } = this;
    let y = 0;
    for (let i = 0; i < WAVE_COUNT; i++) y += Math.cos(KX[i] * px + KZ[i] * pz - phase[i]) * amp[i];
    if (crest.high > 0) y += crest.high * swellShape(crest, px, pz);
    if (pits[0].deep > 0 || pits[1].deep > 0) y -= sunkBy(pits, px, pz);
    return y * shelter(px, pz) - ebb(px, pz, this.t);
  }

  /** Surface height directly above a world position (particles move sideways, so solve for it). It is asked for all the time, so no round works out a part it does not use. */
  height(x: number, z: number): number {
    let px = x, pz = z;
    for (let n = 0; n < 4; n++) {
      this.shift(px, pz, tmp);
      px = x - tmp.x;
      pz = z - tmp.z;
    }
    return this.lift(px, pz);
  }
}
const tmp = { x: 0, z: 0 };

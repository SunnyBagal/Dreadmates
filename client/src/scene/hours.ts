import * as THREE from 'three';
import { clamp, darkness, lerp, smoothstep } from '@dreadmates/shared';

const c = (hex: number) => new THREE.Color(hex);
/** Straight light values, not screen colours. Dark ones have to be given this way: the film curve crushes them. */
const raw = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);

/** Colours of the air and the sea at one hour. `band` lies between horizon and height, `air` is how white things look. */
interface Tint { zenith: THREE.Color; horizon: THREE.Color; band: THREE.Color; sun: THREE.Color; deep: THREE.Color; shallow: THREE.Color; cloud: THREE.Color; cloudShade: THREE.Color; air: THREE.Color }
export type Shade = keyof Tint;
export const SHADES: Shade[] = ['zenith', 'horizon', 'band', 'sun', 'deep', 'shallow', 'cloud', 'cloudShade', 'air'];

const GOLD: Tint = { zenith: c(0x1464b8), horizon: c(0xffb35c), band: raw(0.42, 0.74, 0.78), sun: c(0xffcf86), deep: c(0x065078), shallow: c(0x12bfae), cloud: c(0xffe6c0), cloudShade: c(0xc9857a), air: c(0xffffff) };
const MORNING: Tint = { zenith: c(0x2468b4), horizon: c(0xffc792), band: raw(0.55, 0.74, 0.8), sun: c(0xffdcae), deep: c(0x075276), shallow: c(0x1fbcae), cloud: c(0xffe3d0), cloudShade: c(0xb98a9a), air: c(0xffffff) };
const NOON: Tint = { zenith: c(0x1668c4), horizon: c(0xffe3b4), band: raw(0.42, 0.76, 0.9), sun: c(0xffedc8), deep: c(0x065a88), shallow: c(0x18c8b8), cloud: c(0xfff8ea), cloudShade: c(0xb7a4b6), air: c(0xffffff) };
const DUSK: Tint = { zenith: raw(0.024, 0.055, 0.17), horizon: raw(0.72, 0.21, 0.08), band: raw(0.2, 0.13, 0.24), sun: raw(0.95, 0.24, 0.04), deep: raw(0.004, 0.03, 0.07), shallow: raw(0.01, 0.16, 0.2), cloud: raw(0.5, 0.2, 0.15), cloudShade: raw(0.07, 0.05, 0.12), air: raw(0.42, 0.38, 0.52) };
const FIRST: Tint = { ...DUSK, horizon: raw(0.55, 0.24, 0.16), band: raw(0.16, 0.15, 0.27), cloud: raw(0.42, 0.22, 0.22) };
const NIGHT: Tint = { zenith: raw(0.013, 0.023, 0.058), horizon: raw(0.021, 0.036, 0.07), band: raw(0.017, 0.031, 0.068), sun: raw(0.3, 0.42, 0.62), deep: raw(0.009, 0.021, 0.04), shallow: raw(0.012, 0.06, 0.085), cloud: raw(0.045, 0.066, 0.115), cloudShade: raw(0.012, 0.02, 0.042), air: raw(0.13, 0.19, 0.3) };
const STORM: Tint = { zenith: c(0x1d2c3b), horizon: c(0x6b7f86), band: c(0x6b7f86), sun: c(0xb9c8cb), deep: c(0x0c3541), shallow: c(0x3a9a8e), cloud: c(0x5d6e78), cloudShade: c(0x202d38), air: c(0xffffff) };
/** A storm at night is the same storm with the light taken out of it. */
const BLACK_STORM: Tint = { zenith: raw(0.009, 0.014, 0.026), horizon: raw(0.019, 0.029, 0.045), band: raw(0.017, 0.026, 0.04), sun: raw(0.16, 0.22, 0.32), deep: raw(0.009, 0.02, 0.031), shallow: raw(0.018, 0.06, 0.07), cloud: raw(0.03, 0.042, 0.062), cloudShade: raw(0.008, 0.012, 0.02), air: raw(0.13, 0.18, 0.24) };

/**
 * The day, hour by hour. `up` and `round` place the sun (or, at night, the moon) in degrees, `lit` is how strongly it
 * shines, `rose` how pink the sky is away from it. The light passes from sun to moon while neither shines, so nobody sees it move.
 */
const DAYBOOK: { h: number; tint: Tint; up: number; round: number; lit: number; rose: number }[] = [
  { h: 0, tint: NIGHT, up: 36, round: 20, lit: 1, rose: 0 },
  { h: 4, tint: NIGHT, up: 24, round: 62, lit: 1, rose: 0 },
  { h: 4.9, tint: FIRST, up: 18, round: 70, lit: 0, rose: 0 },
  { h: 4.9, tint: FIRST, up: 2, round: -78, lit: 0, rose: 0 },
  { h: 6, tint: MORNING, up: 9, round: -70, lit: 0.9, rose: 0.7 },
  { h: 7.5, tint: MORNING, up: 18, round: -60, lit: 1, rose: 0.6 },
  { h: 10, tint: NOON, up: 33, round: -36, lit: 1, rose: 0.2 },
  { h: 14, tint: NOON, up: 33, round: 12, lit: 1, rose: 0.2 },
  // The golden evening, held for a good while.
  { h: 16.5, tint: GOLD, up: 19, round: 46, lit: 1, rose: 1 },
  { h: 18, tint: GOLD, up: 15.6, round: 53.8, lit: 1, rose: 1 },
  { h: 19.3, tint: GOLD, up: 9, round: 59, lit: 0.95, rose: 1 },
  { h: 20.8, tint: DUSK, up: 1, round: 66, lit: 0, rose: 0 },
  { h: 20.8, tint: DUSK, up: 15, round: -24, lit: 0, rose: 0 },
  { h: 22, tint: NIGHT, up: 27, round: -4, lit: 1, rose: 0 },
  { h: 24, tint: NIGHT, up: 36, round: 20, lit: 1, rose: 0 },
];

const a = new THREE.Color(), DEG = Math.PI / 180;

/** What the sky is doing at an hour. Filled in place, so asking every frame makes nothing. */
export class Hours {
  readonly tint: Record<Shade, THREE.Color> = Object.fromEntries(SHADES.map((k) => [k, new THREE.Color()])) as Record<Shade, THREE.Color>;
  readonly light = new THREE.Vector3();
  /** 0 by day, 1 in full night. */
  dark = 0;
  lit = 1; rose = 1;
  /** How thick the haze is. */
  haze = 0.001;

  set(hour: number, storm: number): void {
    let i = 0;
    while (i + 2 < DAYBOOK.length && DAYBOOK[i + 1].h <= hour) i++;
    const p = DAYBOOK[i], q = DAYBOOK[i + 1], k = q.h > p.h ? clamp((hour - p.h) / (q.h - p.h), 0, 1) : 1, gale = smoothstep(0.05, 0.85, storm);
    this.dark = darkness(hour);
    for (const s of SHADES) this.tint[s].lerpColors(p.tint[s], q.tint[s], k).lerp(a.lerpColors(STORM[s], BLACK_STORM[s], this.dark), gale);
    const up = lerp(p.up, q.up, k) * DEG, round = lerp(p.round, q.round, k) * DEG;
    this.light.set(Math.sin(round) * Math.cos(up), Math.sin(up), Math.cos(round) * Math.cos(up));
    this.lit = lerp(p.lit, q.lit, k);
    this.rose = lerp(p.rose, q.rose, k);
    // Thickens evenly to the eye, so nothing far away seems to vanish all at once.
    this.haze = Math.exp(lerp(Math.log(0.0011 + gale * 0.0032), Math.log(0.0142 + gale * 0.0026), this.dark ** 1.4));
  }
}

/** The film curve the picture is drawn with (ACES, as Three.js has it). Haze is laid on after it, so its colour must go through it first. */
export function film(o: THREE.Color, exposure: number): THREE.Color {
  const e = exposure / 0.6, r = o.r * e, g = o.g * e, b = o.b * e;
  const fit = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
  const x = fit(0.59719 * r + 0.35458 * g + 0.04823 * b), y = fit(0.076 * r + 0.90834 * g + 0.01566 * b), z = fit(0.0284 * r + 0.13383 * g + 0.83777 * b);
  return o.setRGB(clamp(1.60475 * x - 0.53108 * y - 0.07367 * z, 0, 1), clamp(-0.10208 * x + 1.10813 * y - 0.00605 * z, 0, 1), clamp(-0.00327 * x - 0.07276 * y + 1.07602 * z, 0, 1));
}

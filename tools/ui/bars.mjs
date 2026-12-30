// The bars: swallowtail flags with gold piping around each reading.
import { clamp, fbm, mix, noise, over, sheet, step } from './grain.mjs';
import { S, box } from './metal.mjs';


/** Room round each piece for its shadow and its ends, in page dots. The page needs the same numbers: see look.css. */
export const ROOM = { left: 21, right: 17, top: 11, bottom: 12 };

/** Thin gold edging and a diamond set into the hoist. Leave the measuring windows clear. */
export function frame(long, windows, { seed }) {
  const last = windows.at(-1), deep = last[0] + last[1];
  const out = sheet((long + ROOM.left + ROOM.right) * S, (deep + ROOM.top + ROOM.bottom) * S);
  for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
    const x = (i + .5) / S - ROOM.left, y = (j + .5) / S - ROOM.top, dy = Math.abs(y - deep / 2);
    const k = (j * out.w + i) * 4, grain = noise(x * 1.5, y * 1.5, seed);
    const hem = Math.max(-17 - x, dy - deep / 2 - 5, x - long - 6 - 8 * dy / (deep / 2 + 5));
    if (hem > 3) continue;
    const window = Math.min(...windows.map(([top, h]) => box(x, y, 0, top, long, top + h)));
    const edge = Math.max(hem, -window);
    const weave = .05 + .04 * grain + .025 * Math.sin(x * 3) * Math.sin(y * 3);
    over(out.d, k, .02, .01, 0, step(3, 0, hem) * .7 * step(-2, 0, window));
    over(out.d, k, weave, weave * .72, weave * .62, step(.2, -.2, edge));
    const gem = Math.abs(x + 9) + dy * .76;
    const line = Math.min(Math.abs(hem + 1.6), Math.abs(window - .65), Math.abs(gem - 4.8));
    const shine = .73 + .23 * grain + .18 * Math.sin(x * .08);
    over(out.d, k, clamp(shine * 1.18), shine * .83, shine * .39, step(.82, .39, line));
    over(out.d, k, 1, .19 + .55 * step(1, -2, y - deep / 2), .06, step(3.2, 2.6, gem));
  }
  return out;
}

const PAINTS = {
  // dark, body, light, what shows where it has worn through
  oak: [[0.46, 0.08, 0.015], [0.94, 0.36, 0.045], [1, 0.81, 0.32], [0.18, 0.04, 0.01]],
  // Unfilled water gauge.
  dry: [[0.03, 0.02, 0.02], [0.08, 0.06, 0.05], [0.12, 0.09, 0.08], [0.02, 0.01, 0.01]],
  blood: [[0.26, 0.02, 0.025], [0.62, 0.07, 0.055], [0.93, 0.26, 0.15], [0.14, 0.015, 0.02]],
  weed: [[0.05, 0.17, 0.12], [0.17, 0.43, 0.27], [0.42, 0.7, 0.42], [0.035, 0.1, 0.075]],
  sea: [[0.03, 0.17, 0.26], [0.1, 0.44, 0.56], [0.5, 0.82, 0.84], [0.02, 0.1, 0.17]],
  brass: [[0.31, 0.16, 0.035], [0.76, 0.48, 0.12], [1, 0.8, 0.36], [0.17, 0.085, 0.03]],
};
/** Colour on cloth, with a bright edge and a dark patch behind the lettering. */
export function fill(long, tall, paint, seed, wet = false) {
  const out = sheet(long * S, tall * S), [deep, body, pale] = PAINTS[paint];
  for (let j = 0; j < out.h; j++) for (let i = 0; i < out.w; i++) {
    const x = i / S, y = j / S, v = y / tall, k = (j * out.w + i) * 4;
    const yarn = Math.sin(x * 3.3) * Math.sin(y * 3.3) * .06 + (noise(x * 2, y * 2, seed) - .5) * .12;
    const light = fbm(x * .05, y * .32, seed) * .55 + .52 - v * .45 + yarn;
    const hot = step(.19, 0, v) * .68 + step(.67, .95, light) * .34;
    const shade = tall >= 15 ? mix(.56, 1, step(14, 96, x)) : 1;
    for (let t = 0; t < 3; t++) {
      const c = mix(deep[t], body[t], clamp(light * 1.35));
      out.d[k + t] = clamp(shade * mix(c, pale[t], hot + (wet ? .16 : 0)));
    }
    out.d[k + 3] = 1;
  }
  return out;
}
/** The living end of the fill: a ragged lip that catches the light. It lies just past the end of the paint. */
export function lip(tall, paint, seed) {
  const wide = 8, W = wide * S, H = Math.round(tall * S), out = sheet(W, H), [, body, pale] = PAINTS[paint];
  for (let j = 0; j < H; j++) { const y = j / S, reach = 2.6 + (noise(y * 0.45, 1, seed) - 0.5) * 4 + (noise(y * 1.6, 2, seed) - 0.5) * 2.2; for (let i = 0; i < W; i++) {
    const x = i / S - 3, a = clamp((reach - x) * S * 0.8); if (a <= 0) continue;
    const g = step(-3, reach - 1.2, x), dark = step(reach - 1, reach, x) * 0.35;
    over(out.d, (j * W + i) * 4, ...[0, 1, 2].map((q) => clamp(mix(body[q], Math.min(1, pale[q] * 1.12 + 0.06), g) * (1 - dark))), a * step(-3, -0.5, x));
  } }
  return out;
}

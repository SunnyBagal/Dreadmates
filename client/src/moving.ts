import { HERO } from '@dreadmates/shared';

/**
 * A small moving picture of each move, inked on a scrap of paper: who does what to whom, and what comes of it. Drawn with a pen, so there
 * is nothing to download. Every picture is 120 by 72 and goes round in `LOOP` seconds.
 */
export const LOOP = 3.6;
/** The moment that tells the most, for whoever wants nothing to move. */
export const STILL = 0.62;
type G = CanvasRenderingContext2D;
/** `u` runs from 0 to 1 over the loop. */
type Scene = (g: G, u: number) => void;

const INK = '#2b170c', SEA = '#4f8f96', DEEP = '#2f6b78', OURS = '#f2e3c0', RED = '#b8301f', THEIRS = '#40332c', WOOD = '#93592b', PLANK = '#b98248', FIRE = '#e8761c', GLOW = '#ffc64a', LEAF = '#5c7d3a', BRASS = '#cf9a2f', FUR = '#6b4426';
const TAU = Math.PI * 2;
const at = (u: number, a: number, b: number): number => Math.min(1, Math.max(0, (u - a) / (b - a)));
const ease = (k: number): number => k * k * (3 - 2 * k);
const go = (u: number, a: number, b: number): number => ease(at(u, a, b));
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Up and over: 0 at both ends, 1 half way. */
const hop = (k: number): number => 4 * k * (1 - k);

function line(g: G, wide: number, ink: string, ...p: number[]): void { g.lineWidth = wide; g.strokeStyle = ink; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
function area(g: G, fill: string, ...p: number[]): void { g.fillStyle = fill; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); g.lineWidth = 1.1; g.strokeStyle = INK; g.stroke(); }
function dot(g: G, x: number, y: number, r: number, fill: string, edge = false): void { if (r <= 0) return; g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); if (edge) { g.lineWidth = 1; g.strokeStyle = INK; g.stroke(); } }
/** Draws with everything moved, leaned and sized. */
function put(g: G, x: number, y: number, lean: number, size: number, fn: () => void): void { g.save(); g.translate(x, y); g.rotate(lean); g.scale(size, size); fn(); g.restore(); }
function thin(g: G, a: number, fn: () => void): void { if (a <= 0) return; g.save(); g.globalAlpha *= Math.min(1, a); fn(); g.restore(); }

const wave = (x: number, u: number): number => Math.sin(x * 0.16 + u * TAU * 2) * 1.3;
/** Water from `y` down. `hill` raises it. */
function sea(g: G, u: number, y: number, hill?: (x: number) => number): void {
  g.beginPath(); g.moveTo(-2, 74);
  for (let x = -2; x <= 122; x += 3) g.lineTo(x, y + wave(x, u) - (hill?.(x) ?? 0));
  g.lineTo(122, 74); g.closePath(); g.fillStyle = SEA; g.fill(); g.lineWidth = 1.2; g.strokeStyle = INK; g.stroke();
  g.lineWidth = 0.8; g.strokeStyle = DEEP;
  for (let i = 0; i < 7; i++) { const x = ((i * 37 + u * 24) % 124) - 4, d = y + 8 + ((i * 13) % 16); g.beginPath(); g.moveTo(x, d); g.quadraticCurveTo(x + 4, d - 2, x + 8, d); g.stroke(); }
}
/** A ship from the side, keel at the origin's height, bow to the right. Ours has a pale sail and a red flag, theirs a dark sail. */
function ship(g: G, x: number, y: number, size = 1, o: { theirs?: boolean; lean?: number; left?: boolean; sail?: number } = {}): void {
  g.save(); g.translate(x, y); g.rotate(o.lean ?? 0); g.scale(o.left ? -size : size, size);
  line(g, 1.6, INK, 0, -6, 0, -35);
  const s = o.sail ?? 1, foot = mix(-30, -13, s);
  g.beginPath(); g.moveTo(-11, -32); g.quadraticCurveTo(0, -30, 11, -32); g.quadraticCurveTo(17 * s + 11 * (1 - s), (foot - 32) / 2, 12, foot); g.quadraticCurveTo(0, foot + 2, -11, foot); g.quadraticCurveTo(-7, (foot - 32) / 2, -11, -32);
  g.fillStyle = o.theirs ? THEIRS : OURS; g.fill(); g.lineWidth = 1.1; g.strokeStyle = INK; g.stroke();
  area(g, o.theirs ? '#1d1613' : RED, 0, -41, 10, -38, 0, -35);
  g.beginPath(); g.moveTo(-20, -11); g.lineTo(-19, 1); g.quadraticCurveTo(0, 6, 15, 1); g.lineTo(24, -10); g.quadraticCurveTo(0, -4, -20, -11); g.fillStyle = o.theirs ? '#6d4a35' : WOOD; g.fill(); g.stroke();
  for (const p of [-10, 0, 10]) { g.fillStyle = INK; g.fillRect(p - 1.4, -4.2, 2.8, 2.6); }
  g.restore();
}
/** Somebody 20 tall, feet at the spot, looking right. Arms are angles from straight down, forwards. */
function man(g: G, x: number, y: number, coat: string, o: { left?: boolean; arm?: number; other?: number; lean?: number; step?: number; hat?: boolean; blade?: string; gun?: boolean; size?: number } = {}): void {
  put(g, x, y, o.lean ?? 0, o.size ?? 1, () => {
    if (o.left) g.scale(-1, 1);
    const st = Math.sin((o.step ?? 0) * TAU) * 3.2;
    g.lineCap = 'round';
    line(g, 2.6, INK, 0, -8, st, 0); line(g, 2.6, INK, 0, -8, -st, 0);
    const limb = (a: number, ink: string): [number, number] => { const hx = Math.sin(a) * 7, hy = -13.5 + Math.cos(a) * 7; line(g, 2.4, ink, 0, -13.5, hx, hy); return [hx, hy]; };
    limb(o.other ?? -0.3, INK);
    area(g, coat, -3, -15, 3, -15, 3.6, -6.5, -3.6, -6.5);
    dot(g, 0, -18, 3.5, '#d99f6c', true);
    if (o.hat ?? true) { g.fillStyle = INK; g.beginPath(); g.ellipse(0, -20, 5.2, 1.5, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(0, -20, 3, Math.PI, 0); g.fill(); }
    const [hx, hy] = limb(o.arm ?? 0.4, INK), a = o.arm ?? 0.4;
    if (o.blade) line(g, 1.8, o.blade, hx, hy, hx + Math.sin(a + 0.6) * 9, hy + Math.cos(a + 0.6) * 9);
    if (o.gun) line(g, 2.2, INK, hx, hy, hx + 7, hy - 0.6);
  });
}
/** Figs, half a man's size. */
function monkey(g: G, x: number, y: number, u: number, o: { left?: boolean; load?: 'gun' | 'chest'; size?: number } = {}): void {
  const k = Math.abs(Math.sin(u * TAU * 7));
  put(g, x, y - k * 2.5, 0, o.size ?? 1, () => {
    if (o.left) g.scale(-1, 1);
    g.lineCap = 'round';
    g.lineWidth = 1.5; g.strokeStyle = FUR; g.beginPath(); g.moveTo(-3, -3); g.quadraticCurveTo(-10, -2, -8, -10); g.stroke();
    line(g, 1.7, FUR, -2, -4, -4 + k * 3, 0); line(g, 1.7, FUR, 2, -4, 5 - k * 3, 0);
    dot(g, 0, -4.5, 3, FUR); dot(g, 3.4, -7.6, 2.7, FUR); dot(g, 4.4, -7.2, 1.7, '#d9a877'); dot(g, 1.6, -9.6, 1.1, FUR); area(g, RED, 0.9, -9.4, 5.4, -9.8, 3.4, -13);
    if (o.load === 'gun') line(g, 2.2, INK, -4, -11, 8, -13.5);
    if (o.load === 'chest') { area(g, BRASS, -5, -10.5, 5, -10.5, 5, -16, -5, -16); }
  });
}
const deck = (g: G, y: number, x0 = -2, x1 = 122): void => { area(g, PLANK, x0, y, x1, y, x1, y + 5, x0, y + 5); for (let x = x0 + 12; x < x1; x += 17) line(g, 0.7, INK, x, y, x, y + 5); };
const ball = (g: G, x: number, y: number, hot = false): void => { if (hot) { dot(g, x, y, 4.4, '#e8761c77'); dot(g, x, y, 2.7, GLOW); } else dot(g, x, y, 2.5, INK); };
/** Smoke, dust or spray, spreading and thinning as `k` goes from 0 to 1. */
const puff = (g: G, x: number, y: number, k: number, ink: string, r = 9): void => { if (k <= 0 || k >= 1) return; thin(g, 1.2 * (1 - k), () => { for (let i = 0; i < 7; i++) { const a = i * 2.4; dot(g, x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.8 - 3 * k, r * 0.42 * (0.6 + k * 0.6), ink); } }); };
function bang(g: G, x: number, y: number, k: number, r = 15): void {
  if (k <= 0 || k >= 1) return;
  puff(g, x, y, k, '#5a4a40', r * 1.1);
  thin(g, 1.6 * (1 - k), () => { g.beginPath(); for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, q = (i % 2 ? 0.5 : 1) * r * Math.sqrt(k); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = FIRE; g.fill(); dot(g, x, y, r * 0.4 * Math.sqrt(k), GLOW); });
}
function flame(g: G, x: number, y: number, h: number, u: number): void {
  const w = Math.sin(u * TAU * 9 + x) * h * 0.14;
  for (const [k, ink] of [[1, FIRE], [0.55, GLOW]] as const) { g.fillStyle = ink; g.beginPath(); g.moveTo(x - h * 0.34 * k, y); g.quadraticCurveTo(x - h * 0.4 * k, y - h * 0.5 * k, x + w, y - h * k); g.quadraticCurveTo(x + h * 0.4 * k, y - h * 0.5 * k, x + h * 0.34 * k, y); g.fill(); }
}
/** Strokes of wind running to the right, curling at the end. */
function gust(g: G, x: number, y: number, long: number, k: number): void {
  thin(g, hop(k) * 1.4, () => { const to = x + long * k; g.lineCap = 'round'; g.lineWidth = 1.5; g.strokeStyle = '#4d7f92'; g.beginPath(); g.moveTo(Math.max(x, to - long * 0.55), y); g.lineTo(to, y); g.arc(to, y - 3, 3, Math.PI / 2, -Math.PI * 0.8, true); g.stroke(); });
}
const plus = (g: G, x: number, y: number, k: number): void => thin(g, hop(k) * 1.5, () => { line(g, 2.6, LEAF, x - 3, y - k * 9, x + 3, y - k * 9); line(g, 2.6, LEAF, x, y - 3 - k * 9, x, y + 3 - k * 9); });
function pot(g: G, x: number, y: number, u: number, tip = 0): void {
  put(g, x, y, tip, 1, () => { line(g, 1.6, INK, -6, 0, -4, -4); line(g, 1.6, INK, 6, 0, 4, -4); g.beginPath(); g.moveTo(-7, -11); g.quadraticCurveTo(-9, -2, 0, -2); g.quadraticCurveTo(9, -2, 7, -11); g.closePath(); g.fillStyle = '#4a4542'; g.fill(); g.lineWidth = 1; g.strokeStyle = INK; g.stroke(); g.fillStyle = FIRE; g.beginPath(); g.ellipse(0, -11, 7, 1.8, 0, 0, TAU); g.fill(); });
  if (!tip) for (let i = 0; i < 3; i++) { const k = (u * 2 + i / 3) % 1; thin(g, hop(k) * 0.6, () => dot(g, x + Math.sin(k * 5 + i * 2) * 4, y - 13 - k * 17, 2 + k * 3, '#8a7a68')); }
}
/** A harpoon with its head at `x y`, flying the way of `a`. */
const iron = (g: G, x: number, y: number, a: number, long = 24): void => put(g, x, y, a, 1, () => { line(g, 1.8, WOOD, -long, 0, -6, 0); area(g, '#c9d2d4', 0, 0, -8, -3, -6, 0, -8, 3); });
/** The great whale, its head at the spot, lying along `a`. */
function whale(g: G, x: number, y: number, a: number, size = 1): void {
  put(g, x, y, a, size, () => {
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-4, -15, -30, -15, -52, -3); g.quadraticCurveTo(-60, -10, -67, -9); g.quadraticCurveTo(-64, 0, -67, 7); g.quadraticCurveTo(-59, 7, -52, 1); g.bezierCurveTo(-34, 12, -8, 11, 0, 0); g.closePath();
    g.fillStyle = '#3f5560'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.moveTo(-1, 2); g.quadraticCurveTo(-10, 2, -20, 5); g.quadraticCurveTo(-12, 9.5, -4, 5); g.closePath(); g.fillStyle = '#d9d6c4'; g.fill(); g.lineWidth = 0.8; g.stroke(); dot(g, -17, -1, 1.1, INK);
  });
}
/** Somebody knocked off their feet: falls back as `k` goes from 0 to 1. */
const felled = (g: G, x: number, y: number, k: number, far = 8): void => man(g, x + far * k, y - hop(k) * 6, THEIRS, { left: true, lean: k * 1.5, arm: 0.4 + k * 2, other: -k * 2 });

export const PICTURES: Readonly<Record<number, { q: Scene; ult: Scene }>> = {
  [HERO.ROOK]: {
    q: (g, u) => {
      sea(g, u, 62); deck(g, 46, -2, 34); deck(g, 46, 82, 122); line(g, 3, WOOD, 58, 8, 122, 8);
      const out = go(u, 0.08, 0.24), sw = go(u, 0.28, 0.62), a = mix(-0.95, 0.95, sw), on = u > 0.26 && u < 0.62;
      const x = u < 0.26 ? 24 : on ? 58 + Math.sin(a) * 38 : 91, y = on ? 8 + Math.cos(a) * 36 + 8 : 46;
      if (u > 0.08 && u < 0.62) line(g, 1.2, '#7a5a30', x + 1, y - 19, u < 0.26 ? mix(x, 58, out) : 58, u < 0.26 ? mix(y - 19, 9, out) : 9);
      felled(g, 97, 46, go(u, 0.6, 0.74), 12);
      man(g, x, y, RED, { arm: on || (u > 0.06 && u < 0.3) ? 2.6 : 0.4, other: on ? 2.3 : -0.3, lean: on ? -a * 0.5 : 0 });
    },
    ult: (g, u) => {
      const pull = go(u, 0.38, 0.72), x = mix(94, 70, pull);
      for (let i = 0; i < 3; i++) { const k = go(u, 0.1 + i * 0.06, 0.28 + i * 0.06); if (k > 0) { const ex = mix(36, x - 15, k), ey = mix(40, 43 + i * 3, k) - hop(k) * 10; g.lineWidth = 1.2; g.strokeStyle = '#7a5a30'; g.beginPath(); g.moveTo(36, 44); g.quadraticCurveTo((36 + ex) / 2, 47 + 9 * (1 - pull) * k, ex, ey); g.stroke(); dot(g, ex, ey, 1.7, INK); } }
      ship(g, x, 56, 1, { theirs: true, left: true, lean: Math.sin(pull * 6) * 0.05 * (1 - pull) }); ship(g, 27, 56, 1);
      sea(g, u, 57); puff(g, 49, 56, at(u, 0.7, 0.95), '#e8f2ee', 10);
    },
  },
  [HERO.EMBER]: {
    q: (g, u) => {
      sea(g, u, 62); deck(g, 46, -2, 38); deck(g, 46, 74, 122);
      const k = at(u, 0.1, 0.34), x = mix(24, 95, k), y = 40 - hop(k) * 28 - (1 - k) * 8, blow = at(u, 0.68, 0.92);
      man(g, 20, 46, FIRE, { arm: k > 0 && k < 0.4 ? 2.4 : 0.6 });
      if (u < 0.69) { felled(g, 108, 46, 0); if (u > 0.06) { put(g, x, y, k < 1 ? k * 7 : 0, 1, () => { area(g, WOOD, -4.5, -5.5, 4.5, -5.5, 5.5, 0, 4.5, 5.5, -4.5, 5.5, -5.5, 0); line(g, 1.4, INK, -5, -2.5, 5, -2.5); line(g, 1.4, INK, -5, 2.5, 5, 2.5); }); flame(g, x + 1, y - 6, 5 + Math.sin(u * 90) * 1.5, u); } }
      else felled(g, 108, 46, go(u, 0.69, 0.86), 16);
      bang(g, 95, 38, blow, 21);
    },
    ult: (g, u) => {
      ship(g, 24, 56, 1); ship(g, 99, 56, 0.86, { theirs: true, left: true, lean: go(u, 0.35, 0.9) * 0.16 });
      sea(g, u, 57);
      for (let i = 0; i < 6; i++) { const k = at(u, 0.08 + i * 0.12, 0.34 + i * 0.12); if (k <= 0) continue; if (k < 1) { const x = mix(40, 92, k); ball(g, x, 52 - Math.abs(Math.sin(k * Math.PI * 2.5)) * 11, true); } bang(g, 93, 48, at(u, 0.34 + i * 0.12, 0.46 + i * 0.12), 10); puff(g, 40, 50, at(u, 0.08 + i * 0.12, 0.2 + i * 0.12), '#8a7a68', 7); }
    },
  },
  [HERO.NIX]: {
    q: (g, u) => {
      deck(g, 34, 84, 122); sea(g, u, 48);
      // Along through the water, then up on a spout and down on her deck.
      const k = go(u, 0.03, 0.4), j = at(u, 0.42, 0.66), swims = u < 0.42, x = swims ? mix(-8, 68, k) : mix(68, 100, j), y = swims ? 60 : mix(52, 34, j) - hop(j) * 24;
      thin(g, 1 - at(u, 0.6, 0.85), () => { g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.lineWidth = 1.6; g.strokeStyle = '#d8efe9'; g.beginPath(); for (let q = -6; q < Math.min(x, 66) - 6; q += 4) g.lineTo(q, 55 + i * 4 + Math.sin(q * 0.18 - u * 34 + i) * 1.5); g.stroke(); } });
      const up = go(u, 0.4, 0.5) * (1 - go(u, 0.84, 1)) * 30;
      if (up > 1) { area(g, '#e8f2ee', 61, 50, 65, 50 - up, 71, 50 - up + Math.sin(u * 60) * 2, 75, 50); for (let i = -1; i < 2; i++) line(g, 1.1, SEA, 68 + i * 3.4, 49, 68 + i * 2, 53 - up); puff(g, 68, 49 - up, at(u, 0.42, 0.72), '#e8f2ee', 9); }
      felled(g, 111, 34, go(u, 0.66, 0.8), 13);
      man(g, x, y, '#d8742c', { hat: false, lean: swims ? 1.35 : (1 - j) * 0.5, arm: u < 0.66 ? 2.9 : 0.6, step: u * 5 });
      puff(g, 101, 33, at(u, 0.65, 0.85), '#e8f2ee', 12);
    },
    ult: (g, u) => {
      // The sea opens beside her, she goes round and down in it, and is thrown out again.
      const open = go(u, 0.06, 0.3) * (1 - go(u, 0.78, 0.92)), turn = at(u, 0.24, 0.78), out = go(u, 0.78, 0.94), hole = (x: number): number => { const k = 1 - Math.abs(x - 60) / 46; return k > 0 ? -23 * open * k * k : 0; };
      const a = 0.4 + turn * TAU * 1.4, r = mix(40, 15, go(u, 0.2, 0.5)), x = mix(60 + Math.cos(a) * r, 100, out), deep = Math.sin(a) > 0;
      const her = (): void => ship(g, x, 50 - hole(x) - hop(out) * 16, 0.72, { theirs: true, left: deep, lean: open * 0.5 * Math.sign(60 - x) + hop(out) * 0.6 });
      if (!deep) her();
      sea(g, u, 50, hole);
      for (let n = 0; n < 4; n++) { const k = (n + 1) / 5; g.lineWidth = 1.5; g.strokeStyle = '#d8efe9'; thin(g, open, () => { g.beginPath(); g.ellipse(60, 52 + 22 * open * (1 - k) ** 2, 44 * k, 6 * k, 0, u * 40 + n, u * 40 + n + 4); g.stroke(); }); }
      if (deep) her();
      puff(g, 86, 52, at(u, 0.78, 1), '#e8f2ee', 14);
    },
  },
  [HERO.TULLY]: {
    q: (g, u) => {
      sea(g, u, 62); deck(g, 50, -2, 62);
      const h = go(u, 0.1, 0.22) * 34;
      man(g, 22, 50, LEAF, { arm: u < 0.22 ? 2.4 : 0.9 }); man(g, 38, 50, '#4a6d86', { arm: 1.2 });
      if (h > 1) { area(g, WOOD, 52, 50, 59, 50, 59, 50 - h, 52, 50 - h); for (let y = 50 - h + 7; y < 49; y += 7) line(g, 0.9, INK, 52, y, 59, y); }
      for (let i = 0; i < 3; i++) { const hit = 0.42 + i * 0.17, k = at(u, hit - 0.2, hit), b = at(u, hit, hit + 0.16), y = 24 + i * 9; if (k > 0 && k < 1) ball(g, mix(126, 62, k), y); if (b > 0 && b < 1) { ball(g, mix(62, 88, b), y - hop(b) * 12 + b * b * 26); puff(g, 61, y, b, '#8a5a30', 6); } }
    },
    ult: (g, u) => {
      const sink = go(u, 0, 0.32), up = go(u, 0.36, 0.52);
      if (up > 0) thin(g, 1 - at(u, 0.86, 1), () => { for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + u; line(g, 2.2, GLOW, 60 + Math.cos(a) * 32 * up, 36 + Math.sin(a) * 26 * up, 60 + Math.cos(a) * 42 * up, 36 + Math.sin(a) * 34 * up); } });
      ship(g, 60, mix(56 + sink * 17, 50, up), 1.25, { lean: mix(-0.3 * sink, 0, up) });
      sea(g, u, 57); puff(g, 42, 57, at(u, 0.36, 0.66), '#e8f2ee', 12); puff(g, 80, 57, at(u, 0.36, 0.66), '#e8f2ee', 12);
      for (let i = 0; i < 2; i++) { const k = at(u, 0.56 + i * 0.14, 0.7 + i * 0.14), b = at(u, 0.7 + i * 0.14, 0.84 + i * 0.14); if (k > 0 && k < 1) ball(g, mix(124, 84, k), 42 - i * 10); if (b > 0 && b < 1) ball(g, mix(84, 108, b), 42 - i * 10 - hop(b) * 14 + b * 12); }
    },
  },
  [HERO.GALE]: {
    q: (g, u) => {
      sea(g, u, 62); deck(g, 50, -2, 54);
      for (let i = 0; i < 5; i++) gust(g, 34 + (i % 2) * 5, 47 - i * 8, 44, (u * 2.2 + i * 0.23) % 1);
      man(g, 24, 50, '#3f7f92', { arm: 1.75 + Math.sin(u * TAU * 2) * 0.08, other: -0.6 }); area(g, '#cfe6ea', 21, 37, 21 - 11, 36 + Math.sin(u * 40) * 2, 21, 40);
      for (let i = 0; i < 2; i++) { const k = at(u, 0.12 + i * 0.4, 0.56 + i * 0.4); if (k <= 0 || k >= 1) continue; const x = mix(126, -8, k), rise = ease(at(k, 0.28, 0.6)); ball(g, x, 38 - rise * 32 + i * 3); }
    },
    ult: (g, u) => {
      const c = mix(-24, 128, u), hill = (x: number): number => { const d = (x - c) / (x > c ? 20 : 34); return d * d < 1 ? 27 * (1 - d * d) ** 2 : 0; };
      const fx = 88, fy = hill(fx), rolled = at(c, 72, 104) * (1 - at(c, 122, 128) * 0.2);
      ship(g, fx, 57 - fy * 0.8, 0.9, { theirs: true, left: true, lean: rolled * 1.15 });
      const ox = c + 7; ship(g, ox, 57 - hill(ox), 0.9, { lean: 0.24 });
      sea(g, u, 58, hill);
      g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const x = c - i * 3 + 3; dot(g, x, 57 - hill(x), 2.4 - i * 0.2, '#f1f7f4'); }
    },
  },
  [HERO.SILK]: {
    q: (g, u) => {
      deck(g, 56);
      const slip = go(u, 0.3, 0.6), coat = '#6b3f78', rook = '#a52e2b';
      // Rook is real. Silk leaves another Rook, then another Silk, and is gone from both.
      man(g, 14, 56, rook, { arm: 0.5 });
      if (u > 0.1 && u < 0.72) man(g, 60, 56, rook, { arm: 0.5 });
      if (u > 0.3) man(g, 38, 56, coat, { arm: 0.8 });
      puff(g, 60, 48, at(u, 0.08, 0.26), '#d9d2c4', 9); puff(g, 38, 48, at(u, 0.28, 0.44), '#d9d2c4', 9);
      thin(g, u < 0.3 ? 1 : 0.35 * (1 - at(u, 0.6, 0.75)), () => man(g, mix(38, 84, slip), 56, coat, { step: slip * 2, arm: 0.8 }));
      man(g, 108, 56, THEIRS, { left: true, arm: 1.5, gun: true });
      const k = at(u, 0.64, 0.72); if (k > 0 && k < 1) dot(g, mix(92, 62, k), 43, 1.6, INK); puff(g, 92, 42, at(u, 0.64, 0.78), '#8a7a68', 5);
      puff(g, 60, 46, at(u, 0.71, 1), '#2a2422', 20); puff(g, 68, 43, at(u, 0.74, 1), '#2a2422', 15);
    },
    ult: (g, u) => {
      const show = go(u, 0.08, 0.3), burst = at(u, 0.66, 0.86), k = at(u, 0.5, 0.66), off = u < 0.66 ? show : 0;
      thin(g, 0.88 * show, () => ship(g, 26 + (1 - show) * 32, 44, 0.72)); thin(g, 0.88 * off, () => ship(g, 94 - (1 - show) * 32, 44, 0.72));
      ship(g, 60, 58, 0.95);
      sea(g, u, 59); if (show > 0.5) { line(g, 1, '#d8efe9', 38, 62, 20, 65); line(g, 1, '#d8efe9', 38, 65, 24, 69); }
      if (k > 0 && k < 1) ball(g, mix(126, 96, k), 34 - hop(k) * 8); puff(g, 94, 34, burst, '#b9aa94', 20);
    },
  },
  [HERO.SAFFRON]: {
    q: (g, u) => {
      deck(g, 56);
      const down = go(u, 0.06, 0.2), hot = u > 0.42, heal = u > 0.24;
      man(g, 30, 56, '#c98a2a', { arm: u < 0.2 ? 1.5 : 0.8 }); pot(g, mix(40, 56, down), 56 - hop(down) * 5, u);
      for (const [x, left] of [[80, true], [100, true]] as const) { const a = 1.9; man(g, x, 56, x > 90 ? RED : '#4a6d86', { left, arm: a, blade: '#c9d2d4' }); if (heal) plus(g, x, 30, (u * 2.4 + x * 0.013) % 1); if (hot) { const hx = x - Math.sin(a) * 7, hy = 42.5 + Math.cos(a) * 7; flame(g, hx - 2.5, hy - 2, 9, u); flame(g, hx - 5, hy - 6, 7, u + 0.1); } }
      if (heal) plus(g, 30, 30, (u * 2.4) % 1);
    },
    ult: (g, u) => {
      deck(g, 56);
      const bite = u < 0.24, on = u > 0.26 && u < 0.88;
      man(g, 22, 56, '#c98a2a', { arm: bite ? 2.3 : 0.5 }); man(g, 38, 56, RED, { arm: bite ? 2.3 : 0.5 });
      if (bite) for (const x of [28, 44]) area(g, RED, x, 36, x + 3, 38, x + 7, 34);
      if (on) for (const x of [26, 42]) for (let i = 0; i < 7; i++) { const k = (u * 4 + i / 7) % 1; thin(g, 1.3 * (1 - k), () => dot(g, x + k * 34, 39 - Math.sin(k * 9 + i) * 3 * k, 1.5 + k * 5, i % 2 ? GLOW : FIRE)); }
      for (let i = 0; i < 2; i++) { const run = go(u, 0.4 + i * 0.06, 0.84); man(g, 84 + i * 16 + run * 34, 56, THEIRS, { left: run < 0.02, arm: run ? 2.7 : 1.5, other: run ? -2.7 : -0.3, step: run * 3 }); if (run > 0) flame(g, 80 + i * 16 + run * 34, 48, 9, u); }
    },
  },
  [HERO.JUNO]: {
    q: (g, u) => {
      deck(g, 56);
      const out = go(u, 0.1, 0.42), back = go(u, 0.52, 0.86), got = u > 0.48, x = mix(mix(24, 88, out), 26, back);
      man(g, 14, 56, '#8b3f5a', { arm: u > 0.08 && u < 0.4 ? 1.6 : 0.7 });
      man(g, 100, 56, THEIRS, { left: true, arm: got ? 2.4 : 1.5, other: got ? 2.2 : -0.3, gun: !got });
      if (got && u < 0.8) { thin(g, 1 - at(u, 0.66, 0.8), () => { line(g, 2.2, RED, 100, 32, 100, 26); dot(g, 100, 23, 1.3, RED); }); }
      const k = at(u, 0.4, 0.52); monkey(g, x, 56 - hop(k) * 16, u, { left: u > 0.5, load: got ? 'gun' : undefined, size: 1.25 });
    },
    ult: (g, u) => {
      const drop = go(u, 0.34, 0.56);
      ship(g, 66, 58, 1.5, { theirs: true, sail: 1 - drop, lean: Math.sin(u * TAU * 2) * 0.05 }); sea(g, u, 59);
      const spots: readonly (readonly [number, number])[] = [[50, 43], [62, 46], [78, 46], [92, 42], [66, 24], [54, 12], [78, 11]];
      spots.forEach(([x, y], i) => { const k = go(u, 0.04 + i * 0.03, 0.26 + i * 0.03), away = go(u, 0.8 + i * 0.01, 0.98); if (k <= 0) return; const sx = -8 - i * 3; monkey(g, mix(mix(sx, x, k), -14, away) + Math.sin(u * 30 + i) * 1.5, mix(mix(52, y, k), 50, away) - hop(k) * 18 - hop(away) * 12, u + i * 0.13, { left: away > 0 || i % 2 === 1, load: away > 0 && i % 3 === 0 ? 'chest' : undefined, size: 0.95 }); });
      if (drop > 0.5 && u < 0.8) put(g, 26, 22, u * 16, 1, () => { g.lineWidth = 2; g.strokeStyle = WOOD; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.stroke(); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4; line(g, 1.5, WOOD, Math.cos(a) * 11, Math.sin(a) * 11, -Math.cos(a) * 11, -Math.sin(a) * 11); } });
    },
  },
  [HERO.MARLOW]: {
    q: (g, u) => {
      sea(g, u, 62); deck(g, 46, -2, 40); deck(g, 46, 72, 122); line(g, 4, WOOD, 108, 46, 108, 0);
      const k = at(u, 0.16, 0.36), hit = k >= 1, back = go(u, 0.36, 0.42) * 8, x = mix(28, 100, k) + back * 0.6, y = 30 - hop(k) * 7 + k * 3;
      man(g, 20, 46, '#4b6b70', { arm: u < 0.16 ? 2.7 : 1.5, lean: u < 0.16 ? -0.15 : 0.15, hat: false, size: 1.15 });
      const jerk = hit ? Math.sin(u * 70) * 0.14 : 0; man(g, 94 + back, 46, THEIRS, { left: true, arm: hit ? 2.2 + jerk * 3 : 1.5, other: hit ? 2.4 - jerk * 3 : -0.3, gun: !hit });
      if (u > 0.05) iron(g, hit ? 108 : x, y, hit ? 0.04 : mix(-0.25, 0.22, k)); puff(g, 104, 33, at(u, 0.36, 0.52), '#8a5a30', 8);
    },
    ult: (g, u) => {
      const up = go(u, 0.24, 0.44), down = go(u, 0.6, 0.84), high = up * (1 - down), tail = at(u, 0.8, 0.98);
      thin(g, 1 - at(u, 0.2, 0.3), () => { g.fillStyle = '#1f4a55'; g.beginPath(); g.ellipse(62, 63, 12 + u * 60, 3 + u * 8, 0, 0, TAU); g.fill(); });
      ship(g, 64 + down * 10, 56 - high * 30, 0.95, { theirs: true, lean: high * 0.55 + down * (1 - at(u, 0.9, 1)) * 0.25 });
      if (up > 0 && down < 1) whale(g, 58 - down * 24, 62 - high * 26 + down * 20, mix(-1.35, -0.5, down), 0.95);
      sea(g, u, 57); for (const x of [44, 58, 74]) puff(g, x, 56, at(u, 0.3, 0.6), '#eef6f3', 11);
      if (tail > 0 && tail < 1) put(g, 88, 60, 0.5 - hop(tail) * 0.9, 1, () => { area(g, '#3f5560', -3, 0, -2, -22, -13, -32, 0, -28, 13, -32, 3, -22, 3, 0); });
    },
  },
  [HERO.SMOKE]: {
    q: (g, u) => {
      deck(g, 56);
      const k = go(u, 0.08, 0.28), thick = go(u, 0.28, 0.38) * (1 - at(u, 0.86, 1)), slip = go(u, 0.42, 0.72), blind = u > 0.32;
      if (u > 0.04 && k < 1) dot(g, mix(26, 84, k), 34 - hop(k) * 18 + k * 18, 2.6, INK);
      for (const q of [76, 98]) man(g, q + (blind ? Math.sin(u * 22 + q) * 2 : 0), 56, THEIRS, { left: !blind || Math.sin(u * 14 + q) > 0, arm: blind ? 1.6 + Math.sin(u * 40 + q) : 1.5, blade: blind ? '#c9d2d4' : undefined, gun: !blind });
      man(g, mix(18, 58, slip), 56, '#2b3568', { arm: u < 0.2 ? 2.6 : 0.8, step: slip * 3 });
      thin(g, thick * 0.86, () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + u; dot(g, 84 + Math.cos(a) * 20, 40 + Math.sin(a) * 11, 11 + (i % 3) * 2, i % 2 ? '#2a2730' : '#3a3742'); } dot(g, 84, 40, 17, '#2f2c36'); });
      // Two pale eyes are all that anybody makes out.
      if (thick > 0.6 && Math.sin(u * 34) > 0.75) { dot(g, 70, 38, 1, '#e8f2ee'); dot(g, 74, 38, 1, '#e8f2ee'); }
    },
    ult: (g, u) => {
      const roll = go(u, 0.1, 0.36) * (1 - at(u, 0.9, 1)), shot = at(u, 0.52, 0.66), miss = at(u, 0.66, 0.84), glow = at(u, 0.84, 0.9);
      ship(g, 32, 56, 0.9); ship(g, 102, 56, 0.72, { theirs: true, left: true });
      sea(g, u, 59);
      if (shot > 0 && shot < 1) ball(g, mix(94, 14, shot), 44 - hop(shot) * 12); puff(g, 10, 58, miss, '#eef6f3', 8);
      thin(g, roll * 0.95, () => { for (let i = 0; i < 12; i++) dot(g, 32 + Math.cos(i * 2.4) * 27 * roll, 38 + Math.sin(i * 1.7) * 17 + Math.sin(u * TAU + i) * 1.5, 15, i % 2 ? '#c3ccd2' : '#aeb9c1'); });
      if (glow > 0 && glow < 1) dot(g, 52, 42, 4, GLOW, true);
      if (u > 0.4 && u < 0.84) thin(g, 0.9, () => { g.lineWidth = 2; g.strokeStyle = RED; g.beginPath(); g.arc(101, 16, 4, Math.PI, TAU + 1); g.lineTo(101, 25); g.stroke(); dot(g, 101, 29, 1.2, RED); });
    },
  },
};

/** One picture on a page. Nothing is drawn but what is asked for. */
export class Moving {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private scene: Scene | undefined;
  private time = 0; private due = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)');
  constructor() { this.canvas.width = 300; this.canvas.height = 180; this.canvas.className = 'moving'; this.canvas.setAttribute('aria-hidden', 'true'); }
  show(hero: number, which: 'q' | 'ult'): void { const s = PICTURES[hero]?.[which]; if (s === this.scene) return; this.scene = s; this.time = 0; this.due = 0; }
  /** Thirty times a second is plenty for ink. */
  draw(dt: number): void {
    this.time += dt;
    if (!this.scene || (this.due -= dt) > 0) return;
    this.due = this.still.matches ? 1e9 : 1 / 31;
    this.at(this.still.matches ? STILL : (this.time / LOOP) % 1);
  }
  /** One moment of it. */
  at(u: number): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 300, 180); g.setTransform(2.5, 0, 0, 2.5, 0, 0);
    g.lineJoin = 'round'; g.lineCap = 'butt';
    this.scene?.(g, u);
  }
}

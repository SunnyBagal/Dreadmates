// Our own lettering for the name, drawn as pen strokes whose width changes along the way.
// Capitals stand from y = 0 (top) to y = 100 (the line). Nothing here comes from a font.

/** A small repeatable random source, so the logo comes out the same every time. */
export const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const f = (n) => Number(n.toFixed(1));

/** Points along `M x y C ... L ...`, evenly enough spaced to draw from. */
function walk(d) {
  const n = d.match(/[MCL]|-?[\d.]+/g), out = [];
  let x = 0, y = 0, i = 0, op = '';
  const num = () => Number(n[i++]);
  while (i < n.length) {
    if (/[MCL]/.test(n[i])) op = n[i++];
    if (op === 'M') { x = num(); y = num(); out.push([x, y]); }
    else if (op === 'L') { const a = num(), b = num(), k = Math.max(2, Math.round(Math.hypot(a - x, b - y) / 6)); for (let j = 1; j <= k; j++) out.push([x + ((a - x) * j) / k, y + ((b - y) * j) / k]); x = a; y = b; }
    else { const [a, b, c, e, g, h] = [num(), num(), num(), num(), num(), num()]; for (let j = 1; j <= 22; j++) { const t = j / 22, u = 1 - t; out.push([u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * g, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * h]); } x = g; y = h; }
  }
  return out;
}
/** A stroke along `d`. `w` lists widths, spread evenly from its start to its end. */
export function pen(d, w) {
  const p = walk(d), len = [0];
  for (let i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const all = len.at(-1), left = [], right = [];
  p.forEach(([x, y], i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const at = (len[i] / all) * (w.length - 1), k = Math.min(w.length - 2, Math.floor(at)), t = at - k, s = t * t * (3 - 2 * t);
    const r = (w[k] + (w[k + 1] - w[k]) * s) / 2, nx = (-(b[1] - a[1]) / l) * r, ny = ((b[0] - a[0]) / l) * r;
    left.push([x + nx, y + ny]); right.push([x - nx, y - ny]);
  });
  return [...left, ...right.reverse()];
}
/** Turns outlines the same way round, so that overlaps join instead of cutting holes. */
const same = (p) => (p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) < 0 ? p.reverse() : p);
const shape = (d) => walk(d);

const W = 20, THIN = 7.5;
/** Flared feet: `y` is the end of the stem, `up` is +1 if the stem runs down from there. */
const serif = (x, y, up, w = W, l = 10, r = 10) => {
  const h = w / 2;
  return shape(`M${x - h - l} ${y - up} C${x - h} ${y + up * 3} ${x + h} ${y + up * 3} ${x + h + r} ${y - up} L${x + h + r - 1} ${y + up * 4} C${x + h + 1} ${y + up * 6} ${x + h - 0.5} ${y + up * 12} ${x + h - 1} ${y + up * 22} L${x - h + 1} ${y + up * 22} C${x - h + 0.5} ${y + up * 12} ${x - h - 1} ${y + up * 6} ${x - h - l + 1} ${y + up * 4} L${x - h - l} ${y - up}`);
};
const stem = (x, w = W, y0 = 0, y1 = 100) => [pen(`M${x} ${y0} L${x} ${y1}`, [w * 1.02, w * 0.86, w * 1.02]), serif(x, y0, 1, w), serif(x, y1, -1, w)];
/** The blade-shaped end of an arm. */
const barb = (x, y, dx, dy, w = 11) => pen(`M${x} ${y} C${x + dx * 0.2} ${y + dy * 0.4} ${x + dx * 0.6} ${y + dy * 0.7} ${x + dx} ${y + dy}`, [w, w * 0.7, 0.6]);

/** Each letter: its width, and its strokes. */
export const LETTERS = {
  D: [92, () => [...stem(20), pen('M12 4.5 C52 -5 86 14 86 50 C86 86 52 105 12 95.5', [7, 9, 20, 23, 20, 9, 7])]],
  R: [84, () => [...stem(20), pen('M12 4.5 C46 -4 71 6 71 28 C71 48 48 55 22 53', [7, 11, 20, 18, 6]), pen('M38 52 C54 58 58 92 92 101', [7, 19, 20, 12, 2])]],
  E: [72, () => [...stem(20), pen('M20 4 L62 4', [8, 7, 9]), barb(59, 1, 6, 25), pen('M20 49 C32 46 40 50 50 47', [8, 7, 8]), barb(48, 48, 3, 15, 9), barb(48, 48, 3, -14, 9), pen('M20 96 L64 96', [8, 7, 10]), barb(62, 98, 9, -30, 12)]],
  A: [98, () => [pen('M47 -3 C38 30 26 68 14 100', [6, 7.5, 8]), pen('M42 -6 C52 24 66 64 78 96', [15, 21, 19]), pen('M27 62 L47 72 L68 62', [7, 8.5, 7]), pen('M26 -4 C34 2 40 -2 48 -7', [0.8, 8, 9]), serif(14, 100, -1, 7, 9, 11), serif(80, 100, -1, 21, 8, 11)]],
  M: [122, () => [pen('M24 0 C23 40 19 70 15 100', [9, 8, 9]), pen('M20 -2 C32 24 46 56 60 88', [17, 21, 13]), pen('M60 90 C72 60 86 30 96 0', [6, 7, 10]), pen('M97 0 C98 40 101 70 103 100', [17, 19, 21]), serif(15, 100, -1, 8, 10, 10), serif(103, 100, -1, 21, 10, 10), shape('M4 -1 L30 -3 L30 10 L22 14 C20 6 12 4 4 3 L4 -1'), shape('M88 -2 L118 -2 L117 3 C109 5 106 8 106 20 L90 20 L88 -2')]],
  T: [88, () => [pen('M44 2 L44 100', [20, 17.5, 21]), serif(44, 100, -1, W, 11, 11), pen('M4 7 C24 0 62 9 84 2', [9, 10, 10, 9]), barb(8, 4, -7, 25, 13), barb(80, 2, 7, 25, 13)]],
  S: [74, () => [pen('M62 17 C54 -3 13 -5 13 25 C13 50 65 46 65 74 C65 102 22 104 11 82', [5, 9, 18, 23, 21, 10, 5]), barb(60, 14, 4, 15, 10), barb(60, 14, 1, -15, 7), barb(12, 84, -4, -18, 10), barb(12, 84, -1, 17, 7)]],
  I: [40, () => stem(20)],
  N: [100, () => [pen('M20 0 L20 100', [9, 8, 9]), serif(20, 100, -1, 8), pen('M16 -2 C36 28 60 66 83 98', [16, 21, 14]), pen('M83 0 L83 100', [9, 8, 8]), serif(83, 0, 1, 8), shape('M2 -1 L26 -3 L28 10 L18 12 C16 5 10 4 2 3 L2 -1')]],
  K: [90, () => [...stem(20), pen('M26 58 C44 44 58 24 74 4', [6, 7, 8]), serif(74, 0, 1, 7, 10, 10), pen('M38 46 C52 58 62 90 94 101', [12, 21, 19, 3])]],
  O: [98, () => [pen('M49 3 C6 3 6 97 49 97', [7, 18, 23, 18, 7]), pen('M49 3 C92 3 92 97 49 97', [7, 18, 23, 18, 7])]],
  L: [70, () => [...stem(20), pen('M20 96 L62 96', [8, 7, 10]), barb(60, 98, 9, -30, 12)]],
  G: [96, () => [pen('M80 18 C66 -4 10 -8 10 50 C10 106 62 102 80 90', [5, 10, 21, 23, 19, 9, 8]), barb(78, 15, 5, 16, 10), barb(78, 15, 1, -15, 7), pen('M78 56 L78 96', [18, 18]), serif(78, 55, 1, 18, 10, 9)]],
  H: [98, () => [...stem(20), ...stem(78), pen('M20 50 L78 50', [8, 7, 8])]],
};

/** One line of letters as a single outline. `extra` strokes belong to a letter by its place in the word: swashes. */
export function write(word, { x = 0, y = 0, size = 100, gap = 4, big = {}, extra = {}, kern = {}, rough = 0, seed = 7 } = {}) {
  const r = dice(seed), k = size / 100, polys = [];
  let at = x;
  [...word].forEach((c, i) => {
    if (c === ' ') { at += 44 * k; return; }
    const [w, strokes] = LETTERS[c], s = k * (big[i] ?? 1);
    at += (kern[i] ?? 0) * k;
    for (const p of [...strokes(), ...(extra[i] ?? [])]) polys.push(same(p).map(([px, py]) => [at + px * s + (r() - 0.5) * rough, y + (py - 100) * s + (r() - 0.5) * rough]));
    at += w * s + gap * k;
  });
  return { d: polys.map((p) => `M${p.map(([a, b]) => `${f(a)} ${f(b)}`).join('L')}Z`).join(''), end: at - gap * k };
}

// The black cloth that hangs over the title until the game is ready. Runs inside the page that logo.mjs opens, and answers with a PNG.
export function cloth(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), out = g.createImageData(W, H), px = out.data;
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const soft = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const rough = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.17;
  // Long folds that fall from the left top to the right, as on the painted flag.
  const lie = (x, y) => { const w = rough(x / 620, y / 420 + 3) * 3.4, t = y * 0.0105 - x * 0.0056 + w; return Math.sin(t) * 0.6 + Math.sin(t * 2.3 + 1.7) * 0.28 + Math.sin(t * 5.1 + w * 3) * 0.1; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const slope = (lie(x, y + 4) - lie(x, y - 4)) * 7, over = (Math.floor(x / 4) + Math.floor(y / 4)) % 2;
    const thread = (over ? Math.sin((x % 4 + 0.5) / 4 * Math.PI) * (0.6 + 0.8 * hash(Math.floor(x / 4), Math.floor(y / 40))) : Math.sin((y % 4 + 0.5) / 4 * Math.PI) * (0.6 + 0.8 * hash(Math.floor(x / 40), Math.floor(y / 4))));
    const edge = 1 - 0.55 * Math.min(1, Math.hypot((x / W - 0.5) * 1.5, (y / H - 0.45) * 1.5) ** 2);
    const l = Math.max(0, 0.3 + Math.tanh(slope) * 0.34) * (0.45 + thread * 0.75) * edge, n = (y * W + x) * 4;
    px[n] = 9 + l * 62; px[n + 1] = 6 + l * 46; px[n + 2] = 6 + l * 37; px[n + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return c.toDataURL();
}

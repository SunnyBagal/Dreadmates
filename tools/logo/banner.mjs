// The cloth of the title screen's button: red sailcloth with folds, a stitched hem and ends that burned off, lit like the black flag.
// Runs inside the page that logo.mjs opens, and answers with a PNG.
export function banner(W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), out = g.createImageData(W, H), px = out.data;
  const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const soft = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  const step = (a, b, v) => soft(Math.min(1, Math.max(0, (v - a) / (b - a))));
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const rough = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 9, y * 9) * 0.08;
  // How far each end is burned away at a height: a shallow bite in the middle, and ragged tongues.
  const burned = (y, s) => { const v = y / H - 0.5; return 34 + 46 * (1 - Math.abs(v) * 2) ** 1.4 + (rough(y / 40, s) - 0.5) * 74 + (noise(y / 7, s + 9) - 0.5) * 20; };
  const sway = (x, s) => Math.sin(x / 230 + s) * 5 + (rough(x / 60, s * 7) - 0.5) * 9 + (noise(x / 6, s) - 0.5) * 2.4;
  // The folds run down to the right, as on the flag.
  const lie = (x, y) => { const w = rough(x / 430, y / 190 + 3) * 2.6, t = x * 0.0105 + y * 0.0062 + w; return Math.sin(t) * 0.6 + Math.sin(t * 2.3 + 1.7) * 0.28 + Math.sin(t * 5.1 + w * 3) * 0.08; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ends = Math.min(x - burned(y, 1.3), W - burned(y, 5.7) - x), sides = Math.min(y - 17 - sway(x, 1), H - 17 + sway(x, 4) - y);
    const d = Math.min(ends, sides), n = (y * W + x) * 4;
    if (d < -1) continue;
    const slope = (lie(x + 5, y) - lie(x - 5, y)) * 9 + (lie(x, y + 5) - lie(x, y - 5)) * 4;
    const over = (Math.floor(x / 4) + Math.floor(y / 4)) % 2, wx = Math.sin((x % 4 + 0.5) / 4 * Math.PI), wy = Math.sin((y % 4 + 0.5) / 4 * Math.PI);
    const thread = (over ? wx * (0.75 + 0.5 * hash(Math.floor(x / 4), 7)) : wy * (0.75 + 0.5 * hash(3, Math.floor(y / 4)))) - 0.6;
    let l = 0.47 + Math.tanh(slope * 0.5) * 0.3 + lie(x, y) * 0.07 + thread * 0.3 + (rough(x / 70, y / 50) - 0.5) * 0.22;
    l *= 1 - 0.3 * Math.abs(y / H - 0.42) * 2;
    // The hem is folded over, so it has an edge, and is sewn down.
    l += step(5, 0, Math.abs(sides - 27)) * -0.1 + step(3, 0, Math.abs(sides - 3)) * 0.08;
    l = Math.min(1, Math.max(0, l));
    let r = mix(36, 186, l), q = mix(6, 50, l ** 1.5), b = mix(4, 30, l ** 1.6);
    const sx = (x + (sides === y - 17 - sway(x, 1) ? 0 : 9)) % 24, sewn = step(2.3, 0.9, Math.abs(sides - 16)) * step(0, 2, sx) * step(15, 13, sx) * step(70, 110, ends);
    const pale = 0.62 + l * 0.5; r = mix(r, 232 * pale, sewn * 0.8); q = mix(q, 184 * pale, sewn * 0.8); b = mix(b, 122 * pale, sewn * 0.8);
    // Charred towards the ends, with a live thread of fire where it still burns.
    const char = step(4, 62 + 40 * noise(y / 24, x / 40), ends); r *= mix(0.12, 1, char); q *= mix(0.1, 1, char); b *= mix(0.14, 1, char);
    const live = step(0.3, 0.62, noise(y / 26, x < W / 2 ? 2 : 8)), glow = (step(5.5, 0.5, ends) + step(26, 0, ends) * 0.28) * mix(0.35, 1, live);
    r += 255 * glow; q += 128 * glow * glow + 26 * glow; b += 34 * glow * glow;
    px[n] = r; px[n + 1] = q; px[n + 2] = b; px[n + 3] = 255 * step(-1, 1, d);
  }
  g.putImageData(out, 0, 0);
  // Loose threads past the burned ends.
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const left = i % 2, y = 26 + hash(i, 1) * (H - 52), x = left ? burned(y, 1.3) + 3 : W - burned(y, 5.7) - 3, s = left ? -1 : 1, far = 8 + hash(i, 2) * 30, drop = (hash(i, 3) - 0.4) * 22;
    g.strokeStyle = hash(i, 4) > 0.55 ? '#ff8a2ad0' : '#3a0d06e0'; g.lineWidth = 0.9 + hash(i, 5) * 1.3;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * far * 0.6, y - drop * 0.3, x + s * far, y + drop); g.stroke();
  }
  return c.toDataURL();
}

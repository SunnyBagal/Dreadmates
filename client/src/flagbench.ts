// Every badge on one page, small and large: http://localhost:<port>/flags.html. For looking at, not part of the game.
import { DEFAULT_FLAG, FLAG_BADGES, FLAG_PATTERNS, FLAG_SKULLS, RAIDER_FLAGS, randomFlag, readFlag, rng, writeFlag, type Flag } from '@dreadmates/shared';
import { drawBadge, fetchSkulls } from './badges.ts';
import { LETTERS, clothEdge, paintFlag } from './scene/flag.ts';

await fetchSkulls();
const all = document.getElementById('all')!, size = Number(new URLSearchParams(location.search).get('size') ?? 200);
const canvas = (w: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = w; c.height = h; all.append(c); return c.getContext('2d')!; };
FLAG_BADGES.forEach((_, i) => {
  if (!i) return;
  const g = canvas(size * 1.1 + 34, size * 1.1);
  g.fillStyle = '#17161a'; g.fillRect(0, 0, 999, 999);
  drawBadge(g, i, size * 0.55, size * 0.55, size, '#eadfc6', undefined, undefined, true);
  drawBadge(g, i, size * 1.1 + 14, 18, 20, '#eadfc6', undefined, undefined, true);
  drawBadge(g, i, size * 1.1 + 14, 60, 32, '#eadfc6', undefined, undefined, true);
  drawBadge(g, i, size * 1.1 + 14, 110, 32, '#c93a26', '#eadfc6');
});

// Then flags: the ones we ship with, one of every pattern, and sixty by chance.
const show = (f: Flag, w = 300, far = false): void => { const g = canvas(w, w * 2 / 3); g.beginPath(); g.moveTo(0, 0); for (let i = 0; i <= 16; i++) g.lineTo((far ? 1 - clothEdge(f.cut, 1 - i / 16) : clothEdge(f.cut, 1 - i / 16)) * w, i / 16 * w * 2 / 3); g.lineTo(far ? w : 0, w * 2 / 3); if (far) g.lineTo(w, 0); g.clip(); paintFlag(g, f, w, w * 2 / 3, far); g.canvas.title = writeFlag(f); };
await document.fonts.load(LETTERS);
// `?skulls=1`: only the skulls, each on eight cloths, so that between them they meet every pattern, colour, size, place and cut.
if (new URLSearchParams(location.search).has('skulls')) {
  all.replaceChildren();
  const inks = [[0, 1], [1, 0], [2, 1], [5, 0], [8, 5], [7, 1], [0, 3], [4, 2], [1, 8], [6, 9], [10, 11], [11, 5]];
  for (let i = FLAG_SKULLS; i < FLAG_BADGES.length; i++) for (let k = 0; k < 8; k++) {
    const n = (i - FLAG_SKULLS) * 8 + k, [ground, ink] = inks[n % inks.length];
    show({ pattern: (n * 5 + (n >> 3)) % FLAG_PATTERNS.length, ground, ink, second: (ground + 1 + n % 11) % 12, badge: i, size: 2 - (k + (k >> 2)) % 3, place: k % 4, cut: (k + i) % 4, name: k % 3 ? '' : 'The Salted Crows' }, 210, k > 5);
  }
  throw new Error('That is all of them.');
}
for (const t of [DEFAULT_FLAG, ...RAIDER_FLAGS]) { show(readFlag(t)!); show(readFlag(t)!, 300, true); show(readFlag(t)!, 30); }
const r = rng(Number(new URLSearchParams(location.search).get('seed') ?? 3));
FLAG_PATTERNS.forEach((_, i) => { const f = randomFlag(r); show({ ...f, pattern: i, second: f.second === f.ground ? (f.ground + 1) % 12 : f.second }, 220); });
for (let i = 0; i < 60; i++) { const f = randomFlag(r); show(f, 220); show(f, 30); }

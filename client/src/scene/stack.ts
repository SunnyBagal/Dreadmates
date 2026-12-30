/** Something written on the screen: the middle of its foot in page pixels, how wide and tall it is, and how far off its owner stands. */
export interface Label { on: boolean; x: number; y: number; wide: number; tall: number; far: number; /** How far it is lifted now, and where to. */ lift: number; to: number; /** Its place in the pile, 0 nearest. */ rank: number }
export const label = (): Label => ({ on: false, x: 0, y: 0, wide: 0, tall: 0, far: 0, lift: 0, to: 0, rank: -1 });

/** A little air between two lines, and how much further apart they must be before one comes down again. */
const AIR = 4, SLACK = 14;
/** Two change places in the pile only when one is clearly nearer: this share of the way, and this many metres. */
const CLEAR = 0.06, METRES = 0.35;

/**
 * Keeps names from lying over one another: the nearest stays over its head, and each one further off is lifted until it is clear of
 * those before it. Lifts are eased, and nothing changes places or comes down until it is well clear, so names do not hop as people walk.
 */
export function stack(all: Label[], dt: number): void {
  const order: Label[] = kept;
  order.length = 0;
  for (const l of all) if (l.on) order.push(l); else { l.lift = l.to = 0; l.rank = -1; }
  // As they were last time, newcomers last, then one pass after another of neighbours changing places.
  order.sort((a, b) => (a.rank < 0 ? 99 : a.rank) - (b.rank < 0 ? 99 : b.rank));
  for (let n = 0; n < order.length; n++) for (let i = 0; i + 1 < order.length; i++) {
    const a = order[i], b = order[i + 1], gap = a.rank < 0 || b.rank < 0 ? 0 : Math.max(METRES, a.far * CLEAR);
    if (b.far < a.far - gap) { order[i] = b; order[i + 1] = a; }
  }
  for (let i = 0; i < order.length; i++) {
    const l = order[i], fresh = l.rank < 0;
    let up = 0;
    // Each time it is lifted over one, look again at the rest.
    for (let again = true, n = 0; again && n < order.length; n++) {
      again = false;
      for (let k = 0; k < i; k++) {
        const o = order[k], slack = l.to > 0 ? SLACK : 0, foot = l.y + up, under = o.y + o.to;
        if (Math.abs(l.x - o.x) >= (l.wide + o.wide) / 2 + AIR + slack || foot >= under + o.tall + AIR - 0.01 || foot + l.tall + AIR <= under - slack) continue;
        up = under + o.tall + AIR - l.y; again = true;
      }
    }
    l.to = up; l.rank = i;
    l.lift = fresh ? up : l.lift + (up - l.lift) * (1 - Math.exp(-dt * 9));
  }
}
const kept: Label[] = [];

import { ISLANDS, PLAYER, deckHeight, floorAt, groundHeight, holdCeiling, holdHalfWidth, hullHalfWidth, islandAt, standAt, overOpening, solidTop, type Island, type ShipDef } from '@dreadmates/shared';

/**
 * Finding a way on foot. A ship or an island becomes a net of small squares, each at the height you would stand there,
 * joined wherever the shared step lets you walk from one to the next. It is worked out from the same rules that move the crew,
 * so a new wall or stair needs nothing done here.
 *
 * To get somewhere, the net is flooded outward from the goal, and everyone going there just walks downhill. The flooding is
 * spread over many steps and shared by all who want the same place.
 */
const NONE = -1;
/** The eight ways out of a square, and how far each is. */
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], LONG = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
/** Highest step up from one square to the next, and the furthest drop. */
const UP = PLAYER.step + 0.02;

export class Net {
  readonly x0: number; readonly z0: number; readonly cell: number;
  readonly cols: number; readonly rows: number;
  /** Of every square there is to stand on: which column and row, and how high. */
  readonly at: Int32Array; readonly y: Float32Array;
  /** Eight neighbours each, or -1. */
  readonly ways: Int32Array;
  /** A square with a wall beside it costs more, so nobody scrapes along. */
  readonly tight: Uint8Array;
  /** Where each column-and-row begins in `at`, squares standing above one another. */
  private first: Int32Array;

  /** `stand` puts the heights at which someone could stand at a spot into `out` and says how many. `slope` is how steep a rise is walkable between two of them. */
  constructor(x0: number, z0: number, x1: number, z1: number, cell: number, stand: (x: number, z: number, out: number[]) => void, slope: (a: number, b: number, x: number, z: number, slant: boolean) => boolean) {
    this.x0 = x0; this.z0 = z0; this.cell = cell;
    this.cols = Math.ceil((x1 - x0) / cell) + 1; this.rows = Math.ceil((z1 - z0) / cell) + 1;
    const at: number[] = [], y: number[] = [], first = new Int32Array(this.cols * this.rows + 1), out: number[] = [];
    for (let c = 0; c < this.cols * this.rows; c++) {
      first[c] = at.length;
      out.length = 0;
      stand(x0 + (c % this.cols) * cell, z0 + Math.floor(c / this.cols) * cell, out);
      for (const h of out) { at.push(c); y.push(h); }
    }
    first[this.cols * this.rows] = at.length;
    this.at = Int32Array.from(at); this.y = Float32Array.from(y); this.first = first;
    const n = at.length;
    this.ways = new Int32Array(n * 8).fill(NONE); this.tight = new Uint8Array(n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
      const x = at[i] % this.cols + DX[k], z = Math.floor(at[i] / this.cols) + DZ[k];
      if (x < 0 || z < 0 || x >= this.cols || z >= this.rows) continue;
      for (let j = first[z * this.cols + x], e = first[z * this.cols + x + 1]; j < e; j++) {
        if (slope(y[i], y[j], x0 + (x - DX[k] / 2) * cell, z0 + (z - DZ[k] / 2) * cell, k > 3) && (this.ways[i * 8 + k] < 0 || Math.abs(y[j] - y[i]) < Math.abs(y[this.ways[i * 8 + k]] - y[i]))) this.ways[i * 8 + k] = j;
      }
    }
    // No cutting a corner: a slanting step needs both squares beside it.
    for (let i = 0; i < n; i++) {
      const w = i * 8;
      if (this.ways[w] < 0 || this.ways[w + 2] < 0) this.ways[w + 4] = NONE;
      if (this.ways[w] < 0 || this.ways[w + 3] < 0) this.ways[w + 5] = NONE;
      if (this.ways[w + 1] < 0 || this.ways[w + 2] < 0) this.ways[w + 6] = NONE;
      if (this.ways[w + 1] < 0 || this.ways[w + 3] < 0) this.ways[w + 7] = NONE;
      for (let k = 0; k < 4; k++) if (this.ways[w + k] < 0) this.tight[i] = 1;
    }
    this.prune();
  }
  /** Only the largest stretch of ground counts. Nobody is sent to a nook that cannot be walked to. */
  private prune(): void {
    const n = this.size, mark = new Int32Array(n), todo: number[] = [];
    let best = 0, most = 0, id = 0;
    for (let s = 0; s < n; s++) {
      if (mark[s]) continue;
      let count = 0; mark[s] = ++id; todo.push(s);
      while (todo.length) { const i = todo.pop()!; count++; for (let k = 0; k < 8; k++) { const j = this.ways[i * 8 + k]; if (j >= 0 && !mark[j]) { mark[j] = id; todo.push(j); } } }
      if (count > most) { most = count; best = id; }
    }
    for (let i = 0; i < n; i++) if (mark[i] !== best) this.y[i] = NaN;
  }
  get size(): number { return this.at.length; }
  x(i: number): number { return this.x0 + (this.at[i] % this.cols) * this.cell; }
  z(i: number): number { return this.z0 + Math.floor(this.at[i] / this.cols) * this.cell; }
  /** The square under a point, as near its height as can be, or -1. */
  under(x: number, y: number, z: number, off = 0.9): number {
    const c = Math.round((x - this.x0) / this.cell), r = Math.round((z - this.z0) / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return NONE;
    let best = NONE;
    for (let j = this.first[r * this.cols + c], e = this.first[r * this.cols + c + 1]; j < e; j++) { const d = Math.abs(this.y[j] - y); if (d < off) { off = d; best = j; } }
    return best;
  }
  /** The nearest square to a point, looking a little way round it. */
  near(x: number, y: number, z: number, reach = 1.2): number {
    let best = this.under(x, y, z);
    if (best >= 0) return best;
    let least = Infinity;
    const n = Math.ceil(reach / this.cell);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
      const j = this.under(x + a * this.cell, y, z + b * this.cell);
      if (j < 0) continue;
      const d = Math.hypot(this.x(j) - x, this.z(j) - z) + Math.abs(this.y[j] - y);
      if (d < least) { least = d; best = j; }
    }
    return best;
  }
  /** Could you walk straight from a spot on square `i` to a point? */
  clear(i: number, ax: number, az: number, x: number, z: number): boolean {
    const n = Math.ceil(Math.hypot(x - ax, z - az) / (this.cell * 0.45));
    let was = i;
    for (let k = 1; k <= n; k++) {
      const px = ax + (x - ax) * k / n, pz = az + (z - az) * k / n;
      const j = this.under(px, this.y[was], pz, UP + 0.12);
      if (j < 0) return false;
      if (j !== was) { let joined = false; for (let w = 0; w < 8; w++) if (this.ways[was * 8 + w] === j) { joined = true; break; } if (!joined) return false; }
      was = j;
    }
    return true;
  }
}

/** The way to one place from everywhere, as far as it has been worked out. */
export class Field {
  readonly net: Net; goal: number;
  readonly far: Float32Array;
  used = 0;
  private heap: Int32Array; private n = 0;
  constructor(net: Net, goal: number) { this.net = net; this.far = new Float32Array(net.size); this.heap = new Int32Array(net.size * 3 + 8); this.goal = goal; this.reset(goal); }
  reset(goal: number): void { this.goal = goal; this.far.fill(Infinity); this.n = 0; this.far[goal] = 0; this.push(goal); }
  get done(): boolean { return this.n === 0; }
  private push(i: number): void {
    const { heap, far } = this;
    if (this.n >= heap.length) return;
    let k = this.n++;
    while (k > 0) { const up = (k - 1) >> 1; if (far[heap[up]] <= far[i]) break; heap[k] = heap[up]; k = up; }
    heap[k] = i;
  }
  private pop(): number {
    const { heap, far } = this, top = heap[0], last = heap[--this.n];
    let k = 0;
    for (;;) {
      let c = k * 2 + 1;
      if (c >= this.n) break;
      if (c + 1 < this.n && far[heap[c + 1]] < far[heap[c]]) c++;
      if (far[heap[c]] >= far[last]) break;
      heap[k] = heap[c]; k = c;
    }
    heap[k] = last;
    return top;
  }
  /** Flood on for up to `budget` squares, or until `want` is reached. Gives how many it did. */
  grow(budget: number, want: number): number {
    const { net, far } = this;
    let did = 0;
    while (this.n > 0 && did < budget && (want < 0 || far[want] === Infinity || far[this.heap[0]] < far[want])) {
      const i = this.pop();
      did++;
      for (let k = 0; k < 8; k++) {
        // Outward from the goal, so what matters is whether you could walk back from there to here.
        const j = net.ways[i * 8 + k];
        if (j < 0) continue;
        const d = far[i] + LONG[k] * net.cell * (net.tight[j] ? 1.6 : 1);
        if (d < far[j] - 1e-4) { far[j] = d; this.push(j); }
      }
    }
    return did;
  }
  /** The next square downhill, or the same one at the goal. */
  next(i: number): number {
    let best = i, least = this.far[i];
    for (let k = 0; k < 8; k++) { const j = this.net.ways[i * 8 + k]; if (j >= 0 && this.far[j] < least) { least = this.far[j]; best = j; } }
    return best;
  }
}

const R = PLAYER.radius;
/** The inside and decks of a ship. */
function deckNet(d: ShipDef): Net {
  const fits = (x: number, y: number, z: number): boolean => {
    const low = y < d.deck - PLAYER.step;
    if (low) {
      const h = d.hold;
      if (z < h.z0 + R || z > h.z1 - R || Math.abs(x) > holdHalfWidth(d, z, h.floor + 0.25) - R) return false;
      if (!overOpening(d, x, z) && y + PLAYER.height > holdCeiling(d, z) - 0.02 + 0.06) return false;
    } else if (y < d.nest.y - 1 && (z < d.stern + 0.55 || z > d.bow - 0.9 || Math.abs(x) > hullHalfWidth(d, z) - 0.5)) return false;
    for (const s of d.solids) {
      if (y + PLAYER.height <= s.bot || y >= solidTop(s, z) - PLAYER.step) continue;
      const cx = x - Math.max(s.x0, Math.min(s.x1, x)), cz = z - Math.max(s.z0, Math.min(s.z1, z));
      if (cx * cx + cz * cz < (R - 0.02) ** 2) return false;
    }
    return true;
  };
  return new Net(-Math.ceil(d.beam * 4) / 4, Math.floor(d.stern), d.beam, d.bow, 0.25, (x, z, out) => {
    const attempt = (from: number, step = false): void => {
      const y = floorAt(d, x, z, from);
      // Decks and stairs, not the tops of guns and tables.
      if (!step && ![d.hold.floor, d.deck, d.quarterdeck, d.forecastle].some((h) => Math.abs(h - y) < 0.01)) return;
      if (y > -99 && Math.abs(floorAt(d, x, z, y) - y) < 0.01 && !out.some((o) => Math.abs(o - y) < 0.3) && fits(x, y, z)) out.push(y);
    };
    for (const from of [d.hold.floor, d.deck, deckHeight(d, z)]) attempt(from);
    // Stairs, at whatever height they have reached here.
    for (const s of d.solids) if (s.top0 !== s.top1 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) attempt(solidTop(s, z), true);
    // On and off stairs squarely, never slanting over their side.
  }, (a, b, _x, _z, slant) => Math.abs(a - b) < (slant ? 0.05 : UP));
}

/** Ground nobody should walk to: deeper than this you swim. */
const DEEP = -0.95;
/** Round the tide island they know the way over the sand bars too. Whether the sea is out is asked before they go (`bare`), and if it catches them they swim. */
const FLATS = -1.9;
/** The most a pier's planks may stand above the sand where he steps on to them. */
const LEDGE = 0.25;
/** An island, its pier and its shallows. */
function shoreNet(i: Island): Net {
  const r = i.shoals ? Math.max(...i.shoals.map((b) => Math.hypot(b.x1, b.z1) + b.r + 1)) : i.r * 1.25, deep = i.shoals ? FLATS : DEEP;
  const west = Math.min(i.x - r, ...i.boxes.map((b) => b.x0 - 1)), east = Math.max(i.x + r, ...i.boxes.map((b) => b.x1 + 1));
  return new Net(Math.floor(west), Math.floor(i.z - r), east, i.z + r, 0.8, (x, z, out) => {
    const y = standAt(x, z);
    if (y < deep) return;
    for (const b of i.solids) if (x > b.x0 - R - 0.05 && x < b.x1 + R + 0.05 && z > b.z0 - R - 0.05 && z < b.z1 + R + 0.05 && y + PLAYER.height > b.bot && y < b.top - PLAYER.step) return;
    for (const o of i.posts) if (y <= o.top - PLAYER.step && Math.hypot(x - o.x, z - o.z) < o.r + R + 0.12) return;
    // Not on top of walls and counters.
    if (y > groundHeight(x, z) + 1.6 && !i.boxes.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1)) return;
    out.push(y);
  }, (a, b, x, z) => {
    // On to a pier only where its planks are nearly level with the sand: coming up beside them any lower, he would slide along the edge and off again.
    if (Math.abs(a - b) > LEDGE && i.boxes.some((k) => Math.abs(Math.max(a, b) - k.top) < 0.01 && x > k.x0 - 0.8 && x < k.x1 + 0.8 && z > k.z0 - 0.8 && z < k.z1 + 0.8)) return false;
    return Math.abs(a - b) < UP || Math.abs(groundHeight(x, z) - (a + b) / 2) < 0.4;
  });
}

/** By the ship's level: every room has its own copy of her, and a crew may change ships. */
const decks = new Map<number, Net>(), shores = new Map<number, Net>();
export function deckOf(d: ShipDef): Net { let n = decks.get(d.level); if (!n) decks.set(d.level, (n = deckNet(d))); return n; }
export function shoreOf(i: Island): Net { let n = shores.get(i.id); if (!n) shores.set(i.id, (n = shoreNet(i))); return n; }
/** Work out every island before anyone sails, so no voyage has to wait for it. */
export function chart(): void { for (const i of ISLANDS) shoreOf(i); }
export const shoreAt = (x: number, z: number): Net | undefined => { const i = islandAt(x, z); return i && shoreOf(i); };

/** Squares all mates together may flood in one step. */
const THRIFT = 700;
/** The ways worked out lately, kept until something newer needs the room. */
export class Ways {
  private fields: Field[] = [];
  private clock = 0;
  private left = THRIFT;
  begin(): void { this.left = THRIFT; this.clock++; }
  /** The way to a place on a net, worked out at least as far as square `from` if there is thrift left for it. Undefined while it is not. */
  to(net: Net, goal: number, from: number): Field | undefined {
    let f: Field | undefined;
    for (const o of this.fields) if (o.net === net && o.goal === goal) { f = o; break; }
    if (!f) {
      if (this.left <= 0) return undefined;
      let same = 0, old: Field | undefined;
      for (const o of this.fields) if (o.net === net) { same++; if (!old || o.used < old.used) old = o; }
      if (same >= 14 && old) { f = old; f.reset(goal); } else this.fields.push((f = new Field(net, goal)));
    }
    f.used = this.clock;
    if (f.far[from] === Infinity && !f.done) this.left -= f.grow(this.left, from);
    return f.far[from] === Infinity ? undefined : f;
  }
  /** Is there no way at all? Only certain once the whole net has been flooded. */
  never(net: Net, goal: number, from: number): boolean { for (const o of this.fields) if (o.net === net && o.goal === goal) return o.done && o.far[from] === Infinity; return false; }
}

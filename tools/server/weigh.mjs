// Which synced fields change, how often, and about what they weigh: one byte to say which field, then the number itself.
// It looks at the state just before each update goes out. What one player in particular is not sent is not known here.
const SIZE = { uint8: 1, int8: 1, boolean: 1, uint16: 2, int16: 2, uint32: 4, float32: 4, float64: 8 };

export class Weigh {
  constructor(state) { this.state = state; this.was = new Map(); this.sum = new Map(); this.patches = 0; }
  reset() { this.sum.clear(); this.patches = 0; }
  patch() { this.patches++; this.walk(this.state, ''); }
  add(k, n) { this.sum.set(k, (this.sum.get(k) ?? 0) + n); }
  /** Items of a list or a map are added up under one name. */
  walk(o, path, id = path) {
    const meta = o?.constructor?.[Symbol.metadata];
    if (!meta) {
      if (typeof o?.forEach === 'function') o.forEach((v, k) => { if (v && typeof v === 'object') this.walk(v, path, `${id}[${k}]`); else this.leaf(v, path, `${id}[${k}]`, 1); });
      return;
    }
    let any = false;
    for (let i = 0; meta[i]; i++) {
      const { name, type } = meta[i], v = o[name];
      if (v && typeof v === 'object') this.walk(v, path ? `${path}.${name}` : name, id ? `${id}.${name}` : name);
      else any = this.leaf(v, path ? `${path}.${name}` : name, id ? `${id}.${name}` : name, typeof type === 'string' ? SIZE[type] ?? 1 + String(v ?? '').length : type?.quantized ? type.quantized.bits / 8 : 1) || any;
    }
    // Each thing that changed is named first.
    if (any && path) this.add(`${path} (naming it)`, 2);
  }
  leaf(v, path, id, size) {
    if (Object.is(this.was.get(id), v)) return false;
    this.was.set(id, v); this.add(path, 1 + size);
    return true;
  }
  print(n = 24) {
    const all = [...this.sum].map(([k, b]) => [k, b / this.patches]).sort((x, y) => y[1] - x[1]);
    console.log(`  about ${all.reduce((s, x) => s + x[1], 0).toFixed(0)} bytes of changes an update:`);
    for (const [k, b] of all.slice(0, n)) console.log(`    ${k.padEnd(28)} ${b.toFixed(1)}`);
  }
}

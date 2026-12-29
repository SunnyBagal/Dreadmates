/** Counts of how often each size was seen, so millions of timings cost nothing to keep and can be added up across processes. */
export class Hist {
  constructor(step, n = 20000) { this.step = step; this.bins = new Uint32Array(n); this.n = 0; this.sum = 0; this.max = 0; }
  add(v) { this.bins[Math.min(this.bins.length - 1, Math.max(0, Math.floor(v / this.step)))]++; this.n++; this.sum += v; if (v > this.max) this.max = v; }
  reset() { this.bins.fill(0); this.n = this.sum = this.max = 0; }
  /** Small enough to send between processes. */
  pack() { const at = []; this.bins.forEach((c, i) => { if (c) at.push(i, c); }); return { step: this.step, size: this.bins.length, n: this.n, sum: this.sum, max: this.max, at }; }
  static merge(packs) {
    const h = new Hist(packs[0].step, packs[0].size);
    for (const p of packs) { for (let i = 0; i < p.at.length; i += 2) h.bins[p.at[i]] += p.at[i + 1]; h.n += p.n; h.sum += p.sum; h.max = Math.max(h.max, p.max); }
    return h;
  }
  /** The value that this share of them stay at or under, to the nearest bin. */
  at(q) { let left = q * this.n; for (let i = 0; i < this.bins.length; i++) if ((left -= this.bins[i]) <= 0 && this.n) return Math.min(this.max, (i + 1) * this.step); return this.max; }
  /** Share above a value. */
  over(v) { let c = 0; for (let i = Math.ceil(v / this.step); i < this.bins.length; i++) c += this.bins[i]; return this.n ? c / this.n : 0; }
  summary(d = 2) { const r = (v) => +v.toFixed(d); return { p50: r(this.at(0.5)), p95: r(this.at(0.95)), p99: r(this.at(0.99)), max: r(this.max), mean: r(this.n ? this.sum / this.n : 0), n: this.n }; }
}

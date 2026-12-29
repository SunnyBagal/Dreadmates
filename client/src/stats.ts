import type { WebGLInfo } from 'three';
import type { Net } from './net.ts';

/** Frame timing over the last minute or so, and the on-screen readout. */
export class Stats {
  private ring = new Float32Array(3600);
  private n = 0;
  private shown = 0;
  private el = document.getElementById('stats')!;
  cpu = 0;
  calls = 0;
  triangles = 0;

  frame(ms: number, cpu: number): void {
    this.ring[this.n++ % this.ring.length] = ms;
    this.cpu += (cpu - this.cpu) * 0.05;
  }
  reset(): void { this.n = 0; }
  summary(): { frames: number; mean: number; p95: number; p99: number; max: number } {
    const a = this.ring.slice(0, Math.min(this.n, this.ring.length)).sort();
    const at = (q: number) => a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;
    return { frames: a.length, mean: a.reduce((s, v) => s + v, 0) / (a.length || 1), p95: at(0.95), p99: at(0.99), max: a[a.length - 1] ?? 0 };
  }
  toggle(): void { this.el.hidden = !this.el.hidden; }

  show(now: number, net: Net, info: WebGLInfo, size: string): void {
    if (this.el.hidden || now - this.shown < 500) return;
    this.shown = now;
    const s = this.summary(), t = net.timeline;
    this.el.textContent = [
      `fps        ${(1000 / (s.mean || 1)).toFixed(0)}   ${size}`,
      `frame ms   p95 ${s.p95.toFixed(1)}  p99 ${s.p99.toFixed(1)}  worst ${s.max.toFixed(0)}`,
      `script ms  ${this.cpu.toFixed(1)}`,
      `draw calls ${this.calls}`,
      `triangles  ${(this.triangles / 1000).toFixed(0)}k`,
      `ping       ${net.ping.toFixed(0)} ms   jitter ${(t.jitter * 1000).toFixed(0)} ms`,
      `correction ${(net.correction * 100).toFixed(1)} cm`,
      `view delay ${(t.delay * 1000).toFixed(0)} ms`,
      `gpu items  ${info.memory.geometries} meshes  ${info.memory.textures} textures`,
    ].join('\n');
  }
}

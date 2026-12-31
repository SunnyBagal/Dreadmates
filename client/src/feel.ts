import type { Net } from './net.ts';

/** Seconds of play between two words to the server on how the game runs here. */
const EVERY = 60;

/**
 * Tells the server how smoothly the game runs on this machine: a few numbers a minute, for a playtest's log, and nothing about who we are.
 * Only frames on deck count, not the title or a panel.
 */
export class Feel {
  private ring = new Float32Array(4000);
  private n = 0;
  private span = 0;
  private start = 0;

  /** On deck. The first time says how long that took from opening the page. */
  deck(): void { this.start ||= performance.now() / 1000; }
  frame(ms: number, net: Net, sharp: number, storm: number): void {
    // A tab that was hidden says nothing about the machine.
    if (ms > 1000) return;
    // The last half minute of the span at 120 Hz, all of it at 60.
    this.ring[this.n++ % this.ring.length] = ms;
    if ((this.span += ms / 1000) < EVERY) return;
    const a = this.ring.slice(0, Math.min(this.n, this.ring.length)).sort(), at = (q: number): number => a[Math.floor(a.length * q)];
    net.room.send('feel', { p95: at(0.95), p99: at(0.99), ping: net.ping, sharp, storm, ...(this.start > 0 ? { start: this.start } : {}) });
    this.n = this.span = 0; this.start = -1;
  }
}

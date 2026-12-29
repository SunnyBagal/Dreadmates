/** Every sound is made here from noise and sine waves. Nothing is downloaded. */
export class Audio {
  private ctx: AudioContext | undefined;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private level = 0.8;

  /** Browsers only allow sound after a click or key, so this is called from one. */
  wake(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    const squash = c.createDynamicsCompressor();
    this.out = c.createGain();
    this.out.gain.value = this.level;
    this.out.connect(squash).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  volume(v: number): void { this.level = v; if (this.ctx) this.out.gain.value = v; }

  /** Filtered noise that falls from one pitch to another. */
  private hiss(gain: number, from: number, to: number, seconds: number, after = 0, type: BiquadFilterType = 'lowpass'): void {
    const c = this.ctx!, t = c.currentTime + after, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    s.connect(f).connect(g).connect(this.out);
    s.start(t, Math.random()); s.stop(t + seconds + 0.05);
  }
  private tone(gain: number, from: number, to: number, seconds: number, after = 0, type: OscillatorType = 'sine'): void {
    const c = this.ctx!, t = c.currentTime + after, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + seconds + 0.05);
  }
  private near(far: number, reach: number): number { return this.ctx?.state === 'running' ? 1 / (1 + (far / reach) ** 2) : 0; }

  /** A crack, a thump you feel, and a roll that dies away. Far guns are late and dull. */
  boom(far: number): void {
    const v = this.near(far, 45); if (v < 0.01) return;
    const late = Math.min(0.8, far / 340), dull = 1 / (1 + far / 50);
    this.hiss(0.9 * v * dull, 5200, 300, 0.16, late);
    this.tone(1.1 * v, 118, 30, 0.62, late);
    this.hiss(0.75 * v, 900 * dull + 160, 55, 1.5, late + 0.02);
  }
  splash(far: number): void {
    const v = this.near(far, 22); if (v < 0.02) return;
    this.hiss(0.4 * v, 2600, 420, 0.8, 0, 'bandpass'); this.hiss(0.3 * v, 700, 120, 0.5);
  }
  /** Timber breaking. */
  crash(far: number): void {
    const v = this.near(far, 30); if (v < 0.02) return;
    this.tone(0.7 * v, 150, 45, 0.3); this.hiss(0.8 * v, 3400, 260, 0.38);
    for (let i = 0; i < 5; i++) this.hiss(0.35 * v, 2600 + Math.random() * 1500, 900, 0.05, 0.05 + Math.random() * 0.35, 'bandpass');
  }
  knock(): void { if (!this.near(0, 1)) return; this.tone(0.35, 230, 120, 0.09, 0, 'triangle'); this.hiss(0.25, 1900, 600, 0.05); }
  bell(times: number): void {
    if (!this.near(0, 1)) return;
    for (let i = 0; i < times; i++) { this.tone(0.2, 1320, 1300, 1.1, i * 0.32); this.tone(0.1, 3170, 3150, 0.5, i * 0.32); }
  }
}

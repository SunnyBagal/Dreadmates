import { dazed } from '@dreadmates/shared';
import type { Audio } from './audio.ts';

/** How much of the picture the second one is, how far it stands off, in shares of the width, and across how many pixels it is drawn: it need not be sharp. */
const GHOST = { strength: 0.5, off: 0.022, wide: 960 } as const;
/**
 * A ringing head, as it is from inside: everything twice, the second drifting about the first, and a high note that fades. The view goes on answering to the hand.
 * It is as mild as the sway setting, and not there at all for whoever wants no motion.
 */
export class Dazed {
  private canvas = document.createElement('canvas'); private g = this.canvas.getContext('2d', { alpha: false });
  private still = matchMedia('(prefers-reduced-motion: reduce)');
  private picture: HTMLCanvasElement; private was = 0; private on = false;
  /** It lies on the picture of the game, and under every word and dial. */
  constructor(picture: HTMLCanvasElement) {
    this.picture = picture;
    Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
    this.canvas.hidden = true; picture.after(this.canvas);
  }
  /** In the same breath as the picture was drawn, or there is nothing left of it to copy. */
  update(me: { daze?: number }, sway: number, clock: number, audio: Audio): void {
    const { picture } = this;
    const n = me.daze ?? 0;
    // Heard whatever the setting is.
    if (n > this.was + 30) audio.play(0, 10, (g, a) => { a.tone(0.09 * g, 3150, 3120, 3.4, 0.05, 'sine'); a.tone(0.05 * g, 4710, 4690, 2.6, 0.05, 'sine'); a.tone(0.5 * g, 70, 34, 0.7, 0, 'sine'); });
    this.was = n;
    const k = this.still.matches ? 0 : dazed(me) * Math.min(1, sway * 1.6), on = k > 0.02 && !!this.g;
    if (on !== this.on) { this.on = on; this.canvas.hidden = !on; }
    if (!on) return;
    const w = GHOST.wide, h = Math.round(w * picture.height / Math.max(1, picture.width));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.g!.drawImage(picture, 0, 0, w, h);
    this.canvas.style.opacity = (GHOST.strength * k).toFixed(3);
    this.canvas.style.transform = `translate(${(Math.sin(clock * 1.7) * GHOST.off * 100 * k).toFixed(2)}%, ${(Math.sin(clock * 2.3 + 1) * GHOST.off * 45 * k).toFixed(2)}%) scale(${(1 + 0.03 * k).toFixed(3)})`;
  }
}

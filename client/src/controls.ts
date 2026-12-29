import { BTN, clamp, type PlayerInput } from '@dreadmates/shared';

/** Keyboard and mouse. A tap shorter than one step is remembered, so a quick press is never lost. */
export class Controls {
  yaw = 0;
  pitch = -0.05;
  active = false;
  sensitivity = 1;
  invert = false;
  /** Tests have no captured mouse, but still need to click. */
  free = false;
  /** The left button is down: fire, and keep firing as each shot is loaded. */
  firing = false;
  /** Pressed since it was last looked at. */
  clicked = false;
  onKey: (code: string) => void = () => {};
  /** Cmd went down: the system wants the mouse, for a screenshot or another app. */
  onCommand: () => void = () => {};
  private down = new Set<string>();
  /** Keys pressed since the last frame looked. */
  private fresh = new Set<string>();
  private taps = 0;

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // The Mac never says when a key is let go while Cmd is held, so forget them all, and leave Cmd's own combinations alone.
      if (e.key === 'Meta') { this.release(); this.onCommand(); return; }
      if (e.metaKey) return;
      this.onKey(e.code);
      if (!this.active) return;
      if (['Space', 'Tab', 'F3'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      this.down.add(e.code); this.fresh.add(e.code);
      if (e.code === 'Space') this.taps |= BTN.JUMP;
      if (e.code === 'KeyF') this.taps |= BTN.USE;
      if (e.code === 'KeyE') this.taps |= BTN.EAT;
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('mousedown', (e) => {
      if (e.button !== 0 || !this.active || !(document.pointerLockElement || this.free)) return;
      this.firing = this.clicked = true;
      this.taps |= BTN.FIRE;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.firing = false; });
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      if (!this.active || !document.pointerLockElement) return;
      // Some browsers report one huge jump when the pointer is first captured.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.yaw -= e.movementX * 0.0022 * this.sensitivity;
      this.pitch = clamp(this.pitch - e.movementY * 0.0022 * this.sensitivity * (this.invert ? -1 : 1), -1.45, 1.45);
    });
  }
  /** Is this key being held? */
  holding(code: string): boolean { return this.active && this.down.has(code); }
  /** Was this key pressed since the last frame? */
  tapped(code: string): boolean { return this.active && this.fresh.has(code); }
  /** The frame has seen every press. */
  seen(): void { this.clicked = false; this.fresh.clear(); }
  release(): void { this.down.clear(); this.taps = 0; this.firing = false; }
  private axis(neg: string, pos: string, neg2: string, pos2: string): number {
    const d = this.down;
    return (d.has(pos) || d.has(pos2) ? 1 : 0) - (d.has(neg) || d.has(neg2) ? 1 : 0);
  }
  fill = (i: PlayerInput): void => {
    const on = this.active;
    i.mx = on ? this.axis('KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight') : 0;
    i.mz = on ? this.axis('KeyS', 'KeyW', 'ArrowDown', 'ArrowUp') : 0;
    const full = Math.PI * 2;
    i.yaw = ((this.yaw % full) + full) % full;
    i.pitch = this.pitch;
    i.buttons = on ? (this.down.has('Space') ? BTN.JUMP : 0) | (this.down.has('KeyF') ? BTN.USE : 0) | (this.down.has('KeyR') ? BTN.MEND : 0) | (this.down.has('KeyE') ? BTN.EAT : 0) | (this.firing ? BTN.FIRE : 0) | this.taps : 0;
    this.taps = 0;
  };
}

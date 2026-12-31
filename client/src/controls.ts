import { BTN, HANDS, ITEM, clamp, type PlayerInput } from '@dreadmates/shared';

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
  /** The right button: the blade is held up. */
  warding = false;
  /** Steps for which a click with the blade is still remembered, so one that comes while the last cut is ending is not lost. */
  private strike = 0;
  /** Pressed since it was last looked at. */
  clicked = false;
  /** The trigger counts as held until then, in page time: a cannon asked for while it loads goes off the moment it can, whatever the network does. */
  pulled = 0;
  /** What we want in hand, one of ITEM. */
  item: number = ITEM.HANDS;
  /** R has a hole to mend here, so it does not also reload. */
  mending = false;
  /** The trader's list is open, so the number keys buy. */
  trading = false;
  /** Where the crosshair points in the world, and the moment on screen, for judging shots. Set each frame. */
  aimYaw = 0; aimPitch = 0; saw = 0;
  /** The right button is down: with empty hands, that is the spyglass. */
  get peeking(): boolean { return this.warding; }
  /** The wheel moves the spyglass, not the hand. `zoomed` counts notches until they are looked at, in being positive. */
  zooming = false; zoomed = 0;
  /** Slows the mouse while things are seen close up. */
  fine = 1;
  private rolled = 0;
  /** While something else has the mouse and the numbers: the orders wheel. `pick` says whether it took the key. */
  lean: ((dx: number, dy: number) => void) | undefined;
  pick: ((code: string) => boolean) | undefined;
  /** The mouse buttons point at the sea chart, and neither fire nor guard. */
  point: ((button: number) => void) | undefined;
  onKey: (code: string) => void = () => {};
  /** Cmd went down: the system wants the mouse, for a screenshot or another app. */
  onCommand: () => void = () => {};
  private down = new Set<string>();
  /** Keys pressed since the last frame looked. */
  private fresh = new Set<string>();
  private taps = 0;
  /** X was pressed, however briefly. */
  private called = false;

  constructor() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      // The Mac never says when a key is let go while Cmd is held, so forget them all, and leave Cmd's own combinations alone.
      if (e.key === 'Meta') { this.release(); this.onCommand(); return; }
      if (e.metaKey) return;
      this.onKey(e.code);
      if (!this.active) return;
      if (['Space', 'Tab', 'F3'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (this.pick?.(e.code)) return;
      this.down.add(e.code); this.fresh.add(e.code);
      if (e.code === 'Space') this.taps |= BTN.JUMP;
      if (e.code === 'KeyF') this.taps |= BTN.USE;
      if (e.code === 'KeyG') this.taps |= BTN.EAT;
      if (e.code === 'KeyC') this.taps |= BTN.DIVE;
      if (e.code === 'KeyQ') this.taps |= BTN.ABILITY;
      if (e.code === 'KeyX') this.called = true;
      if (e.code === 'KeyR' && !this.mending) this.taps |= BTN.LOAD;
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
      // The same key again puts the spyglass away.
      if (n >= 0 && !this.trading) this.item = n === ITEM.GLASS && this.item === n ? ITEM.HANDS : n;
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('mousedown', (e) => {
      if (!this.active || !(document.pointerLockElement || this.free)) return;
      if (this.point) return this.point(e.button);
      if (e.button === 2) this.warding = true;
      if (e.button !== 0) return;
      this.strike = 14;
      this.firing = this.clicked = true;
      this.taps |= BTN.FIRE;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.firing = false; if (e.button === 2) this.warding = false; });
    addEventListener('wheel', (e) => {
      if (!this.active || !(document.pointerLockElement || this.free) || Math.abs(e.deltaY) < 4) return;
      // One notch is one weapon, and a trackpad's long glide is not twenty.
      const now = performance.now(), fresh = now - this.rolled > 130;
      this.rolled = now;
      if (fresh && this.zooming) this.zoomed += e.deltaY > 0 ? -1 : 1;
      else if (fresh) this.item = (this.item + (e.deltaY > 0 ? 1 : 3)) % 4;
    }, { passive: true });
    addEventListener('blur', () => this.release());
    addEventListener('mousemove', (e) => {
      if (this.lean && this.active) return this.lean(e.movementX, e.movementY);
      if (!this.active || !document.pointerLockElement) return;
      // Some browsers report one huge jump when the pointer is first captured.
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.yaw -= e.movementX * 0.0022 * this.sensitivity * this.fine;
      this.pitch = clamp(this.pitch - e.movementY * 0.0022 * this.sensitivity * this.fine * (this.invert ? -1 : 1), -1.45, 1.45);
    });
  }
  /** Is this key being held? */
  holding(code: string): boolean { return this.active && this.down.has(code); }
  /** Was this key pressed since the last frame? */
  tapped(code: string): boolean { return this.active && this.fresh.has(code); }
  /** The frame has seen every press. */
  seen(): void { this.clicked = false; this.fresh.clear(); }
  release(): void { this.down.clear(); this.taps = 0; this.called = false; this.strike = 0; this.firing = this.warding = false; this.pulled = 0; }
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
    i.buttons = on ? (this.down.has('Space') ? BTN.JUMP : 0) | (this.down.has('KeyF') ? BTN.USE : 0) | (this.down.has('KeyR') ? BTN.MEND | (this.mending ? 0 : BTN.LOAD) : 0) | (this.down.has('KeyG') ? BTN.EAT : 0) | (this.down.has('KeyQ') ? BTN.ABILITY : 0) | (this.down.has('KeyC') ? BTN.DIVE : 0) | (this.firing || performance.now() < this.pulled ? BTN.FIRE : 0) | this.taps | (this.strike > 0 && this.item === ITEM.SWORD ? BTN.FIRE : 0) : 0;
    this.taps = 0; this.strike = Math.max(0, this.strike - 1);
    i.item = this.peeking && this.item === ITEM.HANDS ? ITEM.GLASS : this.item; i.hands = on ? (this.warding ? HANDS.GUARD : 0) | (this.called || this.down.has('KeyX') ? HANDS.ULT : 0) : 0; this.called = false; i.aimYaw = this.aimYaw; i.aimPitch = this.aimPitch; i.seen = this.saw;
  };
}

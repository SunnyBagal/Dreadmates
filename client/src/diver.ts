import type * as THREE from 'three';
import { BREATH, FRAME, MAX_CREW, isUnder } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Net } from './net.ts';
import type { Underworld } from './scene/deep.ts';
import { C, S } from './timeline.ts';

/** Breath, seen and heard: the bubbles everyone under water lets out, your own heart when air runs short, and the gasp as you come up. */
export class Diver {
  private next = new Float32Array(MAX_CREW); private beat = 0; private hum = 0; private deep = 0; private was = false;

  update(net: Net, feet: (slot: number) => THREE.Vector3, eyeUnder: boolean, depths: Underworld, audio: Audio, dt: number): void {
    const T = net.timeline.now, me = net.self;
    for (let i = 0; i < MAX_CREW; i++) {
      const at = S.crew + i * C.size, mine = i === net.slot;
      if (!mine && T[at + C.on] !== 1) continue;
      const frame = mine ? me.frame : T[at + C.frame], y = mine ? me.y : T[at + C.y];
      if (frame !== FRAME.WATER || !isUnder({ frame, y })) { this.next[i] = 0.5; continue; }
      if ((this.next[i] -= dt) > 0) continue;
      this.next[i] = 2.6 + Math.random() * 1.8;
      const f = feet(i), yaw = mine ? me.yaw ?? 0 : T[at + C.yaw];
      // From the mouth, and for yourself a little ahead, or they would burst in your eyes.
      const out = mine ? 0.55 : 0.4;
      depths.gulp(f.x + Math.sin(yaw) * out, f.y + (mine ? 1.2 : 1.3), f.z + Math.cos(yaw) * out, mine ? 7 : 9);
      if (mine) audio.bubbles();
    }
    const under = isUnder(me), air = net.breath;
    if (under) this.deep += dt;
    if (this.was && !under) { if (this.deep > 4) audio.gasp(air < 0.5 ? 1 : 0.5); this.deep = 0; }
    this.was = under;
    // Quicker as it runs out.
    if (under && air < BREATH.low && (this.beat -= dt) < 0) { this.beat = 0.62 + air * 1.3; audio.heart(1 - air / BREATH.low); }
    if (eyeUnder && (this.hum -= dt) < 0) { this.hum = 3.4; audio.depths(); }
  }
}

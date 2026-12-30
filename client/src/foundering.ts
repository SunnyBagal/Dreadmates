import type * as THREE from 'three';
import { BODIES, FRAME, clamp, hullHalfWidth, shipToWorld, smoothstep, type Pose, type Sea, type ShipDef, type Vec3 } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Net } from './net.ts';
import type { Underworld } from './scene/deep.ts';
import { C, S } from './timeline.ts';

/** How far down she is when the picture starts to go, and when it has gone. 0 is awash and 1 is lost. */
const GOING = 0.8, GONE = 0.97;
/** Seconds of dark before the picture opens on the next ship, and seconds it takes to open. */
const DARK = 0.35, OPEN = 1.3;

/** Riding the ship down: air streaming out of her, her timbers complaining, the dark at the end of it, and waking on the next one. */
export class Foundering {
  /** 0 while she floats, and up to 1 as she goes under. */
  sink = 0;
  private veil: HTMLElement;
  private shown = 0; private dark = 0; private open = 0; private creak = 0; private roar = 0; private riding = false; private known = false; private off = false; private sank = false;
  private at: Vec3 = { x: 0, y: 0, z: 0 }; private was: Vec3 = { x: 0, y: 0, z: 0 };

  constructor() {
    this.veil = Object.assign(document.createElement('div'), { id: 'veil' });
    // Under the words, so that what is said over the dark can be read.
    document.body.insertBefore(this.veil, document.getElementById('hud'));
  }

  /** `feet` is where each of us stands in the world. `under` is whether the eye is below the water. */
  update(net: Net, def: ShipDef, pose: Pose, sea: Sea, feet: (slot: number) => THREE.Vector3, under: boolean, depths: Underworld, audio: Audio, dt: number): void {
    const T = net.timeline.now, flood = T[S.flood], me = net.self, mine = feet(net.slot), aboard = me.frame === FRAME.SHIP;
    this.riding = flood > 1 && aboard;
    // Taken a long way in one step: woken on the ship, from the last one or out of the sea.
    const leap = this.known && aboard && (this.off || this.sank) && Math.hypot(mine.x - this.was.x, mine.z - this.was.z) > 25;
    this.known = true; this.off = !aboard; this.sank = flood > 1; this.was.x = mine.x; this.was.z = mine.z;
    this.sink = clamp(flood - 1, 0, 1);
    if (leap) { this.dark = DARK; this.open = OPEN; }
    if (this.riding) { this.dark = DARK; this.open = OPEN; this.show(smoothstep(GOING, GONE, this.sink)); }
    else if ((this.dark -= dt) > 0 && this.open > 0) this.show(1);
    else { this.open = Math.max(0, this.open - dt); this.show(smoothstep(0, 1, this.open / OPEN)); }
    // Swam out in time: there is nothing to wake from.
    if (this.sink > 0 && !aboard) this.open = 0;
    if (this.sink <= 0 || this.sink >= 1) { this.creak = 0; return; }

    const far = Math.hypot(mine.x - pose.x, mine.y - pose.y, mine.z - pose.z), near = aboard ? 0 : far;
    if ((this.creak -= dt) < 0) { this.creak = 0.9 + Math.random() * 0.9; audio.groan(near, 0.6 + this.sink * 0.5); }
    if ((this.roar -= dt) < 0) { this.roar = 0.7; audio.rush(near + this.sink * 10); }
    if (!under) return;
    // Air pours up out of the hatch and along both rails, thickest at first.
    for (let n = dt * (110 - this.sink * 70); n > 0; n--) {
      if (n < 1 && Math.random() > n) break;
      const hatch = Math.random() < 0.45, z = hatch ? def.hold.open.z0 + Math.random() * (def.hold.open.z1 - def.hold.open.z0) : def.stern + Math.random() * (def.bow - def.stern);
      shipToWorld(pose, hatch ? (Math.random() * 2 - 1) * def.hold.open.x : (Math.random() < 0.5 ? -1 : 1) * hullHalfWidth(def, z), def.deck + 0.1, z, this.at);
      if (this.at.y < sea.height(this.at.x, this.at.z) - 0.2) depths.bubble(this.at.x, this.at.y, this.at.z, 0.02 + Math.random() ** 2 * 0.12);
    }
    // And a little from everyone holding on.
    for (let i = 0; i < BODIES; i++) {
      const o = S.crew + i * C.size, f = feet(i);
      if ((i === net.slot ? me.frame : T[o + C.on] ? T[o + C.frame] : -1) !== FRAME.SHIP || Math.random() > dt * 5) continue;
      if (f.y + 1.6 < sea.height(f.x, f.z)) depths.gulp(f.x + Math.sin(pose.heading) * 0.4, f.y + 1.45, f.z + Math.cos(pose.heading) * 0.4, 2);
    }
  }
  /** Are we aboard while she goes down? */
  get aboard(): boolean { return this.riding; }
  private show(to: number): void {
    const v = Math.round(to * 50) / 50;
    if (v === this.shown) return;
    this.shown = v; this.veil.style.opacity = `${v}`;
  }
}

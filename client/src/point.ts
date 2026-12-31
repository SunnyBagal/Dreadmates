import * as THREE from 'three';
import { BODIES, FRAME, LOOT, STATION, foeOf, hides, onFoe, onShip, shipToWorld, type Loot, type Pose, type Sea, type Vec3 } from '@dreadmates/shared';
import { goods } from './goods.ts';
import type { Net } from './net.ts';
import type { LootView } from './scene/loot.ts';
import { C, S } from './timeline.ts';

/** How far off a thing can be pointed at, ashore and from the deck; how wide of the crosshair, in radians; and how far round the middle of it still counts. */
const REACH = { land: 40, sea: 24 } as const, WIDE = 0.022, ROUND = 0.55;
/** Seconds the words change to say that somebody was sent. */
const SENT = 1.2;

/** T on something lying about: the piece you look at has a bright rim and says what T would do, and a mate brings it aboard. */
export class Point {
  /** The piece it is, by its slot, or -1. */
  at = -1;
  private box = document.createElement('div'); private words = document.createElement('span');
  private text = ''; private place = ''; private on = false; private sent = 0;
  private v = new THREE.Vector3(); private dir = new THREE.Vector3(); private to: Vec3 = { x: 0, y: 0, z: 0 }; private p: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(hud: HTMLElement) {
    this.box.id = 'pointed'; this.box.setAttribute('role', 'status');
    this.box.append(Object.assign(document.createElement('kbd'), { textContent: 'T' }), this.words); hud.append(this.box);
  }
  /** Is there a mate of the server's aboard to send? */
  private mates(net: Net): boolean { for (let i = 0; i < BODIES; i++) if (i !== net.slot && net.timeline.now[S.crew + i * C.size + C.on] === 1 && net.isBot(i)) return true; return false; }
  /** Where a thing lies in the world. False if it is not one to be pointed at. */
  private lies(a: Loot, net: Net, sea: Sea, hers: (id: number) => Pose | undefined): boolean {
    const { frame } = net.self, p = this.p;
    if (!a.kind || a.by || a.deep || onShip(a.frame)) return false;
    p.x = a.x; p.y = a.y + 0.35; p.z = a.z;
    if (onFoe(a.frame)) { const pose = a.frame === frame ? hers(foeOf(a.frame)) : undefined; if (!pose) return false; shipToWorld(pose, a.x, a.y + 0.35, a.z, p); }
    else if (a.frame === FRAME.WATER) p.y = sea.height(a.x, a.z) + 0.1;
    // From a ship under way nobody can be put ashore.
    else if (onShip(frame) && net.timeline.now[S.speed] > 1.5) return false;
    return true;
  }
  /** Once a frame, after the camera has been placed. */
  update(net: Net, loot: LootView, sea: Sea, camera: THREE.PerspectiveCamera, hers: (id: number) => Pose | undefined, playing: boolean, dt: number): void {
    const { self } = net, eye = camera.position, dir = camera.getWorldDirection(this.dir), all = net.voyage.loot, to = this.to;
    this.sent = Math.max(0, this.sent - dt);
    let at = -1, least = Infinity;
    if (playing && self.station === STATION.NONE && this.mates(net)) for (let i = 0; i < all.length; i++) {
      if (!this.lies(all[i], net, sea, hers)) continue;
      const { p } = this, dx = p.x - eye.x, dy = p.y - eye.y, dz = p.z - eye.z, far = Math.hypot(dx, dy, dz);
      if (far < 0.5 || far > (onShip(self.frame) ? REACH.sea : REACH.land)) continue;
      const off = Math.acos(Math.min(1, (dx * dir.x + dy * dir.y + dz * dir.z) / far)) - Math.atan2(ROUND, far);
      if (off > WIDE || off >= least) continue;
      to.x = dx / far; to.y = dy / far; to.z = dz / far;
      if (hides(eye, to, far - 1)) continue;
      least = off; at = i; this.v.set(p.x, p.y + 0.75, p.z);
    }
    this.at = loot.lit = at;
    if ((at >= 0) !== this.on) { this.on = at >= 0; this.box.classList.toggle('on', this.on); if (!this.on) this.sent = 0; }
    if (at < 0) return;
    const text = this.sent ? 'On its way' : all[at].kind === LOOT.FRUIT ? 'Have it gathered' : `Have ${goods(all[at].kind).the} brought aboard`;
    if (text !== this.text) { this.text = text; this.words.textContent = text; }
    this.v.project(camera);
    const place = `translate(${((this.v.x + 1) * innerWidth / 2).toFixed(0)}px, ${Math.max(60, (1 - this.v.y) * innerHeight / 2).toFixed(0)}px) translate(-50%, -100%)`;
    if (place !== this.place) { this.place = place; this.box.style.transform = place; }
  }
  /** T went down and up. True if that was for something lying about. */
  press(net: Net): boolean {
    if (this.at < 0) return false;
    net.bring(this.at); this.sent = SENT;
    return true;
  }
}

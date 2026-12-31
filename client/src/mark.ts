import * as THREE from 'three';
import { FOES, NIGH_SAYS, RAIDER, meant, type Vec3 } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Fight } from './fight.ts';
import { glimpse } from './goal.ts';
import { icon } from './look.ts';
import type { Net } from './net.ts';

/** Seconds our own mark is shown before the server has agreed to it. */
const TRUST = 1;
/** Metres over her deck at which the mark floats, clear of her masthead. */
const OVER = 12.4;

/** The enemy the crew's guns are to go for: T puts a mark over her that everybody sees. */
export class Mark {
  private box = document.createElement('div');
  /** Beside it, how near Bo is to bring us to her. Three strokes, one lit for each press of T, and the words. */
  private nigh = document.createElement('span'); private step = -1;
  private ships: Vec3[] = Array.from({ length: FOES }, () => ({ x: 0, y: 0, z: 0 })); private ids = this.ships.map(() => 0); private n = 0;
  private asked = -1; private left = 0;
  private on = false; private at = '';
  private v = new THREE.Vector3();

  constructor(hud: HTMLElement) {
    this.box.id = 'marked'; this.box.setAttribute('aria-hidden', 'true');
    this.nigh.className = 'nigh';
    this.box.append(icon('guns'), this.nigh); hud.append(this.box);
  }
  /** Every raider under sail that can be seen from here. */
  private gather(net: Net, fight: Fight, eye: Vec3, sight: number): void {
    this.n = 0;
    for (const f of fight.foes) {
      const p = f.pose;
      if (f.is(net.timeline.now) !== 1 || glimpse(Math.hypot(p.x - eye.x, p.z - eye.z), sight, f.flashed) < 0.3) continue;
      const o = this.ships[this.n]; o.x = p.x; o.y = p.y + RAIDER.deck; o.z = p.z; this.ids[this.n++] = f.id;
    }
  }
  /** Whom the crew are to shoot, by number, or -1. */
  private marked(net: Net): number { return this.left > 0 ? this.asked : (net.voyage.mark ?? 0) - 1; }
  /** The enemy we are looking at, or -1. */
  aimed(net: Net, fight: Fight, camera: THREE.PerspectiveCamera, sight: number, zoom: number): number {
    this.gather(net, fight, camera.position, sight);
    if (!this.n) return -1;
    const i = meant(camera.position, camera.getWorldDirection(this.v), this.ships, this.n, 1400, zoom);
    return i < 0 ? -1 : this.ids[i];
  }
  /** T went down and up. True if that was for an enemy, and not an order to the helm. */
  press(net: Net, fight: Fight, camera: THREE.PerspectiveCamera, sight: number, zoom: number, audio: Audio): boolean {
    const id = this.aimed(net, fight, camera, sight, zoom);
    if (id < 0) return false;
    // Again on the same one: Bo may have been told to go elsewhere since, and this is the newer word.
    net.markFoe(id);
    if (id !== this.marked(net)) { this.asked = id; this.left = TRUST; audio.spied(); }
    return true;
  }
  /** Once a frame, when the camera stands where it will be drawn from. */
  update(net: Net, fight: Fight, camera: THREE.PerspectiveCamera, sight: number, dt: number): void {
    if (this.left > 0 && ((this.left -= dt) <= 0 || (net.voyage.mark ?? 0) - 1 === this.asked)) this.left = 0;
    const id = this.marked(net), v = this.v;
    let on = false;
    if (id >= 0) {
      this.gather(net, fight, camera.position, sight);
      for (let i = 0; i < this.n; i++) if (this.ids[i] === id) {
        const s = this.ships[i];
        v.set(s.x, s.y + OVER, s.z).project(camera);
        on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1.4;
        if (on) {
          // Close by her masthead is above the view: the mark stays at the top of it.
          const at = `translate(${((v.x + 1) * innerWidth / 2).toFixed(1)}px, ${Math.max(innerHeight * 0.16, (1 - v.y) * innerHeight / 2).toFixed(1)}px)`;
          if (at !== this.at) { this.at = at; this.box.style.transform = at; }
        }
      }
    }
    const step = this.left > 0 ? 1 : net.voyage.nigh ?? 0;
    if (step !== this.step) { this.step = step; this.nigh.textContent = NIGH_SAYS[step] ?? ''; this.nigh.dataset.step = `${step}`; }
    if (on !== this.on) { this.on = on; this.box.classList.toggle('on', on); }
  }
}

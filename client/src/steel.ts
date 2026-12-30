import * as THREE from 'three';
import { BLADE, EDGE, EYE, FOE_MEN, GUARDS, GUARD, ITEM, RAIDERS, REACH, SHARK, SHARKS, SIGHT, aimAt, flyBall, gripAt, grip, groundHeight, outward, passes, strokeOf, CUT, HAND, MET, type Timber, type Vec3 } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import type { Fight } from './fight.ts';
import type { GuardsView } from './guards.ts';
import type { SharksView } from './sharks.ts';
import { HOLD, type Fencer } from './scene/fencer.ts';

const vec = (): Vec3 => ({ x: 0, y: 0, z: 0 });
/** Something a blade can meet, as it stands on our screen: an upright post, what it is made of, and how to make it flinch. */
interface Mark { x: number; z: number; y0: number; y1: number; r: number; of: Stuff; who: number }
type Stuff = 'flesh' | 'shell' | 'wood' | 'steel';
const MOST = 16;
/** How loud a blade is on a mast, a wall or a crate, against how loud it is on an enemy. */
const KNOCK = 0.3;

/**
 * What a blade meets, felt at once. Our own steel stops, sparks and rings on the frame it touches an enemy on our screen, without
 * waiting for the server. Things do not stop it: only somebody who can be hurt does. Whether it hurt is the server's word, and that comes as a mark on the crosshair.
 */
export class Steel {
  guards: GuardsView | undefined;
  sharks: SharksView | undefined;
  private fight: Fight; private audio: Audio;
  private marks: Mark[] = Array.from({ length: MOST }, () => ({ x: 0, z: 0, y0: 0, y1: 0, r: 0, of: 'flesh', who: 0 }));
  private used = 0;
  private hold = grip(); private eye = vec(); private chest = vec(); private to = vec(); private dir = vec(); private end = vec();
  private v = new THREE.Vector3();
  /** What this stroke has met already, and how long ago we last felt something ourselves. */
  private met = 0; private felt = 9; private was = -1; private wood = false;

  constructor(fight: Fight, audio: Audio) { this.fight = fight; this.audio = audio; }

  private mark(x: number, z: number, y0: number, y1: number, r: number, of: Stuff, who: number): void {
    if (this.used >= MOST) return;
    const m = this.marks[this.used++]; m.x = x; m.z = z; m.y0 = y0; m.y1 = y1; m.r = r; m.of = of; m.who = who;
  }
  /** Everything about that a blade could meet. The numbers are made up here and mean nothing elsewhere. */
  private look(): void {
    this.used = 0;
    const g = this.guards;
    if (g?.group.visible) g.meshes.forEach((m, i) => {
      const k = GUARDS[m.kind], p = m.group.position;
      if (!g.dead(i)) this.mark(p.x, p.z, groundHeight(p.x, p.z) + k.low, groundHeight(p.x, p.z) + k.high, k.r, m.kind === GUARD.SKULLBACK ? 'shell' : 'wood', i);
    });
    for (const f of this.fight.foes) if (f.seen) f.crew.forEach((c, i) => {
      if (!(f.men.bits >> i & 1)) return;
      const p = c.group.getWorldPosition(this.v);
      this.mark(p.x, p.z, p.y, p.y + RAIDERS.tall, RAIDERS.girth, f.men.guards[i] ? 'steel' : 'flesh', 8 + f.id * FOE_MEN + i);
    });
    this.sharks?.meshes.forEach((m, i) => { if (m.group.visible && this.sharks!.act(i) !== SHARK.DEAD) { const p = m.group.position, y = m.group.rotation.y, h = SHARKS.long / 2 - SHARKS.r; for (const k of [-1, 0, 1]) this.mark(p.x + Math.sin(y) * h * k, p.z + Math.cos(y) * h * k, p.y - SHARKS.r, p.y + SHARKS.r, SHARKS.r, 'flesh', 16 + i); } });
  }

  /** Our own blade, once a frame. The feet are where we are drawn. */
  update(f: Fencer, wet: boolean, feet: Vec3, yaw: number, pitch: number, wood: Timber[], dt: number): void {
    this.felt += dt;
    if (f.step < 0) { this.was = -1; return; }
    const k = strokeOf(f.cut, wet);
    if (f.step < this.was || this.was < 0) { this.met = 0; this.wood = false; }
    const from = Math.max(k.wind, this.was), to = Math.min(k.wind + k.sweep, f.step), { eye, chest, hold, end } = this;
    this.was = f.step;
    if (to <= from) return;
    this.look();
    eye.x = feet.x; eye.y = feet.y + EYE; eye.z = feet.z; chest.x = eye.x; chest.y = eye.y - 0.35; chest.z = eye.z;
    for (let n = 1; n <= 3; n++) {
      const u = (from + (to - from) * n / 3 - k.wind) / k.sweep, far = BLADE + EDGE.more;
      gripAt(f.cut, u, hold);
      const { hand: h, dir: d } = hold;
      this.touch(f, outward(eye, yaw, pitch, [h[0] + d[0] * far, h[1] + d[1] * far, h[2] + d[2] * far], end));
      if (u > SIGHT.from && u < SIGHT.to) {
        this.touch(f, outward(eye, yaw, pitch, [0, 0, REACH], end));
        // A thing straight ahead, if nothing alive was there first: only a quiet knock. The cut goes on through its full swing, with no sparks and no shake.
        if (u > 0.55 && !this.met && !this.wood && !wet) {
          this.wood = true;
          aimAt(yaw, pitch, this.dir);
          const met = flyBall(eye, this.dir, 1.75, () => -99, wood, end);
          if (met === 'wood' || met === 'ground') this.audio.blade('wood', 0, KNOCK);
        }
      }
    }
  }
  private touch(f: Fencer, end: Vec3): void {
    for (let i = 0; i < this.used; i++) {
      const m = this.marks[i], bit = 1 << m.who;
      if (this.met & bit) continue;
      const s = passes(this.chest, end, m.x, m.z, m.y0, m.y1, m.r + EDGE.near);
      if (s < 0) continue;
      this.met |= bit;
      const c = this.chest; this.to.x = c.x + (end.x - c.x) * s; this.to.y = c.y + (end.y - c.y) * s; this.to.z = c.z + (end.z - c.z) * s;
      const heavy = f.cut === CUT.CLEAVE;
      f.meet(heavy ? HOLD.heavy : HOLD.light);
      this.fight.shake = Math.max(this.fight.shake, heavy ? 0.26 : 0.12);
      this.felt = 0;
      this.burst(this.to, m.of, heavy, 0);
      this.flinch(m.who, heavy);
    }
  }
  private flinch(who: number, heavy: boolean): void {
    if (who < 8) this.guards?.jolt(who, heavy ? 1 : 0.6); else if (who < 16) { const n = who - 8; this.fight.foes[Math.floor(n / FOE_MEN)].men.flinch[n % FOE_MEN] = heavy ? 1 : 0.75; }
  }

  /** The server says a stroke of somebody's landed here. Our own has been shown already, unless our screen missed it. */
  landed(at: number[], cut: number, mine: boolean, eye: Vec3): void {
    if (mine && this.felt < 0.45) return;
    const { to } = this; to.x = at[0]; to.y = at[1]; to.z = at[2];
    this.look();
    let best: Mark | undefined, near = 2.2;
    for (let i = 0; i < this.used; i++) { const m = this.marks[i], far = Math.hypot(m.x - to.x, m.z - to.z) - m.r; if (far < near) { near = far; best = m; } }
    this.burst(to, best?.of ?? 'flesh', cut === CUT.CLEAVE, Math.hypot(to.x - eye.x, to.y - eye.y, to.z - eye.z));
    if (best) this.flinch(best.who, cut === CUT.CLEAVE);
  }
  /** Small, bright and gone at once: it must never hide what you are fighting. */
  private burst(p: Vec3, of: Stuff, heavy: boolean, far: number): void {
    const fx = this.fight.fx, r = Math.random, n = heavy ? 7 : 4;
    this.audio.blade(of, far, heavy ? 1.15 : 0.9);
    if (of !== 'flesh') { this.sparks(p, n); if (of === 'wood') fx.splinters(p, 0, 0, heavy ? 5 : 3, false); if (of === 'shell') this.audio.blade('steel', far, 0.22); return; }
    for (let i = 0; i < n; i++) fx.puffAt(p.x, p.y, p.z, (r() - 0.5) * 3.4, r() * 2.2, (r() - 0.5) * 3.4, 0.022 + r() * 0.02, 0.14 + r() * 0.1, 0.35, 0.8);
  }
  sparks(p: Vec3, n: number): void {
    const r = Math.random;
    for (let i = 0; i < n; i++) this.fight.fx.puffAt(p.x, p.y, p.z, (r() - 0.5) * 6.5, r() * 4 - 0.6, (r() - 0.5) * 6.5, 0.012 + r() * 0.014, 0.1 + r() * 0.13, 1, 1);
  }
  /** A blow has met somebody's raised blade. */
  parried(f: Fencer, place: (g: ReturnType<typeof grip>, near: THREE.Vector3, tip: THREE.Vector3) => void, how: number, mine: boolean, eye: Vec3): void {
    f.jar();
    place(f.now, near, tip); near.lerp(tip, 0.3);
    this.sparks(near, how === MET.CLEAN ? 10 : 6);
    this.audio.blade(how === MET.CLEAN ? 'turned' : 'steel', Math.hypot(near.x - eye.x, near.y - eye.y, near.z - eye.z));
    if (mine) this.fight.shake = Math.max(this.fight.shake, how === MET.CLEAN ? 0.16 : 0.34);
  }
  /** The air as a blade goes through it, and leather and steel as it is drawn or put by. */
  swing(cut: number, far: number, wet: boolean): void { this.audio.blade((['fall', 'back', 'cleave', 'lunge'] as const)[cut] ?? 'fall', far, wet ? 0.6 : 1, cut === CUT.CLEAVE ? 0.045 : 0, wet ? 0.62 : 1); }
  /** One of theirs draws back to strike: the same air, later, when the blade comes round. */
  threat(cut: number, far: number): void { this.audio.blade((['fall', 'back', 'cleave', 'lunge'] as const)[cut] ?? 'fall', far, 0.9, strokeOf(cut, HAND.RAIDER).wind / 60, 0.92); }
  drew(item: number, was: number, far: number, wet: boolean): void {
    if (item === was || was < 0) return;
    if (item === ITEM.SWORD) this.audio.blade('draw', far, 0.9, 0, wet ? 0.7 : 1); else if (was === ITEM.SWORD) this.audio.blade('sheathe', far, 0.8, 0, wet ? 0.7 : 1);
  }
}
const near = new THREE.Vector3(), tip = new THREE.Vector3();

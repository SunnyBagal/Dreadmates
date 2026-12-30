import * as THREE from 'three';
import { BODIES, ERRAND, FAMILY, FIGS_DOES, FRAME, HERO, LOOT, RAIDER, WORK, foeOf, groundHeight, hop, hullHalfWidth, shipToWorld, type Vec3 } from '@dreadmates/shared';
import { Builder } from '../scene/build.ts';
import type { Env } from '../scene/env.ts';
import { FIGS, FigsMesh, PERCH, cousin } from '../scene/figs.ts';
import { surface } from '../scene/water.ts';
import type { HeroView, View } from './part.ts';
import { inWorld, workOf } from './place.ts';

const r = Math.random, off = (by: number): number => (r() - 0.5) * by, GONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Seconds he goes ahead of the server's word, and the family's seconds over to her and home again. */
const EAGER = 0.55, OVER = 1.1;

/** Juno's Figs: on her shoulder, out on his errands, and with all his relations. */
export class JunoView implements HeroView {
  readonly group = new THREE.Group();
  private figs: FigsMesh; private musket: THREE.Mesh; private mark: THREE.Sprite;
  private at = new THREE.Vector3(); private from = new THREE.Vector3(); private to = new THREE.Vector3(); private last = new THREE.Vector3(); private yaw = 0;
  /** The errand he is on, as last seen: when this leg of it began, which leg it is, what for; and when we sent him, by the page's own clock. */
  private leg = { since: -1, n: 0, count: 0 }; private sent = -9; private way = new THREE.Vector3(); private loaded = false;
  private kin: THREE.InstancedMesh; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private a: Vec3 = { x: 0, y: 0, z: 0 };
  private raid = { on: false, since: 0, foe: 0, ended: -9 }; private chatter = 0;

  constructor(env: Env) {
    const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
    this.figs = new FigsMesh(fur);
    const b = new Builder(); b.color(0x6b4428); b.bar([-0.3, 0, 0], [0.1, 0, 0], 0.032, 0.022, 6); b.color(0x5a5f66); b.bar([0.02, 0.02, 0], [0.62, 0.02, 0], 0.014, 0.012, 6);
    this.musket = new THREE.Mesh(b.build(), surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), env)); this.figs.hold.add(this.musket);
    this.kin = new THREE.InstancedMesh(cousin(), surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), env), FAMILY.many);
    this.kin.castShadow = true; this.kin.frustumCulled = false;
    const tint = new THREE.Color(); for (let i = 0; i < FAMILY.many; i++) { this.kin.setMatrixAt(i, GONE); this.kin.setColorAt(i, tint.setHSL(0.07 + (i % 3) * 0.015, 0.3, 0.75 + (i % 5) * 0.11)); }
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), x = c.getContext('2d')!;
    // A small paw.
    for (const [ink, more] of [['#1c0f08cc', 3], ['#ffd27a', 0]] as const) { x.fillStyle = ink; for (const [px, py, pr] of [[32, 40, 11], [17, 27, 5.5], [27, 18, 5.5], [38, 18, 5.5], [48, 27, 5.5]]) { x.beginPath(); x.arc(px, py, pr + more, 0, 7); x.fill(); } }
    this.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }));
    this.mark.scale.setScalar(0.042); this.mark.renderOrder = 20;
    for (const o of [this.figs.group, this.kin, this.mark]) { o.visible = false; this.group.add(o); }
  }

  told(k: string, m: any, v: View): void {
    const far = Math.hypot(m.x - v.camera.position.x, m.y - v.camera.position.y, m.z - v.camera.position.z);
    if (k === 'rob' || k === 'blind') { this.screech(v, far, 3); for (let i = 0; i < 5; i++) v.fight.fx.puffAt(m.x + off(0.5), m.y + 0.4 + off(0.5), m.z + off(0.5), off(2), r(), off(2), 0.12, 0.4, 0, 0.6); }
  }
  ult(k: string, m: { slot: number }, v: View): void {
    const at = v.crew[m.slot]?.group.position, far = !at || m.slot === v.net.slot ? 0 : at.distanceTo(v.camera.position);
    if (k === 'on') { this.screech(v, far, 12); v.audio.play(far, 50, (g, a) => { for (let i = 0; i < 7; i++) a.tone(0.2 * g, 150 + i * 12, 90, 0.09, i * 0.11, 'triangle'); }); }
  }
  private screech(v: View, far: number, n: number): void {
    v.audio.play(far, 24, (g, a) => { for (let i = 0; i < n; i++) { const f = 900 + r() * 700, t = i * 0.085 + r() * 0.04; a.tone(0.16 * g, f, f * (r() < 0.5 ? 1.7 : 0.6), 0.075, t, 'sawtooth'); a.hiss(0.07 * g, f * 2, f * 3, 0.06, t, 'bandpass'); } });
  }

  draw(v: View): void { this.look(v); this.errand(v); this.family(v); }

  /** Whose shoulder he belongs on, if she is about. */
  private juno(v: View): number { for (let i = 0; i < BODIES; i++) if ((i === v.net.slot ? v.net.self : v.net.mateAt(i))?.hero === HERO.JUNO && v.crew[i].group.visible) return i; return -1; }
  private shoulder(v: View, slot: number, out: THREE.Vector3): THREE.Vector3 { const g = v.crew[slot].group; return out.copy(PERCH).applyQuaternion(g.quaternion).add(slot === v.net.slot ? v.feet : g.position); }

  private errand(v: View): void {
    const { figs, at, from, to, leg } = this, slot = this.juno(v), w = workOf(v, WORK.FIGS), mine = slot === v.net.slot;
    if (slot < 0) { figs.group.visible = false; leg.since = -1; return; }
    this.last.copy(at);
    this.shoulder(v, slot, to);
    let act: number = FIGS.RIDE, load = false;
    if (v.press && mine && !w) { this.sent = v.clock; from.copy(to); this.way.set(v.look.x, v.look.y, v.look.z); v.audio.play(0, 1, (g, a) => { a.tone(0.12 * g, 700, 1300, 0.07, 0, 'triangle'); a.tone(0.12 * g, 900, 1700, 0.08, 0.09, 'triangle'); }); }
    if (w) {
      if (w.from !== leg.since) { if (leg.since >= 0 && w.n === leg.n) leg.count++; else leg.count = 0; this.loaded = w.n === ERRAND.HOME && leg.n === ERRAND.ROB; leg.since = w.from; leg.n = w.n; from.copy(at.lengthSq() ? at : to); this.sent = -9; }
      const k = Math.min(1, Math.max(0, (v.t - w.from) / Math.max(0.05, w.until - w.from))), home = w.n === ERRAND.HOME, there = !home && leg.count > 0;
      if (!home) to.set(w.x, w.y, w.z);
      if (there) {
        // On its face, or hauling with all his weight on whatever he was sent for.
        const drag = w.n === ERRAND.FETCH, me = this.shoulder(v, slot, this.p), dx = me.x - to.x, dz = me.z - to.z, d = Math.hypot(dx, dz) || 1;
        at.set(to.x + (dx / d) * (drag ? 0.5 : 0.25), to.y + (drag ? 0.25 : 0.3), to.z + (dz / d) * (drag ? 0.5 : 0.25));
        this.yaw = Math.atan2(-dx, -dz) + (drag ? Math.PI : 0); act = drag ? FIGS.RUN : FIGS.CLING;
      } else {
        if (!home && w.n !== ERRAND.FETCH) to.y += 0.3;
        const far = from.distanceTo(to);
        at.lerpVectors(from, to, k); at.y += hop(far, k); act = far > 3 && k > 0.08 && k < 0.92 ? FIGS.LEAP : FIGS.RUN;
        if (far > 0.5) this.yaw = Math.atan2(to.x - from.x, to.z - from.z);
        load = home && this.loaded;
      }
    } else if (v.clock - this.sent < EAGER) {
      // Off he goes at once. If there turns out to be nothing in it, he is back before anybody noticed.
      const u = (v.clock - this.sent) / EAGER, out = Math.min(u, 0.75) * EAGER * FIGS_DOES.speed;
      at.copy(from).addScaledVector(this.way, u < 0.75 ? out : out * (1 - (u - 0.75) * 4)); at.y += hop(8, Math.min(1, u)); act = FIGS.LEAP; this.yaw = Math.atan2(this.way.x, this.way.z);
    } else { leg.since = -1; leg.n = leg.count = 0; at.copy(to); }
    const riding = act === FIGS.RIDE;
    figs.group.visible = !(riding && mine && v.first);
    this.musket.visible = load;
    if (!figs.group.visible) return;
    figs.group.position.copy(at);
    if (riding) figs.group.quaternion.copy(v.crew[slot].group.quaternion); else figs.group.quaternion.setFromEuler(this.e.set(0, this.yaw, 0));
    figs.animate(act, v.clock, Math.min(16, this.last.distanceTo(at) / Math.max(0.001, v.dt)), 0, load, v.dt);
  }

  /** What he would go for if we sent him now, near enough as the server has it: a man, a guardian or something lying about. */
  private look(v: View): void {
    const { net, eye, look } = v, me = net.self;
    this.mark.visible = false;
    if (me.hero !== HERO.JUNO || !v.ready || me.frame === FRAME.WATER) return;
    let best = 1, word = '';
    const offer = (x: number, y: number, z: number, does: string): void => {
      const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, far = Math.hypot(dx, dy, dz) || 1e-6;
      if (far > FIGS_DOES.reach) return;
      const o = Math.acos(Math.max(-1, Math.min(1, (dx * look.x + dy * look.y + dz * look.z) / far))) / FIGS_DOES.cone + (far / FIGS_DOES.reach) * 0.2;
      if (o < best) { best = o; word = does; this.mark.position.set(x, y + 0.7, z); }
    };
    for (const f of v.fight.foes) {
      const men = net.voyage.foes[f.id]?.men ?? 0;
      if (f.seen) for (let i = 0; i < f.crew.length; i++) if (men & (1 << i)) { f.crew[i].group.getWorldPosition(this.p); offer(this.p.x, this.p.y + 1.1, this.p.z, 'Steal his gun'); }
    }
    const { loot } = net.voyage, { guards } = net.voyage as unknown as { guards?: ArrayLike<{ x: number; z: number; hp: number }> };
    if (guards) for (let i = 0; i < guards.length; i++) if (guards[i].hp > 0) offer(guards[i].x, groundHeight(guards[i].x, guards[i].z) + 1.6, guards[i].z, 'Cover its eyes');
    if (!word) for (let i = 0; i < loot.length; i++) { const l = loot[i]; if (l.kind && !l.by && !l.deep && l.kind !== LOOT.CHEST && (l.frame === FRAME.WATER || l.frame === FRAME.LAND)) offer(l.x, l.frame === FRAME.WATER ? v.sea.height(l.x, l.z) + 0.3 : l.y + 0.3, l.z, 'Fetch it'); }
    if (word) { v.hint = word; this.mark.visible = true; }
  }

  private family(v: View): void {
    const w = workOf(v, WORK.FAMILY), { raid, kin } = this;
    if (w && !raid.on) { raid.on = true; raid.since = w.from; raid.foe = foeOf(w.frame); raid.ended = -9; }
    if (!w && raid.on) { raid.on = false; raid.ended = v.t; }
    const out = raid.on ? Math.min(1, (v.t - raid.since) / OVER) : 1 - (v.t - raid.ended) / OVER, foe = v.fight.foes[raid.foe];
    kin.visible = (raid.on || out > 0) && !!foe?.seen;
    if (!kin.visible) return;
    if (raid.on && (this.chatter -= v.dt) < 0) { this.chatter = 0.35 + r() * 0.5; this.screech(v, Math.hypot(foe.pose.x - v.eye.x, foe.pose.z - v.eye.z), 2); }
    for (let i = 0; i < FAMILY.many; i++) {
      // Each has a round of its own: along the rail, up the mast and down, or in circles about the deck.
      const t = v.t * (0.75 + (i % 4) * 0.17) + i * 1.9, late = Math.min(1, Math.max(0, out * 1.6 - (i / FAMILY.many) * 0.6));
      let x: number, y: number, z: number, yaw: number, lean = 0;
      const jump = Math.abs(Math.sin(t * 5.2));
      if (i % 4 === 3) { const c = (Math.sin(t * 0.8) + 1) / 2, turn = t * 1.3; x = RAIDER.mast.x + Math.cos(turn) * 0.42; z = RAIDER.mast.z + Math.sin(turn) * 0.42; y = RAIDER.deck + 0.4 + c * (RAIDER.sail.yard - RAIDER.deck - 1); yaw = Math.atan2(RAIDER.mast.x - x, RAIDER.mast.z - z); lean = -1.35; }
      else {
        const u = Math.sin(t * 0.55), side = i % 2 ? 1 : -1; z = RAIDER.stern + 1.2 + ((u + 1) / 2) * (RAIDER.bow - RAIDER.stern - 3.4);
        const rail = i % 4 === 1, wide = hullHalfWidth(RAIDER, z);
        x = rail ? side * (wide - 0.12) : side * Math.sin(t * 0.9) * (wide - 0.7); y = (z < RAIDER.quarterZ ? RAIDER.quarterdeck : RAIDER.deck) + (rail ? RAIDER.rail : 0) + jump * (rail ? 0.25 : 0.55);
        yaw = Math.cos(t * 0.55) > 0 ? 0 : Math.PI;
      }
      shipToWorld(foe.pose, x, y, z, this.a); this.p.set(this.a.x, this.a.y, this.a.z);
      this.q.copy(foe.tilt).multiply(this.at2.setFromEuler(this.e.set(lean, yaw, 0)));
      if (late < 1) {
        // On the way over, in one great bound from our own rail.
        inWorld(v, FRAME.SHIP, Math.sin(i * 2.4) * 1.5, v.def.deck + v.def.rail, -3 + (i % 5) * 1.4, this.s);
        const far = this.s.distanceTo(this.p); this.p.lerpVectors(this.s, this.p, late); this.p.y += hop(far, late);
        this.q.setFromEuler(this.e.set(0, Math.atan2(foe.pose.x - v.pose.x, foe.pose.z - v.pose.z) + (raid.on ? 0 : Math.PI), 0));
      }
      const big = (0.92 + (i % 5) * 0.09) * (late <= 0 ? 0 : 1);
      kin.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.setScalar(big)));
    }
    kin.instanceMatrix.needsUpdate = true;
  }
  private at2 = new THREE.Quaternion();
}

import { hears, BODIES, FLOW, FRAME, HERO, MAW, RAIDER, clamp, isUnder, mawFlow, mawForce, shipToWorld, worldY, type Vec3 } from '@dreadmates/shared';
import type { HeroView, View } from './part.ts';

/** The water Nix sets running, and Nix in it. */
export class NixView implements HeroView {
  private held = false;
  /** Our own spout was thrown up on the press: until when the server's word of it is no news. */
  private own = 0; private spent = false;
  /** Is the whirlpool open, and when must it roar again? */
  private open = false; private roar = 0; private run = { x: 0, z: 0 };
  private a: Vec3 = { x: 0, y: 0, z: 0 };

  told(k: string, m: any, v: View): void {
    const { audio, fight, spray, wake } = v, c = v.camera.position, r = Math.random, y = v.sea.height(m.x ?? 0, m.z ?? 0), far = m.x === undefined ? 12 : Math.hypot(m.x - c.x, m.z - c.z);
    if (k === 'splash') {
      // The sea comes aboard with Nix.
      const many = m.spout ? 130 : 70, out = m.spout ? 6 : 4;
      for (let i = 0; i < many; i++) { const g = i * 6.283 / many, s = out + r() * 4; spray.drop(m.x, m.y + 0.2 + r() * 0.4, m.z, Math.sin(g) * s, 1.5 + r() * 3.5, Math.cos(g) * s, 0.7 + r() * 0.4); }
      audio.play(far, 26, (n, a) => { a.hiss(0.9 * n, 2600, 260, 0.5); a.tone(0.8 * n, 130, 44, 0.24); if (m.n) a.tone(0.5 * n, 250, 90, 0.13, 0.03, 'triangle'); });
      fight.shake = Math.max(fight.shake, Math.max(0, 0.6 - far / 30));
    } else if (k === 'spout') { if (m.slot !== v.net.slot || v.clock > this.own) this.burst(v, m.x, m.z); }
    else if (k === 'ram') {
      this.a.x = m.x; this.a.y = 1.4; this.a.z = m.z;
      for (const x of [1, -1]) fight.fx.splinters(this.a, x, 0, 18);
      spray.splash(m.x, y, m.z, 13, 120); wake.puck(m.x, m.z, 0, 0, 4, 1, 3);
      audio.crash(far * 0.4); audio.play(far, 60, (n, a) => { a.tone(1.1 * n, 66, 26, 1.1); a.tone(0.35 * n, 58, 110, 0.9, 0.1, 'sawtooth'); });
      fight.shake = 1.4;
    } else if (k === 'spat') {
      // The sea shuts like a door, and throws up what it had.
      spray.splash(m.x, y, m.z, 17, 150); wake.puck(m.x, m.z, 0, 0, 6, 1, 3.5);
      audio.play(far, 90, (n, a) => { a.tone(1.2 * n, 70, 24, 1.2); a.hiss(0.9 * n, 2200, 160, 1.3); });
      fight.shake = Math.max(fight.shake, m.ship ? clamp(0.9 - far / 90, 0, 0.7) : 1.4);
    }
  }

  /** Racing water where Nix has been: streaks of foam on top, streaming bubbles below. */
  draw(v: View): void {
    this.maw(v);
    const { net, sea, camera, wake, spray, depths, crew, audio, dt } = v;
    const diving = net.self.hero === HERO.NIX && (net.self.knack ?? 0) > 0;
    if (diving && !this.held) audio.surge();
    this.held = diving;
    // Ours goes up the moment we press.
    const up = diving && net.self.hook === 1;
    if (up && !this.spent) { this.own = v.clock + 1.5; this.burst(v, v.feet.x, v.feet.z); }
    this.spent = up;
    if (diving && !up && net.self.frame === FRAME.WATER && hears(net.self)) v.hint = 'Spout!';
    const f = net.voyage.flows;
    for (let i = 0; i < f.length; i++) {
      const o = f[i];
      if (!o.on || Math.abs(o.x - camera.position.x) > 70 || Math.abs(o.z - camera.position.z) > 70) continue;
      const r = Math.random;
      if (o.on === FLOW.SPOUT) { this.column(v, o.x, o.z, o.dx, o.dz); continue; }
      if (o.y > -2.6 && r() < dt * 9) {
        const s = (r() - 0.5) * 2.6;
        wake.puck(o.x - o.dz * s, o.z + o.dx * s, o.dx * 5, o.dz * 5, 0.35 + r() * 0.3, 0.75, 0.9);
      }
      if (camera.position.y < 0.5 && r() < dt * 16) depths.bubble(o.x + (r() - 0.5) * 2 + o.dx * r(), worldY(o.y, sea.height(o.x, o.z)) + 0.4 + r() * 1.4, o.z + (r() - 0.5) * 2 + o.dz * r(), 0.02 + r() * 0.05);
    }
    // And the spray off whoever is making it.
    for (let i = 0; i < BODIES; i++) {
      const p = i === net.slot ? net.self : net.mateAt(i);
      if (!p || p.hero !== HERO.NIX || !(p.knack! > 0) || p.frame !== FRAME.WATER) continue;
      const at = crew[i].group.position;
      if (!isUnder(p)) { wake.puck(at.x, at.z, p.vx * 0.2, p.vz * 0.2, 0.8, 0.9, 1.1); for (let n = 0; n < 2; n++) spray.drop(at.x, at.y + 1.3, at.z, (Math.random() - 0.5) * 3 - p.vx * 0.2, 2 + Math.random() * 2, (Math.random() - 0.5) * 3 - p.vz * 0.2, 0.5); }
      else for (let n = 0; n < 2; n++) depths.bubble(at.x + (Math.random() - 0.5) * 0.6, at.y + Math.random() * 1.4, at.z + (Math.random() - 0.5) * 0.6, 0.02 + Math.random() * 0.06);
    }
  }
  /** The sea goes up, with somebody on top of it. */
  private burst(v: View, x: number, z: number): void {
    const y = v.sea.height(x, z), c = v.camera.position, far = Math.hypot(x - c.x, z - c.z), r = Math.random;
    for (let i = 0; i < 110; i++) { const g = r() * 6.283, s = r() * 2.4; v.spray.drop(x + Math.cos(g) * 0.5, y, z + Math.sin(g) * 0.5, Math.cos(g) * s, 5 + r() * 8, Math.sin(g) * s, 0.7 + r() * 0.7); }
    for (let i = 0; i < 16; i++) v.fight.fx.puffAt(x + (r() - 0.5) * 1.2, y + r() * 0.8, z + (r() - 0.5) * 1.2, (r() - 0.5) * 2, 2 + i * 0.6, (r() - 0.5) * 2, 0.5 + r() * 0.4, 0.7 + r() * 0.3, 0.08, 0.85);
    v.wake.puck(x, z, 0, 0, 3.4, 1, 2.6);
    v.audio.play(far, 60, (n, a) => { a.hiss(0.9 * n, 500, 3200, 0.45); a.hiss(0.5 * n, 2400, 300, 0.9, 0.35); a.tone(0.7 * n, 60, 150, 0.35); });
  }
  /** It goes on standing there for friends: a column of white water, leaning the way it throws. */
  private column(v: View, x: number, z: number, dx: number, dz: number): void {
    const y = v.sea.height(x, z), r = Math.random;
    for (let n = Math.min(6, v.dt * 130 + r()); n >= 1; n--) { const g = r() * 6.283, s = r() * 0.7; v.spray.drop(x + Math.cos(g) * 0.55, y, z + Math.sin(g) * 0.55, dx * 1.6 + Math.cos(g) * s, 5.5 + r() * 3, dz * 1.6 + Math.sin(g) * s, 0.7 + r() * 0.4); }
    // White all the way up, thin at the foot and spreading at the head.
    if (r() < v.dt * 26) v.fight.fx.puffAt(x + (r() - 0.5) * 0.4, y + 0.1, z + (r() - 0.5) * 0.4, dx * 1.4, 6 + r() * 2, dz * 1.4, 0.4 + r() * 0.15, 0.55 + r() * 0.15, 0.1, 0.85);
    if (r() < v.dt * 9) v.wake.puck(x + (r() - 0.5), z + (r() - 0.5), 0, 0, 1.4 + r(), 0.9, 1.3);
    if (v.camera.position.y < 0.5 && r() < v.dt * 60) v.depths.bubble(x + (r() - 0.5) * 1.6, y - r() * 4, z + (r() - 0.5) * 1.6, 0.03 + r() * 0.06);
  }
  // The whirlpool. The sea itself sinks by the formula in the shared rules; here is what flies about over it, and the noise.

  private maw(v: View): void {
    const { maw } = v.net.voyage, age = maw?.from ? v.t - maw.from : -1, force = mawForce(age);
    if (!maw || age < 0 || age > MAW.lasts) { this.open = false; return; }
    const { camera, sea, spray, wake, audio, fight, dt } = v, r = Math.random, c = camera.position, far = Math.hypot(maw.x - c.x, maw.z - c.z), floor = sea.height(maw.x, maw.z);
    if (!this.open) {
      this.open = true; this.roar = 0;
      audio.play(far, 110, (n, a) => { a.tone(1.1 * n, 40, 96, 1.6, 0, 'sawtooth'); a.tone(1.1 * n, 84, 26, 1.4, 0.5); a.hiss(1 * n, 240, 1500, 1.6); });
      fight.shake = Math.max(fight.shake, clamp(1 - far / 110, 0.15, 0.7));
    }
    // It roars as long as it is open, deeper the wider it stands.
    if ((this.roar -= dt) <= 0) { this.roar = 0.42; audio.play(Math.max(0, far - 14), 60, (n, a) => { a.hiss(0.55 * n * force, 520 + r() * 200, 240, 0.9, 0, 'bandpass'); a.hiss(0.35 * n * force, 1700, 900, 0.8, 0.1, 'bandpass'); a.tone(0.35 * n * force, 46 + r() * 8, 34, 0.9); }); }
    if (far > 240 || force < 0.05) return;
    // Spray torn off its throat, round and up, and mist over the eye.
    for (let n = dt * 70 * force + r(); n >= 1; n--) {
      const g = r() * 6.283, d = 3 + r() * r() * MAW.wide * 0.8; mawFlow(maw, force, maw.x + Math.sin(g) * d, maw.z + Math.cos(g) * d, MAW.body, this.run);
      spray.drop(maw.x + Math.sin(g) * d, floor + MAW.deep * force * (1 - (1 - d / MAW.wide) ** 2) + 0.2, maw.z + Math.cos(g) * d, this.run.x * 0.7, 2.5 + r() * 3, this.run.z * 0.7, 0.8 + r() * 0.5);
    }
    if (r() < dt * 9 * force) fight.fx.puffAt(maw.x + (r() - 0.5) * 6, floor + 1 + r() * 2, maw.z + (r() - 0.5) * 6, (r() - 0.5) * 2, 3.5 + r() * 2, (r() - 0.5) * 2, 1.4 + r(), 1.4 + r() * 0.8, 0.05, 0.6);
    // And white water along the sides of whatever goes round in it.
    for (const f of fight.foes) if (f.seen && Math.hypot(f.pose.x - maw.x, f.pose.z - maw.z) < MAW.wide * 0.6 && r() < dt * 22) {
      shipToWorld(f.pose, (r() < 0.5 ? -1 : 1) * RAIDER.beam, 0.4, (r() - 0.5) * 11, this.a); spray.splash(this.a.x, sea.height(this.a.x, this.a.z), this.a.z, 5, 10); wake.puck(this.a.x, this.a.z, 0, 0, 1 + r(), 0.9, 1);
    }
    // On a deck that goes round, the timbers groan and the planks shake.
    const near = clamp(1 - far / (MAW.wide * 0.8), 0, 1) * force;
    if (near > 0.2) { fight.shake = Math.max(fight.shake, 0.28 * near); if (r() < dt * 0.9) audio.groan(0, 0.8); }
  }
}

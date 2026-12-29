import * as THREE from 'three';
import { GUN, ballAt, type Shot, type Vec3 } from '@dreadmates/shared';
import type { Env } from './env.ts';

const BALLS = 24, PUFFS = 180, CHIPS = 60, DOTS = 34;
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Euler();
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Balls in flight, smoke, splinters and the aiming arc. All pooled: five draw calls, and nothing is created while playing. */
export class BattleFx {
  readonly group = new THREE.Group();
  private balls: THREE.InstancedMesh;
  private shots = Array.from({ length: BALLS }, () => ({ on: false, end: Infinity, s: null as Shot | null }));
  private puffA = new Float32Array(PUFFS * 4);
  private puffB = new Float32Array(PUFFS * 4);
  private puffV = new Float32Array(PUFFS * 4);
  private attrs: THREE.InstancedBufferAttribute[];
  private smoke: THREE.Mesh;
  private puff = 0;
  private smoking = 0;
  private chips: THREE.InstancedMesh;
  private chip = Array.from({ length: CHIPS }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 1 }));
  private nextChip = 0;
  private flying = 0;
  private dots: THREE.InstancedMesh;
  private mark: THREE.Mesh;
  private p: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(env: Env) {
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const o = new THREE.InstancedMesh(g, m, n);
      for (let i = 0; i < n; i++) o.setMatrixAt(i, NOWHERE);
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      o.frustumCulled = false;
      this.group.add(o);
      return o;
    };
    this.balls = inst(new THREE.IcosahedronGeometry(0.17, 2), new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.5 }), BALLS);
    this.chips = inst(new THREE.BoxGeometry(0.07, 0.05, 0.55), new THREE.MeshStandardMaterial({ color: 0x9a6236, roughness: 0.9 }), CHIPS);
    this.dots = inst(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a6, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, fog: false, toneMapped: false }), DOTS);
    this.dots.renderOrder = 7;
    // A ring where the ball will come down.
    const ring = new THREE.TorusGeometry(1, 0.13, 6, 28);
    ring.rotateX(Math.PI / 2);
    this.mark = new THREE.Mesh(ring, this.dots.material);
    this.mark.renderOrder = 7;
    this.mark.frustumCulled = false;
    this.group.add(this.mark);

    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = PUFFS;
    this.attrs = [new THREE.InstancedBufferAttribute(this.puffA, 4), new THREE.InstancedBufferAttribute(this.puffB, 4)];
    this.attrs.forEach((a, i) => { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(i ? 'b' : 'a', a); });
    this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: env.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `attribute vec4 a, b; varying vec2 vP; varying vec4 vB;
        void main() {
          vP = position.xy; vB = b;
          float c = cos(b.z), s = sin(b.z);
          vec4 m = viewMatrix * vec4(a.xyz, 1.0);
          m.xy += mat2(c, s, -s, c) * position.xy * a.w;
          gl_Position = b.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * m;
        }`,
      // b: how much is left of its life, how hot (below zero is sooty), how turned, how thick.
      fragmentShader: /* glsl */ `uniform vec3 uHorizon; uniform sampler2D uNoise; varying vec2 vP; varying vec4 vB;
        void main() {
          float r = length(vP); if (r > 1.0) discard;
          float n = texture2D(uNoise, vP * 0.15 + vB.z).g;
          float curl = texture2D(uNoise, vP * 0.05 - vB.z).a;
          float body = smoothstep(1.0, 0.45, r + 0.12 + (n - 0.5) * 2.6 + (curl - 0.5) * 0.8);
          body *= 1.0 - smoothstep(0.55, 1.0, r);
          float lit = clamp(0.5 + (n - 0.5) * 2.0 + (curl - 0.5) * 0.8 + vP.y * 0.3, 0.0, 1.0);
          vec3 c = mix(vec3(0.5, 0.53, 0.6), vec3(1.0, 0.96, 0.9), lit) * (0.3 + 0.75 * dot(uHorizon, vec3(0.333)));
          c *= 1.0 + min(vB.y, 0.0);
          c = mix(c, vec3(4.2, 1.9, 0.5), max(vB.y, 0.0) * smoothstep(0.9, 0.1, r));
          gl_FragColor = vec4(c, body * vB.w * smoothstep(0.0, 0.55, vB.x));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 8;
    this.group.add(this.smoke);
  }

  shoot(s: Shot): void {
    const free = this.shots.find((b) => !b.on);
    if (free) { free.on = true; free.end = Infinity; free.s = s; }
  }
  /** A ball stops where the server says it did. */
  stop(id: number, t: number): void { for (const b of this.shots) if (b.on && b.s!.id === id) b.end = t; }

  puffAt(x: number, y: number, z: number, vx: number, vy: number, vz: number, from: number, life: number, heat: number, thick = 0.8): void {
    const i = this.puff * 4;
    this.puff = (this.puff + 1) % PUFFS;
    this.puffA.set([x, y, z, from], i);
    this.puffB.set([1, heat, Math.random() * 6.28, thick], i);
    this.puffV.set([vx, vy, vz, life], i);
    this.smoking = 6;
  }
  /** Fire and smoke from a muzzle, rolling out along `d` and carried by the ship's own way (vx, vz). */
  muzzle(p: Vec3, d: Vec3, vx: number, vz: number): void {
    const r = Math.random;
    for (let i = 0; i < 3; i++) this.puffAt(p.x + d.x * i * 0.35, p.y + d.y * i * 0.35, p.z + d.z * i * 0.35, vx + d.x * 9, d.y * 9, vz + d.z * 9, 0.35 + i * 0.12, 0.28, 1, 1);
    for (let i = 0; i < 15; i++) {
      const v = 2 + r() * 13;
      this.puffAt(p.x + d.x * 0.3, p.y, p.z + d.z * 0.3, vx * 0.6 + d.x * v + (r() - 0.5) * 3, d.y * v + 0.3 + r() * 1.3, vz * 0.6 + d.z * v + (r() - 0.5) * 3, 0.3 + r() * 0.4, 1.8 + r() * 2.2, i < 6 ? 0.5 : 0, 0.75);
    }
  }
  splinters(p: Vec3, nx: number, nz: number, n: number): void {
    const r = Math.random;
    for (let i = 0; i < n; i++) {
      const c = this.chip[this.nextChip];
      this.nextChip = (this.nextChip + 1) % CHIPS;
      const v = 2 + r() * 7;
      Object.assign(c, { life: 1.6 + r(), x: p.x, y: p.y, z: p.z, vx: nx * v + (r() - 0.5) * 6, vy: 2 + r() * 6, vz: nz * v + (r() - 0.5) * 6, spin: r() * 20 - 10, size: 0.5 + r() * 1.3 });
    }
    this.flying = 3;
    for (let i = 0; i < 7; i++) this.puffAt(p.x, p.y, p.z, nx * 3 * r() + (r() - 0.5) * 2, 0.5 + r(), nz * 3 * r() + (r() - 0.5) * 2, 0.3, 0.9 + r(), i < 2 ? 0.8 : 0, 0.5);
  }

  /** The path a shot fired now would take. `end` is the age where it lands, or below zero to hide it. */
  arc(s: Shot, end: number, eye: Vec3): void {
    for (let i = 0; i < DOTS; i++) {
      const age = 0.16 + i * 0.06;
      if (age > end - 0.03) { this.dots.setMatrixAt(i, NOWHERE); continue; }
      ballAt(s, age, this.p);
      // Sized by distance, so every dot looks the same on screen.
      const k = 0.042 * Math.hypot(this.p.x - eye.x, this.p.y - eye.y, this.p.z - eye.z);
      this.dots.setMatrixAt(i, m4.compose(at.set(this.p.x, this.p.y, this.p.z), q4.identity(), size.setScalar(k)));
    }
    this.mark.visible = end >= 0;
    if (end >= 0) {
      ballAt(s, end, this.p);
      this.mark.position.set(this.p.x, this.p.y + 0.35, this.p.z);
      this.mark.scale.setScalar(0.8 + 0.022 * Math.hypot(this.p.x - eye.x, this.p.z - eye.z));
    }
    this.dots.instanceMatrix.needsUpdate = true;
    this.dots.visible = end >= 0;
  }

  update(t: number, dt: number): void {
    let any = false;
    this.shots.forEach((b, i) => {
      if (!b.on) return;
      any = true;
      const age = t - b.s!.t;
      if (t >= b.end || age > 9) { b.on = false; this.balls.setMatrixAt(i, NOWHERE); return; }
      if (age < 0) return;
      ballAt(b.s!, age, this.p);
      this.balls.setMatrixAt(i, m4.makeTranslation(this.p.x, this.p.y, this.p.z));
      // A thin trail makes the arc readable from the side.
      if (age > 0.08 && Math.random() < dt * 40) this.puffAt(this.p.x, this.p.y, this.p.z, 0, 0.1, 0, 0.12, 0.7, 0, 0.3);
    });
    if (any) this.balls.instanceMatrix.needsUpdate = true;

    if (this.smoking > 0) {
      this.smoking -= dt;
      const A = this.puffA, B = this.puffB, V = this.puffV, drag = Math.exp(-dt * 2.6);
      for (let i = 0; i < PUFFS * 4; i += 4) {
        if (B[i] <= 0) continue;
        A[i] += V[i] * dt; A[i + 1] += V[i + 1] * dt; A[i + 2] += V[i + 2] * dt;
        A[i + 3] += dt * (0.35 + 1.1 * B[i]);
        V[i] *= drag; V[i + 1] = V[i + 1] * drag + dt * 0.5; V[i + 2] *= drag;
        B[i] -= dt / V[i + 3];
        if (B[i + 1] > 0) B[i + 1] *= Math.exp(-dt * 11);
      }
      for (const a of this.attrs) a.needsUpdate = true;
    }
    if (this.flying > 0) {
      this.flying -= dt;
      this.chip.forEach((c, i) => {
        if (c.life <= 0) return;
        c.life -= dt; c.vy -= GUN.gravity * dt;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        if (c.life <= 0) { this.chips.setMatrixAt(i, NOWHERE); return; }
        this.chips.setMatrixAt(i, m4.compose(at.set(c.x, c.y, c.z), q4.setFromEuler(turn.set(c.spin * c.life, c.spin, c.spin * c.life * 0.7)), size.setScalar(c.size)));
      });
      this.chips.instanceMatrix.needsUpdate = true;
    }
  }
}

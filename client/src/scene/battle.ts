import * as THREE from 'three';
import { GUN, ballAt, clamp, smoothstep, type Shot, type Vec3 } from '@dreadmates/shared';
import { LEFT, type Env } from './env.ts';

const BALLS = 24, TAIL = 0.1, PUFFS = 240, CHIPS = 60, DOTS = 34;
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Euler();
const AHEAD = new THREE.Vector3(0, 0, 1);
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Balls in flight, fire, splinters and the aiming arc. All pooled: six draw calls, and nothing is created while playing. */
export class BattleFx {
  readonly group = new THREE.Group();
  private balls: THREE.InstancedMesh;
  private shots = Array.from({ length: BALLS }, () => ({ on: false, end: Infinity, s: null as Shot | null, /** For a ball of our own: when we clicked, how long before the server's shot that was, how long it takes to fall in step with it, and whether that shot has come. */ born: 0, late: 0, ease: 0, sure: true, ox: 0, oy: 0, oz: 0, joined: 0 }));
  /** Balls red-hot from the pot, by their number: they trail fire, and still do once they have skipped. */
  private hot = new Set<number>();
  /** What is left behind a ball in the air, so the eye can follow it. */
  private tails: THREE.InstancedMesh;
  private look = new THREE.Vector3();
  private puffA = new Float32Array(PUFFS * 4);
  private puffB = new Float32Array(PUFFS * 4);
  private puffV = new Float32Array(PUFFS * 4);
  /** Which of them are sparks: they stay small and hot until they go out, and leave no smoke. */
  private spark = new Uint8Array(PUFFS);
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
    this.balls = inst(new THREE.IcosahedronGeometry(0.26, 2), new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.45, metalness: 0.5 }), BALLS);
    // A pale thread, thin at the far end.
    const tail = new THREE.CylinderGeometry(1, 0.15, 1, 6, 1, true);
    tail.rotateX(Math.PI / 2); tail.translate(0, 0, -0.5);
    this.tails = inst(tail, new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.42, depthWrite: false, fog: false }), BALLS);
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
      uniforms: env.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `attribute vec4 a, b; varying vec2 vP; varying vec4 vB; varying float vHalo; uniform float uDark; ${LEFT}
        void main() {
          vB = b;
          // In the dark, fire throws a glow far wider than itself.
          vHalo = b.y > 1.5 ? 0.0 : uDark * smoothstep(0.1, 0.8, b.y);
          vP = position.xy * (1.0 + 3.0 * vHalo);
          float c = cos(b.z), s = sin(b.z);
          vec4 m = viewMatrix * vec4(a.xyz, 1.0);
          // The great fog hides smoke, and never fire.
          if (b.y <= 0.0) vB.w *= left(-m.z);
          m.xy += mat2(c, s, -s, c) * vP * a.w;
          gl_Position = b.x <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * m;
        }`,
      // b: how much is left of its life, how hot (below zero is sooty, two is living flame), how turned, how thick.
      fragmentShader: /* glsl */ `uniform vec3 uHorizon, uAir; uniform float uDark; uniform sampler2D uNoise; varying vec2 vP; varying vec4 vB; varying float vHalo;
        void main() {
          float r = length(vP), wide = 1.0 + 3.0 * vHalo; if (r > wide) discard;
          float n = texture2D(uNoise, vP * 0.15 + vB.z).g;
          float curl = texture2D(uNoise, vP * 0.05 - vB.z).a;
          float body = smoothstep(1.0, 0.45, r + 0.12 + (n - 0.5) * 2.6 + (curl - 0.5) * 0.8);
          body *= 1.0 - smoothstep(0.55, 1.0, r);
          float lit = clamp(0.5 + (n - 0.5) * 2.0 + (curl - 0.5) * 0.8 + vP.y * 0.3, 0.0, 1.0);
          vec3 c = mix(vec3(0.5, 0.53, 0.6), vec3(1.0, 0.96, 0.9), lit) * (0.3 + 0.75 * dot(uHorizon, vec3(0.333))) * mix(vec3(1.0), uAir, uDark);
          c *= 1.0 + min(vB.y, 0.0);
          c = mix(c, vec3(4.2, 1.9, 0.5), max(vB.y, 0.0) * smoothstep(0.9, 0.1, r));
          gl_FragColor = vec4(c, body * vB.w * smoothstep(0.0, 0.55, vB.x));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          // Flame is its own light, whatever the hour: yellow at its heart, then orange, and red where it dies.
          if (vB.y > 1.5) {
            float core = vB.x * 1.25 - r * 0.75 + (n - 0.5) * 1.6;
            gl_FragColor.rgb = mix(mix(vec3(0.72, 0.13, 0.03), vec3(1.0, 0.45, 0.06), smoothstep(-0.1, 0.4, core)), vec3(1.0, 0.87, 0.45), smoothstep(0.45, 1.0, core));
          }
          float glow = 1.0 - r / wide;
          gl_FragColor.rgb = gl_FragColor.rgb * gl_FragColor.a + vec3(1.0, 0.52, 0.18) * glow * glow * vHalo * 0.6 * smoothstep(0.0, 0.7, vB.x);
        }`,
    }));
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 8;
    this.group.add(this.smoke);
  }

  shoot(s: Shot): void {
    const free = this.shots.find((b) => !b.on);
    if (free) Object.assign(free, { on: true, end: Infinity, s, born: s.t, late: 0, ease: 1, sure: true, ox: 0, oy: 0, oz: 0, joined: 0 });
  }
  /**
   * Our own ball leaves the moment we click. The server's shot will be `late` seconds behind it, so this one starts fast and is let drop back until the two are one.
   * `fly` is how long it should be in the air. `s` is ours to keep.
   */
  shootNow(s: Shot, late: number, fly: number): void {
    this.shoot(s);
    const b = this.shots.find((o) => o.on && o.s === s);
    if (b) { b.sure = false; b.late = late; b.ease = late + clamp(fly * 0.75, 0.1, 0.8); }
  }
  /** The server's word on a ball we have already shown. False if there was none waiting. */
  confirm(s: Shot): boolean {
    const b = this.shots.find((o) => o.on && !o.sure && o.s!.gun === s.gun);
    if (!b) return false;
    // Whatever small way the two paths lie apart is taken up in flight.
    const t = this.t, age = this.age(b, t);
    ballAt(b.s!, age, this.p);
    b.ox = this.p.x; b.oy = this.p.y; b.oz = this.p.z;
    b.sure = true; b.late = clamp(s.t - b.born, 0, 1); b.s = s;
    ballAt(s, this.age(b, t), this.p);
    b.ox -= this.p.x; b.oy -= this.p.y; b.oz -= this.p.z;
    b.joined = t;
    return true;
  }
  private t = 0;
  private age(b: { born: number; late: number; ease: number }, t: number): number { return t - b.born - b.late * smoothstep(0, b.ease, t - b.born); }
  /** A ball stops where the server says it did. */
  stop(id: number, t: number): void { for (const b of this.shots) if (b.on && b.s!.id === id) b.end = t; }

  /** This ball is red-hot. */
  heat(id: number): void { if (this.hot.size > 40) this.hot.clear(); this.hot.add(id); }

  puffAt(x: number, y: number, z: number, vx: number, vy: number, vz: number, from: number, life: number, heat: number, thick = 0.8): void {
    const i = this.puff * 4;
    this.spark[this.puff] = 0;
    this.puff = (this.puff + 1) % PUFFS;
    this.puffA.set([x, y, z, from], i);
    this.puffB.set([1, heat, Math.random() * 6.28, thick], i);
    this.puffV.set([vx, vy, vz, life], i);
    this.smoking = 6;
  }
  /** A spark `size` metres across, that burns as it flies. */
  sparkAt(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): void {
    const n = this.puff;
    this.puffAt(x, y, z, vx, vy, vz, size, life, 1, 1);
    this.spark[n] = 1;
  }
  /** A lick of flame, `size` metres across at first. It swells, curls upward and burns out red. */
  flameAt(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, thick = 0.9): void {
    const n = this.puff;
    this.puffAt(x, y, z, vx, vy, vz, size, life, 2, thick);
    this.spark[n] = 2;
  }
  /** A short tongue of fire from a muzzle, along `d`, carried by the ship's own way (vx, vz). No smoke: it hid the target. */
  muzzle(p: Vec3, d: Vec3, vx: number, vz: number): void {
    for (let i = 0; i < 4; i++) this.puffAt(p.x + d.x * i * 0.3, p.y + d.y * i * 0.3, p.z + d.z * i * 0.3, vx + d.x * 7, d.y * 7, vz + d.z * 7, 0.42 - i * 0.05, 0.13, 1, 1);
  }
  splinters(p: Vec3, nx: number, nz: number, n: number, dust = true): void {
    const r = Math.random;
    for (let i = 0; i < n; i++) {
      const c = this.chip[this.nextChip];
      this.nextChip = (this.nextChip + 1) % CHIPS;
      const v = 2 + r() * 7;
      Object.assign(c, { life: 1.6 + r(), x: p.x, y: p.y, z: p.z, vx: nx * v + (r() - 0.5) * 6, vy: 2 + r() * 6, vz: nz * v + (r() - 0.5) * 6, spin: r() * 20 - 10, size: 0.5 + r() * 1.3 });
    }
    this.flying = 3;
    if (dust) for (let i = 0; i < 7; i++) this.puffAt(p.x, p.y, p.z, nx * 3 * r() + (r() - 0.5) * 2, 0.5 + r(), nz * 3 * r() + (r() - 0.5) * 2, 0.3, 0.9 + r(), i < 2 ? 0.8 : 0, 0.5);
  }

  /** The path a shot fired now would take. `end` is the age where it lands, or below zero to hide it. */
  arc(s: Shot, end: number, eye: Vec3): void {
    for (let i = 0; i < DOTS; i++) {
      const age = 0.12 + i * 0.105;
      if (age > end - 0.03) { this.dots.setMatrixAt(i, NOWHERE); continue; }
      ballAt(s, age, this.p);
      // Sized by distance, so every dot looks the same on screen.
      const k = 0.036 * Math.hypot(this.p.x - eye.x, this.p.y - eye.y, this.p.z - eye.z);
      this.dots.setMatrixAt(i, m4.compose(at.set(this.p.x, this.p.y, this.p.z), q4.identity(), size.setScalar(k)));
    }
    this.mark.visible = end >= 0;
    if (end >= 0) {
      ballAt(s, end, this.p);
      this.mark.position.set(this.p.x, this.p.y + 0.35, this.p.z);
      this.mark.scale.setScalar(1.6 + 0.012 * Math.hypot(this.p.x - eye.x, this.p.z - eye.z));
    }
    this.dots.instanceMatrix.needsUpdate = true;
    this.dots.visible = end >= 0;
  }

  update(t: number, dt: number, eye?: THREE.Vector3): void {
    let any = false;
    this.t = t;
    this.shots.forEach((b, i) => {
      if (!b.on) return;
      any = true;
      const age = this.age(b, t);
      // One the server never fired is quietly forgotten.
      if (t >= b.end || age > 9 || (!b.sure && t - b.born > b.late + 0.7)) { b.on = false; this.balls.setMatrixAt(i, NOWHERE); this.tails.setMatrixAt(i, NOWHERE); return; }
      if (age < 0) return;
      const p = ballAt(b.s!, age, this.p), left = Math.exp(-(t - b.joined) * 9), s = b.s!;
      at.set(p.x + b.ox * left, p.y + b.oy * left, p.z + b.oz * left);
      // Never less than a few dots across, however far it has gone.
      const far = eye ? at.distanceTo(eye) : 0, wide = Math.max(1, far * 0.0115);
      if (this.hot.has(s.id)) this.puffAt(at.x, at.y, at.z, s.vx * 0.1, 0.6, s.vz * 0.1, 0.42 * wide, 0.42, 1, 0.9);
      this.balls.setMatrixAt(i, m4.compose(at, q4.identity(), size.setScalar(wide)));
      this.look.set(s.vx, s.vy - GUN.gravity * age, s.vz).normalize();
      this.tails.setMatrixAt(i, m4.compose(at, q4.setFromUnitVectors(AHEAD, this.look), size.set(0.17 * wide, 0.17 * wide, GUN.speed * Math.min(age, TAIL))));
    });
    if (any) this.balls.instanceMatrix.needsUpdate = this.tails.instanceMatrix.needsUpdate = true;
    // Nothing in the air, nothing to draw.
    this.balls.visible = this.tails.visible = any; this.chips.visible = this.flying > 0; this.smoke.visible = this.smoking > 0;

    if (this.smoking > 0) {
      this.smoking -= dt;
      const A = this.puffA, B = this.puffB, V = this.puffV, drag = Math.exp(-dt * 2.6), glide = Math.exp(-dt * 0.7), swell = Math.exp(dt * 3.2);
      for (let i = 0; i < PUFFS * 4; i += 4) {
        if (B[i] <= 0) continue;
        A[i] += V[i] * dt; A[i + 1] += V[i + 1] * dt; A[i + 2] += V[i + 2] * dt;
        const spark = this.spark[i >> 2];
        if (spark === 2) { A[i + 3] *= swell; V[i] *= glide; V[i + 1] = V[i + 1] * glide + dt * 5; V[i + 2] *= glide; B[i] -= dt / V[i + 3]; continue; }
        if (!spark) A[i + 3] += dt * (0.35 + 1.1 * B[i]);
        V[i] *= drag; V[i + 1] = V[i + 1] * drag + dt * (spark ? -4 : 0.5); V[i + 2] *= drag;
        B[i] -= dt / V[i + 3];
        if (B[i + 1] > 0 && !spark) B[i + 1] *= Math.exp(-dt * 11);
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

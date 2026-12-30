import * as THREE from 'three';
import { HERO, HEROES, SHIPS } from '@dreadmates/shared';
import { Builder } from './build.ts';
import { CrewMesh, type CrewView } from './crew.ts';
import type { Env } from './env.ts';
import { FIGS, FigsMesh, PERCH } from './figs.ts';
import { lookOf } from './newcomers.ts';
import { settle } from './settle.ts';
import { ShipMesh, type ShipPose } from './shipmesh.ts';

/** The stage stands high above the real sea, whose colour fades whatever lies below it. */
const HIGH = 60;
/** Where the heroes stand, from left to right as you see them, as shares of the screen's width. The cards below use the same. */
export const PLACES = HEROES.length;

/**
 * Where a voyage is chosen: an end of a pier at dusk with all the heroes on it, or the ships laid side by side to one scale.
 * It has the same lights as the sea, in number and kind, so nothing new has to be compiled for it.
 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  /** Which one is ours, by place, or -1. That one looks at us; the others turn. */
  chosen = -1;
  /** Lit plainly, or standing back in the shade: friends' heroes and hired mates are lit too. */
  readonly bright = new Float32Array(PLACES).fill(1);
  showing: 'heroes' | 'ships' = 'heroes';
  /** The crew's flag, as text. They all fly it. */
  flag = '';
  private env: Env;
  private crew: CrewMesh[];
  private figs: FigsMesh;
  private quay = new THREE.Group();
  private fleet = new THREE.Group();
  private ships: { mesh: ShipMesh; turn: THREE.Group }[] = [];
  private lamps = [new THREE.PointLight(0xffa04a, 9, 13, 1.7), new THREE.PointLight(0x6fb7ff, 7, 13, 1.7)];
  private sun = new THREE.DirectionalLight(0xffd9a8, 3.1);
  private time = 0; private cheer = 9;
  private rig: ShipPose = { wheel: 0, sail: 1, trim: 0, anchor: 0, fill: 0.85, heading: 0, wind: 0.5 };
  private view: CrewView = { frame: 0, speed: 0, forward: 1, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0, item: 0 };

  constructor(env: Env) {
    this.env = env;
    this.scene.fog = new THREE.FogExp2(0x2a3a4c, 0.0035);
    this.scene.background = dusk();
    const s = this.sun;
    s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; s.shadow.radius = 3;
    const c = s.shadow.camera; c.left = c.bottom = -9; c.right = c.top = 9; c.near = 1; c.far = 40;
    this.scene.add(s, s.target, new THREE.HemisphereLight(0x9fc0e8, 0x4a3426, 1.7), ...this.lamps, this.quay, this.fleet);
    this.crew = HEROES.map((h, i) => { const m = new CrewMesh(lookOf(h.id), env); m.group.rotation.y = ((PLACES - 1) / 2 - i) * 0.16; this.quay.add(m.group); return m; });
    this.figs = new FigsMesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
    this.figs.group.position.copy(PERCH); this.figs.mesh.castShadow = true;
    this.crew[HEROES.findIndex((h) => h.id === HERO.JUNO)].group.add(this.figs.group);
    this.quay.position.y = this.fleet.position.y = HIGH;
    this.quay.add(pier(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })));
    this.fleet.visible = false;
    settle(this.scene, env);
  }

  /** A hero has just been picked: a small flourish. */
  pick(place: number): void { if (place !== this.chosen) this.cheer = 0; this.chosen = place; }

  private berth(): void {
    if (this.ships.length) return;
    for (const d of SHIPS) {
      const mesh = new ShipMesh(this.env, d), turn = new THREE.Group();
      mesh.group.traverse((o) => { o.castShadow = false; });
      turn.add(mesh.group);
      this.fleet.add(turn);
      this.ships.push({ mesh, turn });
    }
    settle(this.fleet, this.env);
  }

  /** `foot` is how much of the page the cards take up at the bottom, from 0 to 1, and `wide` how much of its width they span. */
  draw(renderer: THREE.WebGLRenderer, w: number, h: number, foot: number, wide: number, dt: number): void {
    const cam = this.camera, heroes = this.showing === 'heroes';
    this.time += dt; this.cheer += dt;
    this.quay.visible = heroes; this.fleet.visible = !heroes;
    if (cam.aspect !== w / h) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const tan = Math.tan((cam.fov * Math.PI) / 360), room = 1 - foot;
    if (heroes) {
      // Far enough back that a hero, hat and all, fills the room above the cards, and all of them the width of the cards.
      const tall = 2.62 / (room * 0.86), across = (PLACES * 0.98) / (wide * cam.aspect), see = Math.max(tall, across), far = see / 2 / tan;
      cam.position.set(0, HIGH + see * (0.5 - foot) - 0.1, far);
      cam.lookAt(0, cam.position.y, 0);
      const gap = (see * cam.aspect * wide) / PLACES;
      this.crew.forEach((c, i) => this.stand(c, i, (i - (PLACES - 1) / 2) * gap, dt));
      this.figs.animate(FIGS.RIDE, this.time, 0, 0, false, dt);
      this.sun.position.set(-4, HIGH + 7, 8); this.sun.target.position.set(0, HIGH + 1, 0);
      this.lamps[0].position.set(-see * cam.aspect * 0.3, HIGH + 2.1, -1.1); this.lamps[1].position.set(see * cam.aspect * 0.3, HIGH + 2.4, -1.6);
    } else {
      this.berth();
      const see = Math.max(32 / (room * 0.88), 92 / (wide * cam.aspect)), far = see / 2 / tan;
      cam.position.set(0, HIGH + see * (0.5 - foot) - 1, far); cam.lookAt(0, cam.position.y - see * 0.02, 0);
      const gap = (see * cam.aspect * wide) / SHIPS.length;
      this.rig.wind = Math.sin(this.time * 0.4) * 0.3 + 0.6;
      this.ships.forEach((s, i) => { s.turn.position.set((i - (SHIPS.length - 1) / 2) * gap, 1.6 + Math.sin(this.time * 0.8 + i * 2) * 0.12, 0); s.turn.rotation.set(0, 0.9 + this.time * 0.16 + i * 0.5, Math.sin(this.time * 0.7 + i) * 0.02); s.mesh.fly(this.flag); s.mesh.update(this.rig, 0); });
      this.sun.position.set(-20, HIGH + 30, 34); this.sun.target.position.set(0, HIGH + 6, 0);
    }
    renderer.render(this.scene, cam);
  }
  private stand(c: CrewMesh, i: number, x: number, dt: number): void {
    const v = this.view, mine = i === this.chosen, k = 1 - Math.exp(-dt * 6), g = c.group;
    g.position.set(x, 0, mine ? 0.45 : 0);
    if (mine) { const to = Math.sin(this.time * 0.5) * 0.35, off = Math.atan2(Math.sin(to - g.rotation.y), Math.cos(to - g.rotation.y)); g.rotation.y += off * k; }
    else g.rotation.y += dt * 0.5;
    v.time = this.time + i * 1.7;
    v.busy = mine && this.cheer < 1.5 ? 4 : 0;
    v.hero = HEROES[i].id;
    c.animate(v, dt);
  }
}

/** Planks, posts, a lantern and a little cargo. */
function pier(mat: THREE.Material): THREE.Mesh {
  const b = new Builder();
  for (let i = 0; i < 9; i++) { b.color([0x8a5f3a, 0x7b5230, 0x966a42, 0x80573a][i % 4], 0.95 + (i % 3) * 0.05); b.boxAt(26, 0.12, 0.42, (i * 0.37) % 0.6, -0.06, 1.6 - i * 0.44, 0, 0.03); }
  b.color(0x5a3d26); b.boxAt(26, 0.3, 0.2, 0, -0.28, 1.75, 0, 0.04);
  for (const x of [-7.6, -4.9, 4.9, 7.6]) { b.color(0x6a482c); b.bar([x, -1.5, -2.1], [x, 1.05, -2.1], 0.17, 0.15, 9); b.color(0xc9b07c); for (const y of [0.5, 0.58, 0.66]) b.bar([x, y, -2.1], [x, y + 0.07, -2.1], 0.2, 0.2, 9, false); }
  b.color(0xc9b07c); for (const [x0, x1] of [[-4.9, -7.6], [4.9, 7.6]]) b.path([[x0, 0.66, -2.1], [(x0 + x1) / 2, 0.35, -2.1], [x1, 0.66, -2.1]], 0.045, 5);
  b.color(0x9a6b3e); b.boxAt(0.8, 0.8, 0.8, 5.9, 0.4, -1.1, 0.3); b.color(0x86592f); b.boxAt(0.6, 0.55, 0.6, 6.6, 0.28, -0.2, -0.4);
  b.color(0x8c5c34); b.spin([-5.9, 0, -1.1], [0, 1, 0], [[0, 0.3], [0.2, 0.38], [0.45, 0.41], [0.7, 0.38], [0.9, 0.3], [0.9, 0]], 12);
  b.color(0x3c3430); for (const y of [0.18, 0.7]) b.bar([-5.9, y, -1.1], [-5.9, y + 0.06, -1.1], 0.395, 0.4, 12, false);
  const m = new THREE.Mesh(b.build(), mat);
  m.receiveShadow = m.castShadow = true;
  return m;
}

/** The evening sky behind them, painted once: slate over rose over gold, a few long clouds, and a dark sea. */
function dusk(): THREE.Texture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = (c.width = 1024), h = (c.height = 576), sea = h * 0.63;
  const sky = g.createLinearGradient(0, 0, 0, sea);
  for (const [at, col] of [[0, '#15263c'], [0.4, '#2c4a63'], [0.68, '#7d6470'], [0.88, '#d98a52'], [1, '#ffc274']] as const) sky.addColorStop(at, col);
  g.fillStyle = sky; g.fillRect(0, 0, w, sea);
  const glow = g.createRadialGradient(w * 0.5, sea, 10, w * 0.5, sea, w * 0.42);
  glow.addColorStop(0, '#ffe2a0cc'); glow.addColorStop(0.35, '#ffb05a55'); glow.addColorStop(1, '#ffb05a00');
  g.fillStyle = glow; g.fillRect(0, 0, w, sea);
  // The same clouds every time.
  let r = 7; const next = () => (r = (r * 16807) % 2147483647) / 2147483647;
  g.filter = 'blur(5px)';
  for (let i = 0; i < 26; i++) { const x = next() * w, y = sea * (0.25 + next() * 0.65), long = 60 + next() * 190; g.fillStyle = y > sea * 0.62 ? '#ffb27a55' : '#43607a66'; g.beginPath(); g.ellipse(x, y, long, 3 + next() * 7, 0, 0, 7); g.fill(); }
  g.filter = 'none';
  const deep = g.createLinearGradient(0, sea, 0, h);
  deep.addColorStop(0, '#8a7058'); deep.addColorStop(0.12, '#355465'); deep.addColorStop(1, '#0c1f2b');
  g.fillStyle = deep; g.fillRect(0, sea, w, h - sea);
  for (let i = 0; i < 190; i++) { const u = next(), y = sea + 2 + u * u * (h - sea), x = w / 2 + (next() - 0.5) * w * (0.16 + u * 0.7); g.fillStyle = `rgba(255,205,135,${0.34 * (1 - u) + 0.04})`; g.fillRect(x, y, 8 + next() * 46 * (0.3 + u), 1 + u * 2); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

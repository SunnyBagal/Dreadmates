import * as THREE from 'three';
import { HERO, HEROES, LINEUP, type ShipDef } from '@dreadmates/shared';
import { CrewMesh, type CrewView } from './crew.ts';
import type { Env } from './env.ts';
import { FIGS, FigsMesh, PERCH } from './figs.ts';
import { lookOf } from './newcomers.ts';
import { settle } from './settle.ts';
import { ShipMesh, type ShipPose } from './shipmesh.ts';

/**
 * How each hero, in the order of HEROES, sits for a portrait: which way they turn, how close we stand and where we look. Then how they stand on
 * the stage: the way they face, and a step aside where a cape or a carpet would reach under the cards.
 */
const POSE: { turn: number; zoom: number; x: number; y: number; stand: number; shift: number }[] = [
  { turn: 0.32, zoom: 1.08, x: 0.02, y: 1.43, stand: -0.18, shift: 0 }, // Rook
  { turn: -0.32, zoom: 1.08, x: 0.0, y: 1.45, stand: -0.18, shift: 0 }, // Ember
  { turn: 0.32, zoom: 0.92, x: 0.03, y: 1.52, stand: -0.18, shift: 0 }, // Nix
  { turn: -0.32, zoom: 1.2, x: 0.03, y: 1.27, stand: -0.18, shift: 0 }, // Tully
  { turn: -0.3, zoom: 1.08, x: 0.06, y: 1.46, stand: 0.3, shift: -0.12 }, // Gale
  { turn: -0.32, zoom: 1.08, x: 0, y: 1.43, stand: -0.18, shift: 0 }, // Silk
  { turn: 0.3, zoom: 1.16, x: 0, y: 1.39, stand: -0.18, shift: 0 }, // Saffron
  { turn: 0.3, zoom: 1.14, x: -0.04, y: 1.38, stand: -0.18, shift: 0 }, // Juno
  { turn: 0.28, zoom: 1.0, x: 0, y: 1.5, stand: -0.18, shift: 0 }, // Marlow
  { turn: -0.3, zoom: 1.08, x: 0.0, y: 1.45, stand: -0.18, shift: 0 }, // Smoke
];

/** The stage stands high above the real sea, whose colour fades whatever lies below it. */
const HIGH = 60;
/** A single portrait, or the fleet at one scale. Use the same light types as at sea to share shaders. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  private hero = 0;
  private still = matchMedia('(prefers-reduced-motion: reduce)');
  private backdrop = new THREE.CanvasTexture(document.createElement('canvas'));
  private lastBox?: DOMRect;
  showing: 'heroes' | 'ships' = 'heroes';
  /** The crew's flag, as text. They all fly it. */
  flag = '';
  private env: Env;
  private crew: CrewMesh[];
  private figs: FigsMesh;
  private studio = new THREE.Group();
  private fleet = new THREE.Group();
  private ships: { mesh: ShipMesh; turn: THREE.Group }[] = [];
  private lamps = [new THREE.PointLight(0xffa055, 14, 13, 1.7), new THREE.PointLight(0x8fcbff, 11, 13, 1.7)];
  private sun = new THREE.DirectionalLight(0xffedd4, 3.4);
  private time = 0; private turn = 0;
  private rig: ShipPose = { wheel: 0, sail: 1, trim: 0, anchor: 0, fill: 0.85, heading: 0, wind: 0.5 };
  private view: CrewView = { frame: 0, speed: 0, forward: 1, station: 0, grounded: true, ctl: 0, pitch: 0, time: 0, y: 0, busy: 0, load: 0, item: 0 };

  constructor(env: Env) {
    this.env = env;
    this.scene.fog = new THREE.FogExp2(0x2a3a4c, 0.0035);
    this.backdrop.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.backdrop;
    const s = this.sun;
    s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; s.shadow.radius = 3;
    const c = s.shadow.camera; c.left = c.bottom = -9; c.right = c.top = 9; c.near = 1; c.far = 40;
    this.scene.add(s, s.target, new THREE.HemisphereLight(0x9fc0e8, 0x4a3426, 1.7), ...this.lamps, this.studio, this.fleet);
    this.crew = HEROES.map((h) => { const m = new CrewMesh(lookOf(h.id), env); this.studio.add(m.group); return m; });
    this.figs = new FigsMesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }));
    this.figs.group.position.copy(PERCH); this.figs.mesh.castShadow = true;
    this.crew[HEROES.findIndex((h) => h.id === HERO.JUNO)].group.add(this.figs.group);
    this.studio.position.y = this.fleet.position.y = HIGH;
    this.fleet.visible = false;
    settle(this.scene, env);
  }

  preview(hero: number): void {
    this.hero = HEROES.findIndex((h) => h.id === hero);
    this.turn = this.still.matches ? 0 : 0.28;
  }

  /**
   * Everything the stage will show, made and drawn once in small pieces, so that nothing halts when it is opened: each ship into a single dot, then
   * the first pirate, then each face for the cards and the crew strip.
   */
  *pieces(renderer: THREE.WebGLRenderer, faces: HTMLCanvasElement[]): Generator<void> {
    const dot = (page: Stage['showing']): void => {
      this.showing = page;
      renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
      this.draw(renderer, new DOMRect(0, 0, innerWidth, innerHeight), 0);
      renderer.setScissorTest(false);
    };
    for (const d of LINEUP) {
      this.berth(d); yield;
      for (const s of this.ships) s.turn.visible = s === this.ships.at(-1);
      dot('ships'); yield;
    }
    for (const s of this.ships) s.turn.visible = true;
    dot('heroes'); yield;
    for (let i = 0; i < this.crew.length; i++) { this.portrait(renderer, i, faces[i]); yield; }
  }

  private portrait(renderer: THREE.WebGLRenderer, i: number, face: HTMLCanvasElement): void {
    const viewport = renderer.getViewport(new THREE.Vector4()), scissor = renderer.getScissor(new THREE.Vector4());
    const ratio = renderer.getPixelRatio(), source = renderer.domElement;
    const w = Math.min(256, source.width), h = Math.min(192, source.height);
    const camera = new THREE.OrthographicCamera(-.66, .66, .495, -.495, .1, 10);
    const model = this.crew[i], p = POSE[i], colours = [0xa24b36, 0xba6320, 0x267f82, 0x627c48, 0x3d70a7, 0x745497, 0xbe8527, 0xb74f70, 0x4d7480, 0x3a4590];
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    renderer.setScissor(0, 0, w / ratio, h / ratio); renderer.setScissorTest(true);
    for (const c of this.crew) c.group.visible = c === model;
    camera.position.set(p.x, HIGH + p.y, 4);
    camera.zoom = p.zoom; camera.updateProjectionMatrix();
    model.group.position.x = 0; model.group.rotation.y = p.turn;
    this.scene.background = new THREE.Color(colours[i]);
    renderer.render(this.scene, camera);
    face.width = w; face.height = h;
    face.getContext('2d')!.drawImage(source, 0, source.height - h, w, h, 0, 0, w, h);
    this.scene.background = this.backdrop;
    renderer.setScissorTest(false); renderer.setScissor(scissor); renderer.setViewport(viewport);
  }

  private berth(d: ShipDef): void {
    const mesh = new ShipMesh(this.env, d), turn = new THREE.Group();
    mesh.group.traverse((o) => { o.castShadow = false; });
    turn.add(mesh.group);
    this.fleet.add(turn);
    this.ships.push({ mesh, turn });
    settle(turn, this.env);
  }

  /** Frame the subject inside the empty space left by the controls, without shifting its perspective. */
  draw(renderer: THREE.WebGLRenderer, box: DOMRect, dt: number): void {
    const cam = this.camera, heroes = this.showing === 'heroes', w = innerWidth, h = innerHeight;
    if (!box.width || !box.height) return;
    if (this.still.matches) dt = 0;
    this.time += dt;
    this.studio.visible = heroes; this.fleet.visible = !heroes;
    // Tarred hulls and charcoal sails want a stronger sun than faces do, and they stand far enough off for the haze to swallow them.
    this.sun.intensity = heroes ? 3.4 : 7.5; (this.scene.fog as THREE.FogExp2).density = heroes ? 0.0035 : 0.0012;
    const units = heroes ? Math.max(2.36 / box.height, 1.46 / box.width) : Math.max(43 / box.height, 150 / box.width);
    const far = units * h / (2 * Math.tan(cam.fov * Math.PI / 360));
    if (this.lastBox !== box) {
      this.lastBox = box;
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      cam.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h);
      this.lightBackdrop(x, y, units);
    }
    cam.position.set(0, HIGH + (heroes ? 1.08 : 17), far);
    if (heroes) {
      const c = this.crew[this.hero];
      for (const model of this.crew) model.group.visible = model === c;
      this.turn = this.still.matches ? 0 : this.turn * Math.exp(-dt * 16);
      c.group.position.x = POSE[this.hero].shift; c.group.rotation.y = POSE[this.hero].stand - this.turn + Math.sin(this.time * .6) * .12;
      this.view.hero = HEROES[this.hero].id; this.view.time = this.time;
      c.animate(this.view, dt);
      if (this.view.hero === HERO.JUNO) this.figs.animate(FIGS.RIDE, this.time, 0, 0, false, dt);
      this.sun.position.set(-4, HIGH + 6, 8); this.sun.target.position.set(0, HIGH + 1, 0);
      this.lamps[0].position.set(-1.3, HIGH + 2, -1.2); this.lamps[1].position.set(1.2, HIGH + 2.4, -1);
    } else {
      // Leave room for the bowsprit at the outer edge of the widest turn.
      const gap = units * box.width * .96 / LINEUP.length;
      this.rig.wind = Math.sin(this.time * 0.4) * 0.3 + 0.6;
      this.ships.forEach((s, i) => {
        s.turn.position.set((i - (LINEUP.length - 1) / 2) * gap, 1.6 + Math.sin(this.time * 0.8 + i * 2) * 0.12, 0);
        s.turn.rotation.set(0, 1.04 + Math.sin(this.time * 0.35 + i * .15) * .24, Math.sin(this.time * 0.7 + i) * 0.02);
        s.mesh.fly(this.flag); s.mesh.update(this.rig, 0);
      });
      this.sun.position.set(-20, HIGH + 30, 34); this.sun.target.position.set(0, HIGH + 6, 0);
    }
    renderer.render(this.scene, cam);
  }

  /** Broad studio light and a contact shadow, repainted only when the layout changes. */
  private lightBackdrop(x: number, y: number, units: number): void {
    const canvas = this.backdrop.image as HTMLCanvasElement;
    const scale = Math.min(1, 1920 / innerWidth, 1080 / innerHeight);
    const wide = Math.round(innerWidth * scale), tall = Math.round(innerHeight * scale);
    // The graphics card keeps a picture at its first size. A new size needs a new one, or the old light stays behind.
    if (canvas.width !== wide || canvas.height !== tall) this.backdrop.dispose();
    canvas.width = wide; canvas.height = tall;
    const g = canvas.getContext('2d')!;
    g.scale(canvas.width / innerWidth, canvas.height / innerHeight);
    g.fillStyle = '#090e15'; g.fillRect(0, 0, innerWidth, innerHeight);
    const glow = (cx: number, cy: number, rx: number, ry: number, colour: string) => {
      g.save(); g.translate(cx, cy); g.scale(rx, ry);
      const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      light.addColorStop(0, colour); light.addColorStop(1, colour.slice(0, 7) + '00');
      g.fillStyle = light; g.fillRect(-1, -1, 2, 2); g.restore();
    };
    if (this.showing === 'heroes') {
      const foot = y + 1.08 / units;
      glow(x, y, 2.1 / units, 2.9 / units, '#35303a');
      glow(x, foot, 1.6 / units, .42 / units, '#8465538c');
      // A broken disc of late sun behind the figure. The backdrop is static between resizes.
      g.save(); g.translate(x, y); g.scale(1 / units, 1 / units);
      const sun = g.createLinearGradient(0, -.99, 0, .78);
      sun.addColorStop(0, '#ffcc78'); sun.addColorStop(.55, '#db632f'); sun.addColorStop(1, '#90282700');
      g.fillStyle = sun;
      g.beginPath(); g.arc(0, -.16, .79, 0, Math.PI * 2); g.clip();
      g.rotate(-.16);
      g.fillRect(-1, -1, 2, 1.06);
      for (let j = 0; j < 7; j++) g.fillRect(-1, .08 + j * .1, 2, .082 - .009 * j);
      g.restore();
      glow(x, foot, .67 / units, .09 / units, '#03080ef5');
    } else glow(x, y, innerWidth * .8, innerHeight * .65, '#6d8796');
    this.backdrop.needsUpdate = true;
  }
}

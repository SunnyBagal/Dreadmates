import * as THREE from 'three';
import { ISLANDS, type Island } from '@dreadmates/shared';
import type { Env } from './env.ts';
import { LairSmoke } from './lair.ts';
import type { Isle } from './land.ts';
import { Shop } from './shop.ts';
import { woodTextures } from './textures.ts';
import { bellMesh, swing } from './tollwater.ts';
import { submerge } from './water.ts';

/** Beyond this the ground is drawn with a quarter of the triangles, and the small things not at all. */
const FAR = 230;

/** The islands: ground made from the very heights you walk on, a wooden pier, and props from the Kenney kit. */
export class Islands {
  readonly group = new THREE.Group();
  private parts: { isle: Island; ground: THREE.Mesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry; props: THREE.Mesh; small: THREE.Mesh; pier?: THREE.Mesh }[] = [];

  private smoke: LairSmoke;
  private shop: Shop;
  private bell: THREE.Mesh;

  constructor(env: Env, land: Isle[]) {
    this.smoke = new LairSmoke(env);
    this.group.add(this.smoke.group);
    const ground = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), env, {
      key: 'isle', lamp: true,
      color: /* glsl */ `
        { float a = texture2D(uNoise, vSea.xz * 0.11).g, b = texture2D(uNoise, vSea.xz * 0.53).b, c = texture2D(uNoise, vSea.xz * 0.027).a;
          // Wind ripples on the sand.
          float rip = texture2D(uNoise, vec2(vSea.x * 0.5 + vSea.z * 0.28, vSea.z * 0.09 - vSea.x * 0.05)).b;
          diffuseColor.rgb *= 0.72 + a * 0.26 + b * 0.24 + (rip - 0.5) * 0.16 + (c - 0.5) * 0.16; }`,
    });
    const props = submerge(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), env, {
      key: 'props', sway: true, lamp: true,
      // A little grain, so big flat faces do not look like plastic.
      color: /* glsl */ `
        { float a = texture2D(uNoise, vec2(vSea.x + vSea.z, vSea.y * 0.35) * 0.45).b, b = texture2D(uNoise, vec2(vSea.x - vSea.z, vSea.y * 1.6) * 0.16).g;
          diffuseColor.rgb *= 0.74 + a * 0.3 + b * 0.24; }`,
    });
    const wood = submerge(new THREE.MeshStandardMaterial({ ...woodTextures(), vertexColors: true, roughness: 0.85, normalScale: new THREE.Vector2(0.7, 0.7) }), env, { key: '', lamp: true });
    land.forEach((l, i) => {
      const isle = ISLANDS[i];
      this.parts.push({ isle, near: l.near, far: l.far, ground: this.add(l.near, ground, false), props: this.add(l.props, props, true), small: this.add(l.small, props, false), pier: l.pier && this.add(l.pier, wood, true) });
    });
    this.bell = bellMesh(props); this.group.add(this.bell);
    this.shop = new Shop(env, wood, props);
    this.group.add(this.shop.group);
  }
  private add(g: THREE.BufferGeometry, m: THREE.Material, casts: boolean): THREE.Mesh {
    const o = new THREE.Mesh(g, m);
    o.castShadow = casts; o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    this.group.add(o);
    return o;
  }

  /** `under`: from below the surface nothing that stands on land can be seen. Far islands lose their small things and most of their triangles; only a near one casts shadows. */
  update(eye: THREE.Vector3, sight: number, under = false, t = 0): void {
    const toBell = eye.distanceTo(this.bell.position);
    this.bell.visible = !under && toBell < 260 && toBell < sight;
    if (this.bell.visible) { this.bell.rotation.x = swing(t); this.bell.updateMatrix(); }
    this.smoke.update(eye, sight);
    this.shop.update(eye, sight);
    // Under water nothing ashore is seen. Above it, each has already judged how far it shows.
    if (under) this.smoke.group.visible = this.shop.group.visible = false;
    for (const p of this.parts) {
      // Lost in the haze or the dark: only its lamps still show, and those are not ours to draw.
      const far = Math.hypot(eye.x - p.isle.x, eye.z - p.isle.z), seen = far - p.isle.r * 1.15 < sight;
      p.ground.visible = p.props.visible = seen;
      if (!seen) { p.small.visible = false; if (p.pier) p.pier.visible = false; continue; }
      p.ground.geometry = far > FAR ? p.far : p.near;
      p.small.visible = far < FAR && !under;
      p.props.visible = !under;
      p.props.castShadow = far < 95;
      if (p.pier) { p.pier.castShadow = far < 95; p.pier.visible = far < 600; }
    }
  }
  /** Everything at once, for drawing each material before play. */
  all(): void { this.shop.all(); this.bell.visible = true; this.smoke.group.traverse((o) => { o.visible = true; }); for (const p of this.parts) { p.small.visible = p.ground.visible = p.props.visible = p.props.castShadow = true; if (p.pier) p.pier.visible = true; } }
}

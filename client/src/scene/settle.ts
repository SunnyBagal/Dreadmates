import * as THREE from 'three';
import type { Env } from './env.ts';
import { surface } from './water.ts';

/**
 * The same material under another name. It reads everything from the first live, so a change to that shows here too.
 * Three.js keeps one shader ready per material. When a material is on both a plain mesh and an instanced one, it looks the
 * shader up again at every switch, every frame, by writing out a key of a hundred parts. Under two names each keeps its own.
 */
function twin<T extends THREE.Material>(m: T): T {
  const t = Object.create(m) as T;
  Object.defineProperty(t, 'id', { value: new THREE.Material().id });
  return t;
}
/** What about an object asks for a shader of its own. */
function kindOf(o: THREE.Mesh, m: THREE.Material): string {
  const color = o.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  return `${o instanceof THREE.InstancedMesh ? `many${o.instanceColor ? ' tinted' : ''}` : o instanceof THREE.SkinnedMesh ? 'skinned' : 'plain'}${m.vertexColors && color?.itemSize === 4 ? ' clear' : ''}`;
}

const BLANK = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
BLANK.needsUpdate = true;
/** Plain painted surfaces, and the models' own wood and metal, all take the common shader. It gives them the same look. */
function common(m: THREE.Material, env: Env): void {
  if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || m.side !== THREE.FrontSide || m.flatShading) return;
  if (m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile || m.customProgramCacheKey() === 'item') surface(m, env);
  // Iron has the grain of the wood but none of its colour. Given a white picture it needs no shader of its own.
  if (m.customProgramCacheKey() === 'surface' && m.normalMap && !m.map) m.map = BLANK;
}

const shade = { many: new THREE.MeshDepthMaterial(), skinned: new THREE.MeshDepthMaterial() };
const seen = new WeakMap<THREE.Material, Map<string, THREE.Material>>();
/** Call for whatever is new in the scene, before its shaders are made. Nothing looks different; frames just stop repeating work. */
export function settle(scene: THREE.Object3D, env: Env): void {
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    const m = o.material as THREE.Material, kind = kindOf(o, m);
    // See-through and two-sided is otherwise drawn twice, with two shaders looked up afresh each time.
    if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
    let kinds = seen.get(m);
    if (!kinds) { common(m, env); seen.set(m, (kinds = new Map([[kind, m]]))); }
    let mine = kinds.get(kind);
    if (!mine) kinds.set(kind, (mine = twin(m)));
    if (mine !== m) o.material = mine;
    // The shadow pass has the same trouble with the one material it uses for everything.
    if (!o.customDepthMaterial) { if (o instanceof THREE.InstancedMesh) o.customDepthMaterial = shade.many; else if (o instanceof THREE.SkinnedMesh) o.customDepthMaterial = shade.skinned; }
  });
}

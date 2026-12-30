// A table to look at the models on, under the game's own light. Only for development: open /models.html?m=pistol&yaw=0.6&pitch=0.3&far=0.6
import * as THREE from 'three';
import { Env } from '../env.ts';
import * as models from './index.ts';

const q = new URLSearchParams(location.search), num = (k: string, or: number) => Number(q.get(k) ?? or);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.shadowMap.enabled = true;
renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0x86a9b4);
const scene = new THREE.Scene(), env = new Env(scene), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.01, 50);
env.u.uSunDir.value.set(-0.5, 0.75, -0.55).normalize(); env.follow(new THREE.Vector3());

const NAMES = ['cutlass', 'pistol', 'rifle', 'barrel', 'powderKeg', 'bucket', 'helmCompass', 'hand'] as const;
const make = (n: string): THREE.Object3D => {
  const g = new THREE.Group(), put = (geo: THREE.BufferGeometry, mat: THREE.Material = models.itemMaterial()) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  put(n === 'hand' ? models.fist((q.get('hold') ?? 'hilt') as models.Hold) : models[n as Exclude<(typeof NAMES)[number], 'hand'>]());
  if (n === 'bucket' && q.has('full')) put(models.bucketWater());
  if (n === 'helmCompass') { const card = put(models.compassCard(), new THREE.MeshStandardMaterial({ map: models.cardTexture(), roughness: 0.9 })); card.position.set(0, models.CARD.y, models.CARD.z); card.rotation.set(models.CARD.lean, 0, num('heading', 0), 'XYZ'); }
  return g;
};
const what = make(q.get('m') ?? 'pistol'), box = new THREE.Box3().setFromObject(what), mid = box.getCenter(new THREE.Vector3()), far = num('far', box.getSize(new THREE.Vector3()).length() * 1.35);
scene.add(what);
const yaw = num('yaw', 0.6), pitch = num('pitch', 0.3);
camera.position.set(mid.x + Math.sin(yaw) * Math.cos(pitch) * far, mid.y + Math.sin(pitch) * far, mid.z + Math.cos(yaw) * Math.cos(pitch) * far); camera.lookAt(mid);
renderer.render(scene, camera); renderer.render(scene, camera);
Object.assign(window, { bench: { triangles: Object.fromEntries([...NAMES, 'bucketWater', 'compassCard'].map((n) => { const g = n === 'hand' ? models.fist() : (models as unknown as Record<string, () => THREE.BufferGeometry>)[n](); return [n, (g.index?.count ?? g.getAttribute('position').count) / 3]; })), box: [box.min.toArray(), box.max.toArray()].map((v) => v.map((n) => Number(n.toFixed(3)))) } });

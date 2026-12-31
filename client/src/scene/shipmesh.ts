import * as THREE from 'three';
import { STORES, HOUSE_DOOR, captainsRoom, roomHalfWidth, GUN, MAST_LADDER, TRIM_MAX, cabinFurniture, clamp, deckHeight, holdCeiling, holdHalfWidth, hullHalfWidth as halfWidth, hullProfile, keelLine as keelAt, lerp, overOpening, railTop as railAt, rng, smoothstep, type CannonSpot, type ShipDef } from '@dreadmates/shared';
import { Builder, type V } from './build.ts';
import { CARD, cardTexture, compassCard, helmCompass, itemMaterial } from './models/index.ts';
import type { Env } from './env.ts';
import { FlagCloth } from './flag.ts';
import { OUR_CLOTH, RAIDER_CLOTH, Sails } from './sails.ts';
import { rigOf, type Pole, type Rig } from './rigs.ts';
import { BLOCK, HEMP, Ropes, RopesMesh, TARRED } from './ropes.ts';
import { woodTextures } from './textures.ts';
import { bakeLamps } from './bake.ts';
import { submerge, surface } from './water.ts';
import { Wounds } from './wounds.ts';

/** Timber that has been years at sea: tarred outside, scrubbed grey on deck, with gilding gone dull. */
const OAK = 0x74543a, OAK_DARK = 0x38281e, DECK = 0xa28c70, TAR = 0x15110e, RED = 0x6f241d, GOLD = 0xb98d3f, ROPE = 0xa98f62, PINE = 0x967552, CAP = 0x4b3425;
/** Below deck the wood never saw the weather, and has to be read by one lantern. */
const BELOW = { oak: 0xa9693a, dark: 0x6b3d22, deck: 0xc79a62 };

/** The ship being built. Building happens in one go, so the parts below can all read it. */
let D: ShipDef; let R: Rig;
const hullHalfWidth = (z: number): number => halfWidth(D, z);
const keelLine = (z: number): number => keelAt(D, z);
const railTop = (z: number): number => railAt(D, z);
const stepped = (): boolean => D.forecastleZ < D.bow;

/** Top of the hull side as drawn: the collision rail, with its steps eased into curves. */
const sheer = (z: number): number => {
  if (z < D.railSlope.z1) return railTop(z) + Math.pow(clamp((D.quarterZ - 1 - z) / (D.quarterZ - 1 - D.stern), 0, 1), 2) * 0.2;
  const step = stepped() ? lerp(D.deck, D.forecastle, smoothstep(D.forecastleZ - 0.8, D.forecastleZ + 0.4, z)) : D.deck;
  return step + D.rail + Math.pow(clamp((z - D.bow * 0.56) / (D.bow * 0.44), 0, 1), 2) * 0.55 * D.fit;
};
const hullPoint = (z: number, v: number, side: number, out = 0): V => {
  const y = lerp(keelLine(z), sheer(z), v);
  return [side * (hullHalfWidth(z) * hullProfile(v) + out), y, z];
};
/** Half width of the hull's outside at a height. */
const sideAt = (z: number, y: number): number => hullHalfWidth(z) * hullProfile((y - keelLine(z)) / (sheer(z) - keelLine(z)));

export interface ShipPose { wheel: number; sail: number; trim: number; anchor: number; fill: number; heading: number; wind: number }

/** The ship you sail. Everything is placed from the shared definition, so what you see is what you bump into. */
export class ShipMesh {
  readonly group = new THREE.Group();
  private wheel: THREE.Mesh;
  /** How far the wheel is turned, in radians. */ get turned(): number { return this.wheel.rotation.z; }
  /** The anchor's lever. It leans aft when the anchor is down. */
  private tiller: THREE.Mesh;
  /** All that is only made out from near by, and the one plain shape that stands for it far off. */
  private near: THREE.Object3D[]; private far: THREE.Mesh;
  private winch: THREE.Mesh;
  private lever: THREE.Mesh;
  /** The compass card beside the wheel. */
  private card: THREE.Mesh | undefined;
  /** Her flag, above the lookout's head. `hoisted` strikes it. */
  readonly flag: FlagCloth;
  private rig = new THREE.Group();
  /** The yard and sail of a second mast, which swing with the great one. */
  private foreRig: THREE.Group | undefined;
  private anchor: THREE.Mesh;
  private cable: THREE.Mesh;
  private sails: Sails;
  private ropes: RopesMesh;
  private wounds: Wounds;
  private lamp: THREE.MeshStandardMaterial;
  /** How far her lanterns are opened, 0 to 1. */
  lit = 1;
  /** The hold and all that stands in it. */
  private below: THREE.Mesh | undefined;
  /** The dark of a raider's hatch, in place of her hold while nobody can see down it. */
  private dark: THREE.Mesh | undefined;

  private env: Env;
  private def: ShipDef;

  /** One gun, drawn see-through for whoever aims it. */
  private ghosts: THREE.Mesh[];
  private faded = -1; private clear = 0;
  /** Where each gun points, and how far it has been thrown back (0 to 1). */
  readonly guns: { traverse: number; lift: number; kick: number }[];
  private carriages: THREE.InstancedMesh;
  private barrels: THREE.InstancedMesh;
  /** The mortar's turning bed, and the barrel on it. */
  private bed: THREE.Mesh | undefined; private pot: THREE.Mesh | undefined;

  /** `enemy` is a raider: nobody works her, so what only a hand at work would look at is left out. */
  constructor(env: Env, def: ShipDef, enemy = false, /** Colour of the lamplight painted on her, for a ship without real lights. */ painted?: THREE.IUniform, /** How far the flash of her guns shows her through the dark. */ fired?: THREE.IUniform) {
    this.env = env;
    this.def = D = def; R = rigOf(def);
    const tex = woodTextures();
    const wood = new THREE.MeshStandardMaterial({ ...tex, vertexColors: true, roughness: 0.78, normalScale: new THREE.Vector2(0.7, 0.7) });
    const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, normalMap: tex.normalMap, normalScale: new THREE.Vector2(0.25, 0.25) });
    this.lamp = new THREE.MeshStandardMaterial({ color: 0xffb14a, emissive: 0xff9a34, emissiveIntensity: 1.6, roughness: 0.3 });

    // What sits in the sea takes on its colour. What is inside the ship does not.
    const lamp = painted && { key: 'ship', lamp: painted, fired }, wetWood = submerge(wood.clone(), env, lamp), wetMetal = submerge(metal.clone(), env, lamp);
    if (painted) for (const m of [wood, metal]) surface(m, env, { lamp: painted, fired });

    const w = new Builder(), m = new Builder(), glow = new Builder(), out = new Builder(), below = new Builder();
    hull(out, w); transom(out, w, m, glow); ladders(out);
    decks(w); rails(w); wheelStand(w); if (!enemy) compassPost(w); if (def.house) cabin(w, glow); stairs(w); mast(w, m); if (R.masts[1]) foreMast(w, m, R.masts[1]); gaffSpars(w); if (!enemy) anchorPost(w, m);
    // A raider's hold is one piece, lamps' brackets and all, so that it can be left out whole.
    hold(below, enemy ? below : m, glow); if (def.house) house(below, m, glow); if (enemy) stores(below);
    for (const c of def.cannons) gunport(w, m, c);
    for (const [x, y, z] of lanternsOf(D)) lantern(m, glow, x, y - 0.36, z);
    this.add(w, wood).name = 'deck'; this.add(out, wetWood).name = 'hull'; this.add(m, metal).name = 'iron'; this.add(glow, this.lamp, false).name = 'lamps';
    this.below = this.add(below, this.warm(wood, env)); this.below.name = 'hold';
    if (enemy) { const o = def.hold.open, y = def.deck - 0.16, lid = new Builder(); lid.color(0x0a0705).quad([-o.x, y, o.z0], [o.x, y, o.z0], [o.x, y, o.z1], [-o.x, y, o.z1], [0, 1, 0]); this.dark = this.add(lid, wood, false); this.dark.name = 'hatch'; }
    if (painted) for (const o of this.group.children) if (o instanceof THREE.Mesh && o !== this.below && o !== this.dark) bakeLamps(o.geometry, lanternsOf(D).map(([x, y, z]) => ({ x, y, z, size: 1.25 })), 9);

    const wh = new Builder(); wheelParts(wh);
    this.wheel = this.add(wh, wood);
    this.wheel.position.set(0, D.quarterdeck + HUB.up, D.helmZ - HUB.back);
    this.wheel.scale.setScalar(0.72);
    const s0 = def.stations[1].prop, wn = new Builder(), lv = new Builder();
    winchParts(wn); leverParts(lv);
    this.winch = this.add(wn, wood);
    this.winch.position.set(s0.x, D.deck + 0.72, s0.z);
    this.lever = this.add(lv, wood);
    this.lever.position.set(s0.x, D.deck + 1.02, s0.z);
    // Raiders are never steered from close by, so theirs is left out.
    if (!enemy) this.compass();
    const staff = R.masts[0].top - 0.25;
    this.flag = new FlagCloth(env, 4.2 * def.fit, staff + 0.3, 1.5);
    this.flag.group.position.z = def.mast.z;
    this.group.add(this.flag.group);
    const arm = new Builder(); arm.color(0x4a4d53).bar([0, 0, 0], [0, 0.5, 0], 0.03, 0.024, 8); arm.color(RED).bar([0, 0.44, 0], [0, 0.62, 0], 0.045, 0.05, 9);
    this.tiller = this.add(arm, metal);
    this.tiller.position.set(-(hullHalfWidth(D.anchorZ) - 0.42), deckY(D.anchorZ) + 0.72, D.anchorZ);
    this.tiller.visible = !enemy;

    const an = new Builder(); anchorParts(an);
    this.anchor = this.add(an, wetMetal);
    this.anchor.scale.setScalar(D.fit);

    const cable = new Builder(); cable.color(0x8b7448).bar([0, 0, 0], [0, 1, 0], 0.045, 0.045, 6, false);
    this.cable = this.add(cable, wetWood);

    R.masts.forEach((pole, i) => {
      const spars = new Builder(), g = i ? (this.foreRig = new THREE.Group()) : this.rig;
      yardParts(spars, pole);
      const o = new THREE.Mesh(spars.build(), wood);
      o.castShadow = true; o.name = 'yards';
      g.add(o); g.position.z = pole.z; if (i) this.group.add(g);
    });
    const car = new Builder(), bar = new Builder();
    carriageParts(car); barrelParts(bar);
    const many = (b: Builder, mat: THREE.Material) => {
      const o = new THREE.InstancedMesh(b.build(), mat, def.cannons.length);
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      this.group.add(o);
      return o;
    };
    this.carriages = many(car, wood); this.barrels = many(bar, metal);
    this.carriages.name = 'carriages'; this.barrels.name = 'barrels';
    this.ghosts = [car, bar].map((b, i) => {
      const o = new THREE.Mesh(i ? this.barrels.geometry : this.carriages.geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: i ? 0.5 : 0.85, transparent: true }));
      o.matrixAutoUpdate = o.frustumCulled = o.visible = false; o.renderOrder = 6;
      this.group.add(o);
      return o;
    });
    if (def.mortarZ !== undefined) {
      const bed = new Builder(), pot = new Builder(); mortarParts(bed, pot);
      this.bed = this.add(bed, wood); this.pot = new THREE.Mesh(pot.build(), metal);
      this.pot.castShadow = this.pot.receiveShadow = true; this.pot.position.y = 0.62; this.bed.add(this.pot);
    }
    this.guns = def.cannons.map(() => ({ traverse: 0, lift: GUN.rest, kick: 0 }));
    this.aimGuns();
    this.group.add(this.rig);
    this.sails = new Sails(env, R, enemy ? RAIDER_CLOTH : OUR_CLOTH);
    this.ropes = new RopesMesh(rigging());
    this.group.add(this.sails.mesh, this.ropes.mesh);
    // Asked again long after she was built, when another ship may be the one in `D`.
    const here = <T>(f: () => T): T => { const was = D; D = def; const v = f(); D = was; return v; };
    this.wounds = new Wounds(def, wetWood, (z, y) => here(() => sideAt(z, y)), (z) => here(() => sheer(z)));
    this.group.add(this.wounds.group);
    const aloft: (THREE.Object3D | undefined)[] = [this.rig, this.foreRig, this.flag.group, this.sails.mesh, this.ropes.mesh, ...this.ghosts, ...this.group.children.filter((o) => o.name === 'lamps' || !o.visible)];
    this.near = this.group.children.filter((o) => !aloft.includes(o) && !(enemy && (o === this.below || o === this.dark)));
    this.far = new THREE.Mesh(farShip(def), wetWood); this.far.name = 'far'; this.far.visible = false;
    if (painted) bakeLamps(this.far.geometry, lanternsOf(def).map(([x, y, z]) => ({ x, y, z, size: 1.25 })), 9);
    this.group.add(this.far);
  }

  /** The hold's own lantern light is painted in its colours already. By night those colours glow by themselves, since no daylight brings them out. */
  private warm(wood: THREE.MeshStandardMaterial, env: Env): THREE.MeshStandardMaterial {
    return surface(wood.clone(), env, { hold: true });
  }

  private add(b: Builder, mat: THREE.Material, cast = true): THREE.Mesh {
    const mesh = new THREE.Mesh(b.build(), mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  /** The compass on its post, to the right of the wheel and turned a little toward whoever steers. */
  private compass(): void {
    const at = new THREE.Group(), body = new THREE.Mesh(helmCompass(), itemMaterial());
    at.position.set(HELM_COMPASS.x, D.quarterdeck + HELM_COMPASS.y, D.helmZ + HELM_COMPASS.z);
    at.rotation.y = HELM_COMPASS.turn;
    body.castShadow = body.receiveShadow = true;
    const map = cardTexture();
    // A little light of its own, so it can still be read at night and in a storm.
    this.card = new THREE.Mesh(compassCard(), new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 }));
    this.card.receiveShadow = true;
    this.card.position.set(0, CARD.y, CARD.z);
    at.add(body, this.card);
    this.group.add(at);
  }

  /** Hoist the crew's flag. */
  fly(text: string): void { if (text !== this.flag.text) this.flag.fly(text); }

  /** Her yards, sails and flag over again, for a ship that is to be taken for her. They share her shapes and her cloth, so they fill, tear and wave as hers do. */
  twin(): THREE.Group {
    const g = new THREE.Group();
    for (const o of [this.rig, this.foreRig, this.flag.group, this.sails.mesh]) if (o) g.add(o.clone());
    g.traverse((o) => { o.visible = true; o.castShadow = o.receiveShadow = false; });
    return g;
  }
  /** Swing a twin's yards the way hers are trimmed. */
  trim(twin: THREE.Group): void { twin.children[0].rotation.y = this.rig.rotation.y; if (this.foreRig) twin.children[1].rotation.y = this.rig.rotation.y; }

  /** How much of her is left, 0 to 1: broken planking, boards over what has been mended, and sails in ribbons once she is badly hurt. */
  hurt(sound: number, holes?: Parameters<Wounds['update']>[1]): void {
    this.wounds.update(sound, holes);
    this.sails.torn = clamp((0.7 - sound) / 0.6, 0, 1);
  }

  private aimGuns(): void {
    const d = this.def, f = d.fit, back = gunBack(d);
    d.cannons.forEach((c, i) => {
      const g = this.guns[i];
      // Swing about the port, then run back along the gun's own line.
      gunM.makeRotationY((c.side - 1) * Math.PI / 2 + g.traverse).setPosition(c.side * c.wall, c.y, c.z);
      if (c.kind === 'mortar') {
        // It has a bed and a barrel of its own.
        this.carriages.setMatrixAt(i, NO_GUN); this.barrels.setMatrixAt(i, NO_GUN);
        this.bed!.position.set(c.x, c.y, c.z); this.bed!.rotation.y = g.traverse; this.pot!.rotation.z = g.lift + g.kick * 0.12;
        return;
      }
      gunM.multiply(gunT.makeTranslation(-back - g.kick * 0.6 * f, 0, 0));
      const ghost = i === this.faded;
      if (ghost) this.ghosts[0].matrix.copy(gunM);
      this.carriages.setMatrixAt(i, ghost ? NO_GUN : gunM);
      gunM.multiply(gunT.makeRotationZ(g.lift + g.kick * 0.05).setPosition(0, 0.68 * f, 0));
      if (ghost) this.ghosts[1].matrix.copy(gunM);
      this.barrels.setMatrixAt(i, ghost ? NO_GUN : gunM);
    });
    this.carriages.instanceMatrix.needsUpdate = this.barrels.instanceMatrix.needsUpdate = true;
  }

  /** The hold's own walls keep the sun out of it. That only needs drawing for someone near enough to look inside. */
  peek(eye: THREE.Vector3, /** The lens: less than 1 when it brings things nearer. */ lens = 1): void {
    const off = eye.distanceTo(gunAt.setFromMatrixPosition(this.group.matrix));
    if (this.below) this.below.castShadow = off < 13;
    const away = off * lens > (this.far.visible ? 74 : 82);
    if (away !== this.far.visible) { this.far.visible = away; for (const o of this.near) o.visible = !away; }
    if (this.dark) { this.open = !away && this.sees(eye); this.below!.visible = this.open; this.dark.visible = !away && !this.open; }
  }
  /** Is a raider's hold being drawn? Then somebody may be looking into it, or standing in it. */
  open = false;
  private inward = new THREE.Vector3();
  /** Can this eye see down her hatch? From off the ship only steeply, over her rail; from her own deck always; and from below, of course. */
  private sees(eye: THREE.Vector3): boolean {
    const d = this.def, o = d.hold.open, e = this.inward.copy(eye).applyMatrix4(gunM.copy(this.group.matrix).invert());
    if (e.z > d.stern - 0.5 && e.z < d.bow + 0.5 && Math.abs(e.x) < halfWidth(d, e.z) + 0.4) return true;
    return e.y > d.deck && Math.hypot(e.x, e.z - (o.z0 + o.z1) / 2) < (e.y - d.deck) * 3 + 2;
  }
  /** Let the gun we aim fade until it is nearly clear, so it hides nothing. -1 for none. */
  fade(gun: number, dt: number): void {
    if (gun !== this.faded) { this.faded = gun; this.clear = 0; }
    this.clear = Math.min(1, this.clear + dt * 4);
    this.ghosts.forEach((g, i) => { g.visible = gun >= 0; g.matrixWorldNeedsUpdate = true; (g.material as THREE.Material).opacity = lerp(1, i ? 0.3 : 0.14, this.clear); });
  }
  /** How far down her colours are, 0 at the masthead to 1 gone. Struck, they come down by themselves. */
  private struck = 0;
  strike(on: boolean, dt: number): void {
    this.struck = on ? Math.min(1, this.struck + dt / 2.6) : 0;
    this.flag.hoisted = 1 - this.struck;
  }
  /** Take the sails out of the picture for someone aiming a cannon. */
  furlFor(gunner: boolean): void { this.rig.visible = this.sails.mesh.visible = this.ropes.mesh.visible = !gunner; if (this.foreRig) this.foreRig.visible = !gunner; }

  update(p: ShipPose, storm: number): void {
    this.aimGuns();
    // A turn and a half from straight to hard over, in about half a second.
    this.wheel.rotation.z = p.wheel * WHEEL_TURNS;
    this.winch.rotation.x = p.sail * Math.PI * 8;
    this.lever.rotation.z = -p.trim * 0.75;
    // The mark at the top is the bow: the card turns under it until the heading is there.
    this.card?.rotation.set(CARD.lean, 0, p.heading);
    this.flag.update(p.wind - p.heading, storm, this.env.u.uTime.value);
    this.tiller.rotation.x = lerp(0.6, -0.6, p.anchor);
    this.rig.rotation.y = p.trim * TRIM_MAX; if (this.foreRig) this.foreRig.rotation.y = this.rig.rotation.y;
    const d = this.def, az = d.anchorZ + 0.5;
    this.anchor.position.set(-halfWidth(d, az) - 0.22, lerp(d.deck - 0.85 * d.fit, -7, p.anchor), az);
    this.cable.position.copy(this.anchor.position).setY(this.anchor.position.y + 1.7 * d.fit);
    this.cable.scale.y = deckHeight(d, az) + d.rail + 0.1 - this.cable.position.y;
    this.sails.update(p.sail, p.fill, p.trim, storm); this.ropes.update(p.trim, p.sail);
    this.lamp.emissiveIntensity = (1.4 + Math.max(storm, this.env.dark) * 2.4) * this.lit;
  }
}

/** The flames of a ship's lanterns, in her own space: port and starboard at the stern, then the mast. */
export function lanternsOf(d: ShipDef): [number, number, number][] {
  const x = halfWidth(d, d.stern + 0.35) * 0.62, y = d.quarterdeck + d.rail + 0.46;
  return [[-x, y, d.stern + 0.35], [x, y, d.stern + 0.35], [0, d.deck + 2.71, d.mast.z + d.mast.r + 0.28]];
}

/** The lanterns below, where a ship has no house: in the hold, and in the cabin aft. As `hold` hangs them. */
export function lampsBelow(d: ShipDef): [number, number, number][] {
  const y = d.deck - 0.5, z = lerp(d.cabin.z, d.hold.open.z0, 0.5);
  return [[holdHalfWidth(d, z, y) * 0.62, y - 0.2, z], [0, d.cabin.ceiling - 0.75, lerp(d.hold.z0, d.cabin.z, 0.45)]];
}

/** Where the wheel turns, from the middle of the ship. */
export const HUB = { up: 0.93, back: 0.16 } as const;
export const WHEEL_TURNS = Math.PI * 3;
/** Foot of the compass, from the deck and the helm. */
const HELM_COMPASS = { x: -0.86, y: 0.94, z: 0, turn: -0.46 } as const;

const zRange = (n: number): number[] => {
  const o: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Closer together at the bow, where the curve is tight.
    o.push(lerp(D.stern + 0.001, D.bow - 0.02, 1 - Math.pow(1 - t, 1.35)));
  }
  return o;
};

function hull(b: Builder, inner: Builder): void {
  const zs = zRange(stepped() ? 44 : 32), rows = 13, r = rng(7);
  for (const side of [1, -1]) {
    for (let k = 0; k < rows; k++) {
      const v0 = Math.pow(k / rows, 1.25), v1 = Math.pow((k + 1) / rows, 1.25);
      const wale = k === 7 || k === 10, lap = wale ? 0.09 : 0.045;
      let tone = 1, until = 0;
      for (let i = 0; i + 1 < zs.length; i++) {
        if (i >= until) { tone = 0.86 + r() * 0.28; until = i + 5 + Math.floor(r() * 8); }
        const z0 = zs[i], z1 = zs[i + 1], high = lerp(keelLine(z0), sheer(z0), (v0 + v1) / 2);
        // Tarred below, always wet and dark for half a metre over the water, and bleached towards the rail.
        b.color(k < 5 ? TAR : wale ? OAK_DARK : k === 11 ? D.paint.band : k === 12 ? OAK_DARK : D.paint.hull, tone * lerp(0.5, 1.12, smoothstep(0.15, D.deck * 0.95, high)));
        const a = hullPoint(z0, v0, side, lap), c = hullPoint(z1, v1, side, wale ? lap : 0), d = hullPoint(z0, v1, side, wale ? lap : 0), e = hullPoint(z1, v0, side, lap);
        const n = (z: number, v: number): V => {
          const p = hullPoint(z, v, side), q = hullPoint(Math.min(z + 0.1, D.bow - 0.001), v, side), s = hullPoint(z, v + 0.02, side);
          tA.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); tB.set(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
          tA.cross(tB).normalize();
          if (tA.x * side < 0) tA.negate();
          return [tA.x, tA.y, tA.z];
        };
        const nv = Math.min(0.97, (v0 + v1) / 2), n0 = n(z0, nv), n1 = n(z1, nv);
        // The dark lower lip is what makes each plank read.
        b.quad(a, e, c, d, [side, 0, 0], [n0, n1, n1, n0], [0.62, 0.62, 1.05, 1.05]);
        if (high > -0.3) b.quad(a, e, hullPoint(z1, v0, side, -0.02), hullPoint(z0, v0, side, -0.02), [0, -1, 0], undefined, [0.35, 0.35, 0.3, 0.3]);
        if (wale) b.quad(d, c, hullPoint(z1, v1, side, -0.02), hullPoint(z0, v1, side, -0.02), [0, 1, 0]);
      }
    }
    // One gilded moulding under the painted strake.
    b.color(D.paint.trim, 0.85);
    for (let i = 0; i + 1 < zs.length; i++) { const v = Math.pow(11 / rows, 1.25), a = hullPoint(zs[i], v, side, 0.11), c = hullPoint(zs[i + 1], v, side, 0.11), h = 0.055 * D.fit; b.quad(a, c, [c[0], c[1] + h, c[2]], [a[0], a[1] + h, a[2]], [side, 0, 0]); }
    // Inside of the bulwark.
    inner.color(D.paint.inside);
    for (let i = 0; i + 1 < zs.length; i++) {
      const p = (z: number, top: boolean): V => [side * Math.max(0, hullHalfWidth(z) - 0.2), top ? sheer(z) : deckY(z) - 0.05, z];
      inner.quad(p(zs[i], false), p(zs[i + 1], false), p(zs[i + 1], true), p(zs[i], true), [-side, 0, 0]);
    }
    // Ribs along the inside.
    inner.color(OAK_DARK);
    for (let z = D.stern + 1; z < D.bow - 1.1; z += 1.15 * D.fit) {
      if (D.cannons.some((c) => c.y >= D.deck && Math.abs(c.z - z) < 0.52 * D.fit)) continue; // Leave the gun ports clear.
      const y0 = deckY(z), h = sheer(z) - y0;
      inner.boxAt(0.12, h, 0.14, side * (hullHalfWidth(z) - 0.25), y0 + h / 2, z, 0, 0);
    }
    // Capping rail.
    b.color(CAP);
    for (let i = 0; i + 1 < zs.length; i++) {
      const p = (z: number, o: number, y: number): V => [side * Math.max(0, hullHalfWidth(z) + o), sheer(z) + y, z];
      const [z0, z1] = [zs[i], zs[i + 1]];
      b.quad(p(z0, 0.1, 0.09), p(z1, 0.1, 0.09), p(z1, -0.28, 0.09), p(z0, -0.28, 0.09), [0, 1, 0], undefined, [1.3, 1.3, 1, 1]);
      b.quad(p(z0, 0.1, 0.09), p(z1, 0.1, 0.09), p(z1, 0.1, -0.05), p(z0, 0.1, -0.05), [side, 0, 0]);
      b.quad(p(z0, -0.28, 0.09), p(z1, -0.28, 0.09), p(z1, -0.28, -0.05), p(z0, -0.28, -0.05), [-side, 0, 0]);
    }
  }
  // Stem, keel and bowsprit.
  const f = D.fit, B = D.bow, H = sheer(B - 0.1);
  b.color(OAK_DARK);
  const stem: V[] = [];
  for (let z = B * 0.32; z <= B - 0.1; z += 0.5) stem.push([0, keelLine(z) - 0.08, z + 0.1]);
  stem.push([0, H + 0.2 * f, B + 0.25 * f]);
  for (let i = 0; i + 1 < stem.length; i++) b.bar(stem[i], stem[i + 1], 0.17 * f, 0.17 * f, 6);
  b.bar([0, D.keel, D.stern + 0.1], [0, D.keel - 0.05, B * 0.32], 0.17 * f, 0.17 * f, 6);
  const out = (t: number): V => [0, lerp(H + 0.02 * f, R.tip[1], t), lerp(B - 0.05 * f, R.tip[2], t)];
  b.color(PINE, 0.62); b.bar(out(0), out(1), 0.2 * f, 0.09 * f, 10);
  b.color(ROPE, 0.6); for (const t of [0.12, 0.16, 0.2, 0.55, 0.59]) b.bar(out(t), out(t + 0.022), (0.225 - t * 0.1) * f, (0.225 - t * 0.1) * f, 10, false);
  // Figurehead: a gilded gull with its wings back.
  const g = (x: number, y: number, z: number): V => [x * f, H + (y - 3.9) * f, B + (z - 12.5) * f];
  b.color(GOLD);
  b.ball(g(0, 3.25, 13.2), 0.2 * f, 0.26 * f, 0.5 * f, 8, 6);
  b.ball(g(0, 3.6, 13.62), 0.15 * f, 0.16 * f, 0.19 * f, 8, 6);
  b.bar(g(0, 3.58, 13.75), g(0, 3.5, 14.1), 0.07 * f, 0.01, 6);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) b.bar(g(s * 0.16, 3.35 - i * 0.1, 13.3), g(s * (0.5 - i * 0.03), 3.7 - i * 0.2, 12.2 + i * 0.12), 0.08 * f, 0.02, 5);
}
const NO_GUN = new THREE.Matrix4().makeScale(0, 0, 0);
const gunAt = new THREE.Vector3(), gunM = new THREE.Matrix4(), gunT = new THREE.Matrix4();
const tA = new THREE.Vector3(), tB = new THREE.Vector3();
const deckY = (z: number): number => deckHeight(D, z);

/** The flat stern: planked, with a carved board and the ship's badge. */
function transom(b: Builder, inner: Builder, m: Builder, glow: Builder): void {
  const z = D.stern, rows = 13, f = D.fit, half = (y: number) => sideAt(z + 0.001, y) + 0.03;
  const top = sheer(z) + 0.05, board = D.quarterdeck - 0.55 * f;
  for (let i = 0; i < rows; i++) {
    const y0 = lerp(D.keel, top, i / rows), y1 = lerp(D.keel, top, (i + 1) / rows);
    b.color(y1 < 0.35 ? TAR : y0 > board ? D.paint.band : D.paint.hull, 0.9 + ((i * 5) % 4) * 0.07);
    b.quad([-half(y0), y0, z - 0.06], [half(y0), y0, z - 0.06], [half(y1), y1, z], [-half(y1), y1, z], [0, 0, -1], undefined, [0.65, 0.65, 1.05, 1.05]);
  }
  inner.color(D.paint.inside);
  inner.quad([-half(top), D.quarterdeck, z + 0.22], [half(top), D.quarterdeck, z + 0.22], [half(top), top, z + 0.22], [-half(top), top, z + 0.22], [0, 0, 1]);
  b.color(CAP); b.boxAt(half(top) * 2 + 0.3 * f, 0.14, 0.42 * f, 0, top + 0.05, z + 0.1);
  // Upright timbers either side of the rudder, and a carved board across the top.
  b.color(OAK_DARK);
  for (const t of [-0.78, -0.42, 0.42, 0.78]) { const x = t * half(0.6), h = board - 0.1; b.boxAt(0.13 * f, h, 0.1, x, h / 2, z - 0.07); }
  b.color(D.paint.trim);
  for (const y of [board, top - 0.12 * f]) b.boxAt(half(y) * 2 + 0.1, 0.1 * f, 0.13, 0, y, z - 0.07);
  const mid = (board + top) / 2 - 0.02;
  b.ball([0, mid, z - 0.08], 0.36 * f, 0.3 * f, 0.1, 12, 6);
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) b.ball([s * (0.6 + i * 0.27) * f, mid + Math.sin(i * 1.6) * 0.07 * f, z - 0.06], (0.17 - i * 0.02) * f, (0.1 - i * 0.01) * f, 0.06, 8, 4);
  b.color(RED); b.ball([0, mid, z - 0.14], 0.24 * f, 0.19 * f, 0.08, 10, 5);
  gallery(b, glow, half, board, top);
  // Rudder and its irons.
  const rt = board - 0.3 * f, rb = D.keel - 0.1;
  b.color(OAK_DARK); b.boxAt(0.2 * f, rt - rb, 0.75 * f, 0, (rt + rb) / 2, z - 0.45 * f);
  m.color(0x3a3a3f); for (const t of [0.25, 0.55, 0.85]) m.boxAt(0.27 * f, 0.12 * f, 0.9 * f, 0, lerp(rb, rt, t), z - 0.4 * f);
}

/** A window seen only from outside: a lit pane in a gilt frame with its bars, all of it flat. `right` runs along it. */
function flatPane(b: Builder, glow: Builder, at: V, right: V, out: V, w: number, h: number, bars = 2): void {
  const p = (x: number, y: number, o: number): V => [at[0] + right[0] * x + out[0] * o, at[1] + y, at[2] + right[2] * x + out[2] * o];
  const strip = (g: Builder, x0: number, y0: number, x1: number, y1: number, o: number) => g.quad(p(x0, y0, o), p(x1, y0, o), p(x1, y1, o), p(x0, y1, o), out);
  const W = w / 2, H = h / 2, t = 0.07 * D.fit, k = 0.018;
  strip(glow.color(0xffc46a), -W, -H, W, H, 0.02);
  b.color(D.paint.trim); strip(b, -W - t, H, W + t, H + t, 0.05); strip(b, -W - t, -H - t, W + t, -H, 0.05); strip(b, -W - t, -H, -W, H, 0.05); strip(b, W, -H, W + t, H, 0.05);
  b.color(OAK_DARK); strip(b, -k, -H, k, H, 0.035); for (let i = 1; i <= bars; i++) { const y = lerp(-H, H, i / (bars + 1)); strip(b, -W, y - k, W, y + k, 0.035); }
}
/** Her stern, which is what a chaser looks at: a carved crest over the rail, windows, and on the greater ships a gallery standing out from it and round both quarters. */
function gallery(b: Builder, glow: Builder, half: (y: number) => number, board: number, top: number): void {
  const z = D.stern, f = D.fit, out: V = [0, 0, -1], right: V = [1, 0, 0];
  // The crest: low at the sides, high over the middle, gilt along its edge.
  const w = half(top) + 0.08, high = (t: number) => (0.12 + 0.52 * Math.sqrt(Math.max(0, 1 - t * t)) + 0.13 * Math.cos(t * 9.4) * (1 - Math.abs(t))) * f, n = 14;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * 2 - 1, t1 = ((i + 1) / n) * 2 - 1, a = high(t0), c = high(t1), at = (t: number, y: number, o: number): V => [t * w, top + 0.1 + y, z + o];
    for (const [o, way] of [[-0.12, -1], [0.1, 1]]) b.color(D.paint.band).quad(at(t0, 0, o), at(t1, 0, o), at(t1, c, o), at(t0, a, o), [0, 0, way]);
    b.color(D.paint.trim).quad(at(t0, a, -0.15), at(t1, c, -0.15), at(t1, c, 0.12), at(t0, a, 0.12), [0, 1, 0]);
    b.quad(at(t0, a - 0.07 * f, -0.15), at(t1, c - 0.07 * f, -0.15), at(t1, c, -0.15), at(t0, a, -0.15), out);
  }
  if (!D.house) {
    const y = Math.min(D.quarterdeck - 0.55 * f, D.deck + 0.35) - 0.42;
    for (const s of [1, -1]) flatPane(b, glow, [s * half(y) * 0.6, y, z - 0.07], right, out, 0.42, 0.36, 1);
    return;
  }
  // The gallery: a row of windows between gilt posts, on a sill that is carved away beneath, under a ledge.
  const lo = D.deck + 0.7, hi = D.deck + 1.72, deep = 0.3, W = half(lo) + 0.1, many = 6, step = (W * 2) / many;
  b.color(D.paint.band); b.quad([-W, lo, z - deep], [W, lo, z - deep], [W, hi, z - deep], [-W, hi, z - deep], out);
  b.color(OAK_DARK); b.quad([-W, lo, z - deep], [W, lo, z - deep], [W * 0.9, lo - 0.62, z - 0.05], [-W * 0.9, lo - 0.62, z - 0.05], [0, -1, -1]);
  b.quad([-W, hi, z - deep], [W, hi, z - deep], [W, hi + 0.26, z - 0.02], [-W, hi + 0.26, z - 0.02], [0, 1, -1]);
  b.color(D.paint.trim); for (const y of [lo - 0.03, hi]) b.boxAt(W * 2 + 0.1, 0.09, 0.09, 0, y, z - deep, 0, 0);
  for (let i = 0; i <= many; i++) { b.color(D.paint.trim, 0.9); b.boxAt(0.09, hi - lo, 0.09, -W + i * step, (lo + hi) / 2, z - deep, 0, 0); }
  for (let i = 0; i < many; i++) flatPane(b, glow, [-W + (i + 0.5) * step, (lo + hi) / 2 + 0.02, z - deep], right, out, step - 0.3, 0.72);
  // Round the quarters: a small closed balcony on either side, drawn in to a point below.
  const z1 = z + 1.9 * f, bulge = 0.34;
  for (const s of [1, -1]) {
    const x = (q: number) => s * (hullHalfWidth(q) + bulge), face: V = [s, 0, 0], e: [number, number][] = [[z - deep, lo], [z1, lo]];
    b.color(D.paint.band); b.quad([x(z + 0.01), lo, e[0][0]], [x(z1), lo, z1], [x(z1), hi, z1], [x(z + 0.01), hi, e[0][0]], face);
    b.color(OAK_DARK); b.quad([x(z + 0.01), lo, z - deep], [x(z1), lo, z1], [s * sideAt(z1, lo - 0.9), lo - 0.9, z1 - 0.5], [s * sideAt(z + 0.05, lo - 0.9), lo - 0.9, z], [s, -0.7, 0]);
    b.quad([x(z + 0.01), hi, z - deep], [x(z1), hi, z1], [s * (hullHalfWidth(z1) - 0.02), hi + 0.5, z1 - 0.35], [s * hullHalfWidth(z + 0.01), hi + 0.5, z + 0.05], [s, 0.7, 0]);
    // Its two ends.
    b.quad([x(z1), lo, z1], [s * (hullHalfWidth(z1) - 0.1), lo, z1], [s * (hullHalfWidth(z1) - 0.1), hi, z1], [x(z1), hi, z1], [0, 0, 1]);
    b.color(D.paint.band); b.quad([x(z + 0.01), lo, z - deep], [s * W, lo, z - deep], [s * W, hi, z - deep], [x(z + 0.01), hi, z - deep], out);
    b.color(D.paint.trim); for (const y of [lo, hi]) b.bar([x(z + 0.01), y, z - deep], [x(z1), y, z1], 0.055, 0.055, 5);
    const dx = x(z1) - x(z + 0.01), dz = z1 - z + deep, l = Math.hypot(dx, dz);
    for (const t of [0.27, 0.72]) flatPane(b, glow, [lerp(x(z + 0.01), x(z1), t), (lo + hi) / 2 + 0.02, lerp(z - deep, z1, t)], [dx / l, 0, dz / l], [s * dz / l, 0, -s * dx / l], 0.62 * f, 0.72);
  }
}

function decks(b: Builder): void {
  const r = rng(21), o = D.hold.open, wide = o.x / 2; // A whole number of planks fits the opening.
  const plank = (z0: number, z1: number, y: number, x: number, tone: number, g0: number, g1: number) => {
    const g = 0.014;
    // Clip each plank to the hull at both ends, so the edge follows the curve.
    const clip = (px: number, z: number) => clamp(px, -Math.max(0, hullHalfWidth(z) - 0.17), Math.max(0, hullHalfWidth(z) - 0.17));
    const a = clip(x + g, z0), c = clip(x + wide - g, z0), d = clip(x + g, z1), e = clip(x + wide - g, z1);
    if (c - a < 0.01 && e - d < 0.01) return;
    b.color(DECK, tone);
    b.quad([a, y, z0 + g0], [c, y, z0 + g0], [e, y, z1 - g1], [d, y, z1 - g1], [0, 1, 0]);
  };
  const area = (from: number, to: number, y: number) => {
    b.color(0x33200f);
    for (let z = from; z < to - 0.01;) {
      // Break at the ends of the opening, so its edge is clean.
      let z1 = Math.min(to, z + 0.5);
      for (const e of [o.z0, o.z1]) if (z < e - 0.001 && z1 > e) z1 = e;
      const w0 = Math.max(0, hullHalfWidth(z + 0.001) - 0.15), w1 = Math.max(0, hullHalfWidth(z1 - 0.001) - 0.15);
      const strip = (l0: number, r0: number, l1: number, r1: number) => b.quad([l0, y - 0.015, z], [r0, y - 0.015, z], [r1, y - 0.015, z1], [l1, y - 0.015, z1], [0, 1, 0]);
      if (y === D.deck && overOpening(D, 0, (z + z1) / 2)) { strip(-w0, -o.x, -w1, -o.x); strip(o.x, w0, o.x, w1); } else strip(-w0, w0, -w1, w1);
      z = z1;
    }
    const n = Math.ceil(D.beam / wide);
    for (let k = -n; k < n; k++) {
      const x = k * wide, split = y === D.deck && Math.abs(x + wide / 2) < o.x;
      for (const [start, end] of split ? [[from, o.z0], [o.z1, to]] : [[from, to]]) {
        let z = start - r() * 1.6;
        while (z < end) {
          const l = 2 + r() * 1.6;
          const z0 = Math.max(start, z), z1 = Math.min(end, z + l), tone = 0.8 + r() * 0.34;
          // One piece down the middle. Where the hull cuts across, short pieces, so no dark slivers show.
          const edge = Math.max(Math.abs(x), Math.abs(x + wide)) > Math.min(hullHalfWidth(z0 + 0.001), hullHalfWidth(z1 - 0.001)) - 0.18;
          const step = edge ? 0.2 : 9;
          for (let q = z0; q < z1 - 0.005; q += step) plank(q, Math.min(z1, q + step), y, x, tone, q === z0 ? 0.014 : 0, q + step >= z1 ? 0.014 : 0);
          z += l;
        }
      }
    }
  };
  area(D.stern + 0.2, D.quarterZ, D.quarterdeck);
  area(D.quarterZ, stepped() ? D.forecastleZ : D.bow - 0.5, D.deck);
  // Beam ends where the levels step.
  b.color(OAK_DARK);
  b.boxAt(hullHalfWidth(D.quarterZ) * 2 - 0.4, 0.16, 0.2, 0, D.quarterdeck - 0.07, D.quarterZ + 0.02);
  if (stepped()) {
    area(D.forecastleZ, D.bow - 0.5, D.forecastle);
    b.color(OAK_DARK);
    b.boxAt(hullHalfWidth(D.forecastleZ) * 2 - 0.4, 0.42, 0.14, 0, D.deck + 0.2, D.forecastleZ - 0.02);
  }
  // Low frame round the way down, open at the end you step in from.
  const y = D.deck + 0.07, l = o.z1 - o.z0;
  b.color(OAK_DARK);
  for (const s of [1, -1]) b.boxAt(0.13, 0.2, l + 0.1, s * (o.x + 0.06), y, (o.z0 + o.z1) / 2);
  b.boxAt(o.x * 2 + 0.25, 0.2, 0.13, 0, y, o.z0 - 0.06);
}

/** The hold: lined, beamed and lit by one lantern, with stairs up to the deck and room for cargo. */
function hold(b: Builder, m: Builder, glow: Builder): void {
  const h = D.hold, C = D.cabin, o = h.open, y0 = h.floor, y1 = D.deck - 0.1, r = rng(33), mid = (y0 + y1) / 2;
  const lampZ = lerp(C.z, o.z0, 0.5), lampY = y1 - 0.4, lampX = holdHalfWidth(D, lampZ, lampY) * 0.62;
  // Lantern light is painted into the wood, so it costs nothing to draw.
  const cabZ = lerp(h.z0, C.z, 0.45), cabY = C.ceiling - 0.55;
  b.light = (x, y, z) => {
    const inCabin = z < C.z && !D.house, d = D.house ? Math.min(Math.hypot(x, y - cabY, z - cabZ), Math.hypot(x - lampX, y - lampY, z - lampZ)) : inCabin ? Math.hypot(x, y - cabY, z - cabZ) * 0.8 : Math.hypot(x - lampX, y - lampY, z - lampZ), a = 1.5 / (1 + d * d * 0.32), day = 0.4 * Math.max(0, 1 - Math.hypot(x, z - (o.z0 + o.z1) / 2) / 2.4);
    return [0.42 + a * 1.25 + day, 0.4 + a * 1.0 + day, 0.38 + a * 0.6 + day];
  };
  const half = (z: number, y: number) => holdHalfWidth(D, z, y), aft = (z: number) => !D.house && z <= C.z + 0.01;
  // Breaks fall on the cabin wall and on the step up under the quarterdeck.
  const zs: number[] = [];
  for (const [a, c] of [[h.z0, D.quarterZ], [D.quarterZ, C.z], [C.z, h.z1]].map(([a, c]) => [Math.min(a, c), Math.max(a, c)])) { const n = Math.max(1, Math.round((c - a) / 0.6)); for (let i = 0; i < n; i++) zs.push(lerp(a, c, i / n)); }
  zs.push(h.z1);
  zs.sort((p, q) => p - q);
  const steps = zs.length - 1, roof = (a: number, c: number) => holdCeiling(D, (a + c) / 2);
  for (let i = 0; i < steps; i++) {
    const [a, c] = [zs[i], zs[i + 1]];
    // Curved sides, one strake at a time.
    for (const s of [1, -1]) for (let k = 0; k < 7; k++) {
      const Y = roof(a, c), u = lerp(y0, Y, k / 7) - (k ? 0 : 0.08), v = lerp(y0, Y, (k + 1) / 7); // Tucked under the floor.
      b.color(aft(c) ? (k < 3 ? 0x7d4a2c : D.paint.band) : BELOW.oak, (aft(c) && k > 2 ? 1.5 : 0.8) + r() * 0.3);
      b.quad([s * half(a, u), u, a], [s * half(c, u), u, c], [s * half(c, v), v, c], [s * half(a, v), v, a], [-s, 0, 0], undefined, [0.7, 0.7, 1.05, 1.05]);
    }
    // Floor boards.
    const boards = 10;
    for (let k = 0; k < boards; k++) {
      const t0 = (k / boards) * 2 - 1 + 0.006, t1 = ((k + 1) / boards) * 2 - 1 - 0.006;
      b.color(BELOW.deck, 0.62 + ((k * 7 + Math.floor((i + k) / 3) * 5) % 5) * 0.06);
      b.quad([t0 * half(a, y0), y0, a], [t1 * half(a, y0), y0, a], [t1 * half(c, y0), y0, c], [t0 * half(c, y0), y0, c], [0, 1, 0]);
    }
    b.color(0x1a100a); b.quad([-half(a, y0), y0 - 0.02, a], [half(a, y0), y0 - 0.02, a], [half(c, y0), y0 - 0.02, c], [-half(c, y0), y0 - 0.02, c], [0, 1, 0]);
  }
  // Underside of the deck, in strips that stop at the opening.
  const cuts = [...zs, o.z0, o.z1].sort((p, q) => p - q);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, c] = [cuts[i], cuts[i + 1]];
    if (c - a < 1e-3) continue;
    b.color(BELOW.dark, 0.9 + (i % 3) * 0.08);
    const Y = roof(a, c), strip = (l0: number, r0: number, l1: number, r1: number) => b.quad([l0, Y, a], [r0, Y, a], [r1, Y, c], [l1, Y, c], [0, -1, 0]);
    if (overOpening(D, 0, (a + c) / 2)) { strip(-half(a, y1), -o.x, -half(c, y1), -o.x); strip(o.x, half(a, y1), o.x, half(c, y1)); } else strip(-half(a, Y), half(a, Y), -half(c, Y), half(c, Y));
  }
  // Edges of the opening, seen from the stairs.
  b.color(BELOW.oak);
  for (const s of [1, -1]) b.quad([s * o.x, y1, o.z0], [s * o.x, y1, o.z1], [s * o.x, D.deck, o.z1], [s * o.x, D.deck, o.z0], [-s, 0, 0]);
  for (const [z, n] of [[o.z0, 1], [o.z1, -1]]) b.quad([-o.x, y1, z], [o.x, y1, z], [o.x, D.deck, z], [-o.x, D.deck, z], [0, 0, n]);
  // Beams overhead, ribs down the sides, a bulkhead at each end.
  b.color(BELOW.dark);
  b.quad([-half(D.quarterZ, y1), y1 - 0.02, D.quarterZ], [half(D.quarterZ, y1), y1 - 0.02, D.quarterZ], [half(D.quarterZ, y1), C.ceiling, D.quarterZ], [-half(D.quarterZ, y1), C.ceiling, D.quarterZ], [0, 0, -1]);
  for (let z = h.z0 + 0.6; z < h.z1 - 0.2; z += 1.1) {
    if ((!D.house && Math.abs(z - C.z) < 0.3) || Math.abs(z - D.quarterZ) < 0.15) continue;
    const y1 = holdCeiling(D, z);
    b.color(BELOW.dark);
    if (!overOpening(D, 0, z, 0.1)) b.boxAt(half(z, y1) * 2, 0.13, 0.16, 0, y1 - 0.06, z);
    for (const s of [1, -1]) b.path([0, 0.33, 0.66, 1].map((t): V => { const y = lerp(y0, y1, t); return [s * (half(z, y) - 0.03), y, z]; }), 0.065, 5);
  }
  for (const [z, n] of [[h.z0, 1], [h.z1, -1]]) for (let k = 0; k < 7; k++) {
    const Y = holdCeiling(D, z), u = lerp(y0, Y, k / 7), v = lerp(y0, Y, (k + 1) / 7);
    b.color(BELOW.oak, 0.72 + r() * 0.25); b.quad([-half(z, u), u, z], [half(z, u), u, z], [half(z, v), v, z], [-half(z, v), v, z], [0, 0, n], undefined, [0.75, 0.75, 1.05, 1.05]);
  }
  // Stairs, boarded in at the sides so the space beneath is a locker.
  const n = Math.round((D.deck - y0) / 0.24), l = o.z1 - o.z0;
  for (let i = 0; i < n; i++) {
    const y = lerp(y0, D.deck, (i + 1) / n), z = lerp(o.z0, o.z1, (i + 0.5) / n);
    b.color(BELOW.deck, 0.85 + (i % 2) * 0.1); b.boxAt(o.x * 2, 0.07, l / n + 0.05, 0, y - 0.05, z);
    b.color(BELOW.dark); b.quad([-o.x, y - 0.26, z - l / n / 2 + 0.03], [o.x, y - 0.26, z - l / n / 2 + 0.03], [o.x, y - 0.05, z - l / n / 2 + 0.03], [-o.x, y - 0.05, z - l / n / 2 + 0.03], [0, 0, -1]);
    // Side boards follow the slope, leaving the top half open to the room.
    b.color(BELOW.oak, 0.8 + (i % 3) * 0.08);
    for (const s of [1, -1]) b.boxAt(0.07, y - y0, l / n - 0.015, s * (o.x + 0.04), (y0 + y) / 2, z);
  }
  b.color(BELOW.oak, 0.85); b.boxAt(o.x * 2 + 0.16, y1 - y0, 0.07, 0, mid, o.z1 + 0.02);
  // Where there is no room above, the cabin wall, planked on both faces, with its door standing open.
  if (!D.house) {
    const wall = half(C.z, y1), dw = C.door, n1 = 5;
    for (const s of [1, -1]) {
      for (let i = 0; i < n1; i++) { const w = (wall - dw) / n1; b.color(BELOW.oak, 0.8 + ((i * 3) % 4) * 0.08); b.boxAt(w - 0.012, y1 - y0, 0.07, s * (dw + w * (i + 0.5)), mid, C.z); }
      b.color(BELOW.dark); b.boxAt(0.1, y1 - y0, 0.13, s * (dw + 0.03), mid, C.z);
    }
    b.color(D.paint.trim); b.boxAt(dw * 2 + 0.16, 0.09, 0.15, 0, y1 - 0.05, C.z);
    b.color(D.paint.band, 1.5); b.boxAt(0.05, y1 - y0 - 0.12, dw * 2 - 0.08, -(dw + 0.02), mid - 0.02, C.z - dw - 0.03);
    m.color(0xd9a13a); m.ball([-(dw - 0.05), mid, C.z - dw * 1.75], 0.04, 0.04, 0.04, 6, 4);
    captainsCabin(b, m, glow);
  }
  m.color(0x3b3126); m.bar([0, C.ceiling, cabZ], [0, cabY + 0.2, cabZ], 0.014, 0.014, 4, false); lantern(m, glow, 0, cabY - 0.55, cabZ);
  m.color(0x3b3126); m.bar([lampX, y1, lampZ], [lampX, lampY + 0.2, lampZ], 0.014, 0.014, 4, false);
  lantern(m, glow, lampX, lampY - 0.55, lampZ);
  b.light = undefined;
}

/** What her crew keep below: crates lashed down beside the stairs, a hammock slung along the side, and a spare black flag on the cabin wall. */
function stores(b: Builder): void {
  const y0 = D.hold.floor, C = D.cabin, r = rng(77), up = (y: number, x: number) => { const a = Math.max(0, 1 - Math.hypot(x - 1, y - 1) * 0.16); return a; };
  b.light = (x, y, z) => { const d = Math.hypot(x - 1, y - 1, z + 0.2), a = 1.5 / (1 + d * d * 0.32); return [0.5 + a * 1.2 + up(y, x) * 0.1, 0.46 + a * 0.95, 0.42 + a * 0.58]; };
  for (const s of STORES) {
    // Boarded boxes: a dark core, four slats a side, and corner posts.
    const n = Math.max(1, Math.round(s.high / s.size)), h = s.high / n;
    for (let i = 0; i < n; i++) {
      const w = s.size - i * 0.05, y = y0 + i * h, turn = (r() - 0.5) * 0.12;
      b.color(0x3d2a1a); b.boxAt(w - 0.05, h - 0.04, w - 0.05, s.x, y + h / 2, s.z, turn);
      b.color([0x8a6539, 0x75532f, 0x94703f][Math.floor(r() * 3)]);
      for (const t of [0.17, 0.5, 0.83]) b.boxAt(w, h * 0.27, w, s.x, y + h * t, s.z, turn);
      b.color(BELOW.dark); for (const g of [-1, 1]) for (const k of [-1, 1]) b.boxAt(0.07, h, 0.07, s.x + g * (w / 2 - 0.02), y + h / 2, s.z + k * (w / 2 - 0.02), turn);
    }
    b.color(ROPE); for (const k of [-0.14, 0.14]) b.path([[s.x - s.size / 2 - 0.02, y0 + 0.02, s.z + k], [s.x - s.size / 2 - 0.01, y0 + s.high + 0.01, s.z + k], [s.x + s.size / 2 + 0.01, y0 + s.high + 0.01, s.z + k], [s.x + s.size / 2 + 0.02, y0 + 0.02, s.z + k]], 0.014, 4);
  }
  // The hammock: a sagging strip of sailcloth with a blanket in it, on cords from the ribs.
  const x = -(holdHalfWidth(D, -0.7, y0 + 1.1) - 0.42), z0 = -1.55, z1 = 0.35, hang = (t: number): number => y0 + 1.5 - Math.sin(Math.PI * t) * 0.5, N = 9, wide = (t: number) => 0.06 + 0.3 * Math.pow(Math.sin(Math.PI * t), 0.6);
  for (let i = 0; i < N; i++) {
    const a = i / N, c = (i + 1) / N, za = lerp(z0, z1, a), zc = lerp(z0, z1, c), lip = (t: number) => hang(t) + wide(t) * 0.62;
    for (const [hex, drop, side] of [[0xb9a888, 0, 1], [i > 2 ? 0x6b1f1c : 0xc7b592, 0.03, 0.8]] as const) {
      b.color(hex, 0.9 + (i % 2) * 0.08);
      for (const s of [1, -1]) for (const face of drop ? [1] : [1, -1]) b.quad([x, hang(a) + drop, za], [x + s * wide(a) * side, lip(a) + drop * 0.5 - (1 - side) * 0.12, za], [x + s * wide(c) * side, lip(c) + drop * 0.5 - (1 - side) * 0.12, zc], [x, hang(c) + drop, zc], [-s * 0.5 * face, 0.86 * face, 0]);
    }
  }
  b.color(ROPE); for (const [z, e] of [[z0, -0.32], [z1, 0.32]]) for (const g of [-0.05, 0, 0.05]) b.bar([x + g, y0 + 1.5, z], [x, holdCeiling(D, z) - 0.08, z + e], 0.012, 0.012, 4, false);
  b.color(0xd8c9a4); b.ball([x, hang(0.14) + 0.12, lerp(z0, z1, 0.14)], 0.17, 0.08, 0.12, 8, 5);
  // Black cloth with a slash of red, nailed to the wall that shuts off the cabin.
  const wall = C.z + 0.055, fx = C.door + 0.62;
  b.color(0x1c1716); b.quad([fx - 0.4, y0 + 0.75, wall], [fx + 0.4, y0 + 0.7, wall], [fx + 0.42, y0 + 1.45, wall], [fx - 0.42, y0 + 1.45, wall], [0, 0, 1]);
  b.color(0x8c211b); for (const g of [0.5, -0.5]) b.bar([fx - 0.24, y0 + 1.08 + g * 0.4, wall + 0.012], [fx + 0.24, y0 + 1.08 - g * 0.4, wall + 0.012], 0.03, 0.03, 4);
  b.light = undefined;
}

/** Chart table, bunk, books and a rug, under a warm lamp. The table is where treasure maps will be read. */
function captainsCabin(b: Builder, m: Builder, glow: Builder): void {
  const R = captainsRoom(D), y = R.floor + (D.house ? 0.012 : 0), [t, k] = cabinFurniture(D);
  // Rug.
  const rz = lerp(R.z0, R.z1, 0.58), rw = 0.62, rl = 0.95;
  const mat = (w: number, l: number, up: number, hex: number) => { b.color(hex); b.quad([-w, y + up, rz - l], [w, y + up, rz - l], [w, y + up, rz + l], [-w, y + up, rz + l], [0, 1, 0]); };
  mat(rw, rl, 0.012, 0xd9a650); mat(rw - 0.07, rl - 0.07, 0.016, 0x8f2f2a); mat(rw - 0.2, rl - 0.22, 0.02, 0x24566e); mat(rw - 0.28, rl - 0.32, 0.024, 0x8f2f2a);
  // Chart table with a map held down by a candle, a compass and a mug.
  const top = y + t.h;
  b.color(0x8a5230); b.boxAt(t.w, 0.07, t.l, t.x, top - 0.035, t.z);
  b.color(BELOW.dark); for (const s of [1, -1]) { b.boxAt(0.42, t.h - 0.07, t.l - 0.1, t.x + s * (t.w / 2 - 0.25), y + (t.h - 0.07) / 2, t.z); m.color(0xd9a13a); for (const v of [0.3, 0.6]) m.ball([t.x + s * (t.w / 2 - 0.25), y + v, t.z + t.l / 2 - 0.03], 0.03, 0.03, 0.03, 6, 4); }
  const chart = (x0: number, z0: number, x1: number, z1: number, hex: number, up: number) => { b.color(hex); b.quad([t.x + x0, top + up, t.z + z0], [t.x + x1, top + up, t.z + z0], [t.x + x1, top + up, t.z + z1], [t.x + x0, top + up, t.z + z1], [0, 1, 0]); };
  chart(-0.46, -0.24, 0.4, 0.27, 0xf0dcae, 0.006); chart(-0.43, -0.21, 0.37, 0.24, 0xe2c78f, 0.009);
  // Islands, a dotted route and a cross to steer for.
  for (const [x, z, a, c] of [[-0.28, -0.08, 0.09, 0.05], [0.05, 0.1, 0.07, 0.06], [0.24, -0.1, 0.06, 0.05]]) { b.color(0x7d8a4a); b.disc([t.x + x, top + 0.012, t.z + z], [0, 1, 0], 0, a * 0.8, 9); b.color(0x5f6b38); b.disc([t.x + x + 0.02, top + 0.014, t.z + z], [0, 1, 0], 0, c * 0.6, 8); }
  for (let i = 0; i < 8; i++) { const q = i / 8; b.color(0x7a2a20); b.boxAt(0.022, 0.003, 0.01, t.x + lerp(-0.2, 0.2, q), top + 0.013, t.z + Math.sin(q * 3.1) * 0.13 - 0.06, 0, 0); }
  for (const g of [0.78, -0.78]) { b.color(0xb3261e); b.boxAt(0.085, 0.004, 0.016, t.x + 0.24, top + 0.017, t.z - 0.1, g, 0); }
  b.color(0xf3e6c8); b.bar([t.x + 0.56, top, t.z - 0.16], [t.x + 0.56, top + 0.13, t.z - 0.16], 0.03, 0.028, 8); glow.ball([t.x + 0.56, top + 0.165, t.z - 0.16], 0.014, 0.032, 0.014, 6, 5);
  m.color(0xd9a13a); m.bar([t.x + 0.56, top, t.z - 0.16], [t.x + 0.56, top + 0.012, t.z - 0.16], 0.075, 0.075, 10); m.bar([t.x - 0.58, top, t.z + 0.12], [t.x - 0.58, top + 0.035, t.z + 0.12], 0.07, 0.07, 12);
  b.color(0xf4ecd6); b.disc([t.x - 0.58, top + 0.037, t.z + 0.12], [0, 1, 0], 0, 0.055, 10);
  m.color(0x8d9298); m.bar([t.x - 0.57, top, t.z - 0.2], [t.x - 0.57, top + 0.11, t.z - 0.2], 0.045, 0.05, 9);
  // Bunk: boxed in, with a mattress, blanket and pillow.
  b.color(0x7d4826); b.boxAt(k.w, 0.36, k.l, k.x, y + 0.18, k.z);
  b.color(0xe6d8b8); b.boxAt(k.w - 0.08, 0.14, k.l - 0.08, k.x, y + 0.43, k.z, 0, 0.05);
  b.color(0x8f2f2a); b.boxAt(k.w - 0.02, 0.1, k.l * 0.62, k.x, y + 0.49, k.z + k.l * 0.17, 0, 0.04);
  b.color(0xf6ecd4); b.boxAt(k.w - 0.24, 0.12, 0.32, k.x, y + 0.54, k.z - k.l / 2 + 0.24, 0, 0.05);
  b.color(BELOW.dark); b.boxAt(k.w, 0.62, 0.07, k.x, y + 0.31, k.z - k.l / 2); b.boxAt(k.w, 0.5, 0.07, k.x, y + 0.25, k.z + k.l / 2);
  // Two shelves of books and bottles on the other wall.
  const sz = k.z, r = rng(9);
  for (const v of [1.0, 1.42]) {
    const x = -(roomHalfWidth(D, sz - (D.house ? 0.75 : 0), y + v) - 0.13);
    b.color(0x7d4826); b.boxAt(0.28, 0.05, 1.5, x, y + v, sz);
    for (let q = -0.66; q < 0.62;) {
      const w = 0.05 + r() * 0.05, tall = 0.17 + r() * 0.1;
      if (r() < 0.18) { b.color(0x2f6b52); b.spin([x, y + v + 0.025, sz + q + 0.05], [0, 1, 0], [[0, 0.045], [0.12, 0.045], [0.17, 0.018], [0.24, 0.018]], 7); q += 0.12; continue; }
      b.color([0x8f2f2a, 0x24566e, 0x6b5a2e, 0x55713a, 0xb98a3c][Math.floor(r() * 5)]); b.boxAt(0.18, tall, w, x, y + v + 0.025 + tall / 2, sz + q + w / 2, 0, 0.008); q += w + 0.008;
    }
  }
}

function rails(b: Builder): void {
  const y = D.quarterdeck, z = D.quarterZ + 0.06, h = D.rail;
  for (const [x0, x1] of D.frontRails) {
    b.color(CAP); b.boxAt(x1 - x0 + 0.1, 0.11, 0.2, (x0 + x1) / 2, y + h, z);
    for (let x = x0 + 0.15; x < x1 - 0.1; x += 0.3) baluster(b, x, y, z, h - 0.05);
    for (const x of [x0, x1]) {
      if (Math.abs(x) > hullHalfWidth(z) - 0.4) continue; // This end meets the ship's side.
      b.color(OAK_DARK); b.boxAt(0.18 * D.fit, h + 0.25, 0.18 * D.fit, x, y + h / 2 + 0.1, z);
      b.color(D.paint.trim); b.ball([x, y + h + 0.3, z], 0.11 * D.fit, 0.11 * D.fit, 0.11 * D.fit, 8, 5);
    }
  }
}
function wheelStand(b: Builder): void {
  const y = D.quarterdeck, z = D.helmZ + 0.2;
  b.color(OAK_DARK);
  for (const s of [1, -1]) b.boxAt(0.12, 1.0, 0.2, s * 0.2, y + 0.5, z);
  b.boxAt(0.62, 0.12, 0.42, 0, y + 0.06, z);
  b.color(OAK); b.boxAt(0.6, 0.12, 0.3, 0, y + 1.02, z);
  b.color(GOLD); b.spin([0, y + 1.08, z], [0, 1, 0], [[0, 0.09], [0.03, 0.085], [0.06, 0.04], [0.06, 0]], 10);
}
/** Turned post for the compass, tied to the wheel's stand by a rail. */
function compassPost(b: Builder): void {
  const y = D.quarterdeck, x = HELM_COMPASS.x, z = D.helmZ + 0.026, h = HELM_COMPASS.y;
  b.color(OAK_DARK); b.boxAt(0.27, 0.09, 0.27, x, y + 0.045, z); b.boxAt(-x - 0.2, 0.07, 0.09, (x - 0.2) / 2, y + 0.62, z + 0.1);
  b.color(OAK); b.spin([x, y + 0.09, z], [0, 1, 0], [[0, 0.09], [0.06, 0.1], [0.1, 0.06], [0.2, 0.05], [0.42, 0.075], [0.6, 0.055], [0.67, 0.05], [0.71, 0.085], [0.78, 0.085]], 10);
  b.color(GOLD); b.spin([x, y + 0.26, z], [0, 1, 0], [[0, 0.055], [0.01, 0.065], [0.035, 0.065], [0.045, 0.058]], 10);
  b.color(OAK_DARK); b.boxAt(0.24, 0.07, 0.24, x, y + h - 0.075 + 0.035, z, HELM_COMPASS.turn);
}
const baluster = (b: Builder, x: number, y: number, z: number, h: number) => {
  b.color(0x6f5439);
  b.spin([x, y, z], [0, 1, 0], [[0, 0.05], [h * 0.25, 0.035], [h * 0.5, 0.065], [h * 0.75, 0.035], [h, 0.05]], 6);
};

/** Boards side by side across the ship, with no light between them. */
function boards(b: Builder, x0: number, x1: number, y0: number, y1: number, z: number, thick: number): void {
  const n = Math.max(1, Math.round((x1 - x0) / 0.36)), w = (x1 - x0) / n;
  b.color(0x120c08); b.boxAt(x1 - x0, y1 - y0, thick * 0.6, (x0 + x1) / 2, (y0 + y1) / 2, z);
  for (let i = 0; i < n; i++) { b.color(D.paint.band, 0.9 + ((i * 3) % 4) * 0.07); b.boxAt(w - 0.014, y1 - y0, thick, x0 + w * (i + 0.5), (y0 + y1) / 2, z); }
}

/** The front of the room under the quarterdeck, its doorway standing open. */
function cabin(b: Builder, glow: Builder): void {
  const z = D.quarterZ - 0.07, w = hullHalfWidth(z) - 0.17, y0 = D.deck, y1 = D.quarterdeck - 0.05, d = HOUSE_DOOR, head = y0 + 1.98;
  boards(b, -w, -d, y0, y1, z, 0.12); boards(b, d, w, y0, y1, z, 0.12); boards(b, -d, d, head, y1, z, 0.12);
  b.color(OAK_DARK); for (const s of [1, -1]) b.boxAt(0.12, head - y0, 0.2, s * (d + 0.05), (y0 + head) / 2, z);
  b.color(D.paint.trim); b.boxAt(d * 2 + 0.34, 0.12, 0.22, 0, head + 0.05, z);
  // A small lit pane each side of the door.
  const px = (d + 0.12 + D.stairs.x[0][0]) / 2, pw = Math.min(0.5, D.stairs.x[0][0] - d - 0.24);
  for (const s of [1, -1]) { b.color(D.paint.trim); b.boxAt(pw + 0.1, 0.6, 0.18, s * px, y0 + 1.42, z); glow.color(0xffc46a).boxAt(pw, 0.5, 0.2, s * px, y0 + 1.42, z); b.color(OAK_DARK); b.boxAt(0.03, 0.5, 0.215, s * px, y0 + 1.42, z); b.boxAt(pw, 0.03, 0.215, s * px, y0 + 1.42, z); }
}

/** The captain's room under the quarterdeck: boarded, beamed and lit like the hold, with windows astern. */
function house(b: Builder, m: Builder, glow: Builder): void {
  const R = captainsRoom(D), { floor: y0, z0, ceiling: y1 } = R, z1 = R.z1 - 0.13, lampZ = lerp(z0, z1, 0.5), lampY = y1 - 0.42, r = rng(51);
  const half = (z: number) => roomHalfWidth(D, z, y0 + 1) - 0.01;
  b.light = (x, y, z) => { const d = Math.hypot(x, y - lampY, z - lampZ), a = 1.5 / (1 + d * d * 0.22); return [0.44 + a * 1.15, 0.42 + a * 0.92, 0.4 + a * 0.58]; };
  const n = Math.round((z1 - z0) / 0.6);
  for (let i = 0; i < n; i++) {
    const a = lerp(z0, z1, i / n), c = lerp(z0, z1, (i + 1) / n);
    for (const s of [1, -1]) for (let k = 0; k < 6; k++) {
      const u = lerp(y0, y1, k / 6), v = lerp(y0, y1, (k + 1) / 6);
      b.color(k < 2 ? 0x7d4a2c : D.paint.band, (k < 2 ? 0.85 : 1.4) + r() * 0.25);
      b.quad([s * half(a), u, a], [s * half(c), u, c], [s * half(c), v, c], [s * half(a), v, a], [-s, 0, 0], undefined, [0.75, 0.75, 1.05, 1.05]);
    }
    b.color(0x1a100a); b.quad([-half(a), y0 + 0.002, a], [half(a), y0 + 0.002, a], [half(c), y0 + 0.002, c], [-half(c), y0 + 0.002, c], [0, 1, 0]);
    for (let k = 0; k < 14; k++) {
      const t0 = (k / 14) * 2 - 1 + 0.004, t1 = ((k + 1) / 14) * 2 - 1 - 0.004;
      b.color(BELOW.deck, 0.72 + ((k * 7 + Math.floor((i + k) / 3) * 5) % 5) * 0.06);
      b.quad([t0 * half(a), y0 + 0.012, a], [t1 * half(a), y0 + 0.012, a], [t1 * half(c), y0 + 0.012, c], [t0 * half(c), y0 + 0.012, c], [0, 1, 0]);
    }
    b.color(BELOW.oak, 0.8 + (i % 3) * 0.08); b.quad([-half(a), y1, a], [half(a), y1, a], [half(c), y1, c], [-half(c), y1, c], [0, -1, 0]);
    if (i % 2) { b.color(BELOW.dark); b.boxAt(half(a) * 2, 0.12, 0.15, 0, y1 - 0.05, a); }
  }
  // Astern, with the windows, and the back of the front wall.
  for (let k = 0; k < 6; k++) { const u = lerp(y0, y1, k / 6), v = lerp(y0, y1, (k + 1) / 6), w = half(z0); b.color(k < 2 ? 0x7d4a2c : D.paint.band, 1.2); b.quad([-w, u, z0], [w, u, z0], [w, v, z0], [-w, v, z0], [0, 0, 1]); }
  for (const x of sternPanes()) pane(b, glow, x, z0 + 0.02);
  m.color(0x3b3126); m.bar([0, y1, lampZ], [0, lampY + 0.2, lampZ], 0.014, 0.014, 4, false); lantern(m, glow, 0, lampY - 0.4, lampZ);
  captainsCabin(b, m, glow);
  b.light = undefined;
}
/** The windows in her stern: where across, and one of them. */
const sternPanes = (): number[] => { const w = hullHalfWidth(D.stern + 0.3); return [-0.6 * w, -0.21 * w, 0.21 * w, 0.6 * w]; };
function pane(b: Builder, glow: Builder, x: number, z: number): void {
  const w = 0.24 * hullHalfWidth(D.stern + 0.3), h = 0.8, y = D.deck + 1.18;
  b.color(D.paint.trim); b.boxAt(w + 0.14, h + 0.14, 0.09, x, y, z);
  glow.color(0xffc46a).boxAt(w, h, 0.11, x, y, z);
  b.color(OAK_DARK); b.boxAt(0.04, h, 0.13, x, y, z); for (const v of [-0.17, 0.17]) b.boxAt(w, 0.04, 0.13, x, y + v * h, z);
}

/** Solid steps from the deck right up to the quarterdeck, closed below and running out to the ship's side, so there is no gap to slip through. */
function stairs(b: Builder): void {
  const { z0, z1, x: runs } = D.stairs, rise = D.quarterdeck - D.deck, n = Math.round(rise / 0.24), go = (z1 - z0) / n;
  for (const [x0, x1] of runs) {
    const s = x0 + x1 > 0 ? 1 : -1, open = Math.min(Math.abs(x0), Math.abs(x1)), out = (z: number) => hullHalfWidth(z) - 0.17;
    for (let i = 0; i < n; i++) {
      const front = z1 - i * go, back = front - go, y = lerp(D.deck, D.quarterdeck, (i + 1) / n), was = y - rise / n, lip = front + 0.04;
      b.color(DECK, 0.92 + (i % 2) * 0.1);
      b.quad([s * open, y, lip], [s * out(lip), y, lip], [s * out(back), y, back], [s * open, y, back], [0, 1, 0]);
      b.quad([s * open, y, lip], [s * out(lip), y, lip], [s * out(lip), y - 0.06, lip], [s * open, y - 0.06, lip], [0, 0, 1]);
      b.color(OAK_DARK, 0.9); b.quad([s * open, was, front], [s * out(front), was, front], [s * out(front), y - 0.05, front], [s * open, y - 0.05, front], [0, 0, 1], undefined, [0.8, 0.8, 0.6, 0.6]);
      // The side facing the middle of the ship, boarded to the deck.
      b.color(D.paint.band, 0.95 + (i % 3) * 0.06); b.quad([s * open, D.deck, front], [s * open, D.deck, back], [s * open, y - 0.01, back], [s * open, y - 0.01, front], [-s, 0, 0], undefined, [0.7, 0.7, 1.05, 1.05]);
    }
    const slope = new THREE.Matrix4().makeRotationX(Math.atan2(rise, z1 - z0)).setPosition(s * (open - 0.02), (D.deck + D.quarterdeck) / 2 + 0.02, (z0 + z1) / 2);
    b.color(OAK_DARK); b.box(0.09, 0.26, Math.hypot(rise, z1 - z0) + 0.02, slope);
    // A handrail down the open side. The ship's own side guards the other.
    const e = s * (open + 0.04), h = D.rail - 0.06, foot = z1 - 0.06, top = z0 + 0.1;
    b.color(OAK_DARK); b.boxAt(0.12 * D.fit, h + 0.22, 0.12 * D.fit, e, D.deck + h / 2 + 0.1, foot);
    b.color(D.paint.trim); b.ball([e, D.deck + h + 0.26, foot], 0.09 * D.fit, 0.09 * D.fit, 0.09 * D.fit, 8, 5);
    b.color(CAP); b.bar([e, D.deck + h + 0.1, foot], [e, D.quarterdeck + h + 0.02, top], 0.05, 0.05, 7);
    for (const t of rise > 1 ? [0.2, 0.4, 0.6, 0.8] : [0.33, 0.66]) { const y = lerp(D.deck, D.quarterdeck, t); baluster(b, e, y, lerp(foot, top, t), h + 0.06); }
  }
  if (D.house) return;
  // Small ships have no room there: close the step up with boards.
  const z = D.quarterZ, w = hullHalfWidth(z) - 0.17;
  boards(b, -w, w, D.deck, D.quarterdeck - 0.02, z - 0.03, 0.08);
}

function mast(b: Builder, m: Builder): void {
  const M = D.mast, N = D.nest, y = D.deck, thin = 0.13, head = R.masts[0].top;
  // Taper: full width at the deck, slimmer where you stand in the nest.
  const rad = (h: number) => lerp(M.r, thin, clamp((h - y) / (N.y - y), 0, 1));
  b.color(PINE);
  b.bar([0, y, M.z], [0, N.y, M.z], M.r, thin, 14); b.bar([0, N.y, M.z], [0, head, M.z], thin, 0.06, 8);
  // The flag's own staff, tall enough that the cloth clears the lookout's head, with a gilt ball on it.
  const tip = head + 2.8 * D.fit + 0.2;
  b.bar([0, head - 0.5, M.z - 0.06], [0, tip, M.z - 0.06], 0.045, 0.035, 8);
  m.color(GOLD); m.spin([0, tip - 0.02, M.z - 0.06], [0, 1, 0], [[0, 0.03], [0.04, 0.09], [0.1, 0.11], [0.16, 0.08], [0.2, 0.01]], 8);
  m.color(0x35353a); for (const t of [0.06, 0.2, 0.38, 0.58, 0.78]) { const h = lerp(y, N.y, t); m.bar([0, h, M.z], [0, h + 0.14, M.z], rad(h) + 0.025, rad(h) + 0.025, 14); }
  b.color(OAK_DARK); b.spin([0, y, M.z], [0, 1, 0], [[0, M.r + 0.28], [0.2, M.r + 0.26], [0.28, M.r + 0.06]], 10);
  // Sail winch: a frame square to the mast, its rope running straight up to the yard.
  const w0 = D.stations[1].prop, wz = w0.z;
  b.color(OAK_DARK);
  for (const s of [1, -1]) { b.boxAt(0.11, 0.98, 0.2, s * 0.27, y + 0.49, wz); b.boxAt(0.13, 0.1, 0.46, s * 0.27, y + 0.05, wz); }
  b.color(OAK); b.boxAt(0.7, 0.09, 0.24, 0, y + 1.0, wz);
  m.color(0x35353a); for (const s of [1, -1]) m.boxAt(0.13, 0.12, 0.22, s * 0.27, y + 0.72, wz);
  b.color(ROPE); b.bar([0, y + 0.8, wz + 0.1], [0, D.sail.yard - 0.1, M.z - rad(D.sail.yard) - 0.03], 0.022, 0.022, 5, false);
  // Ladder up the right-hand side of the mast, through a gap in the lookout's floor.
  const L = MAST_LADDER, at = (h: number, side: number, out: number): V => [L.x * (rad(h) + out) - L.z * side, h, M.z + L.z * (rad(h) + out) + L.x * side];
  b.color(OAK_DARK); for (const s of [1, -1]) b.path([at(y + 0.05, s * 0.2, 0.13), at(N.y, s * 0.2, 0.13), at(N.y + 0.75, s * 0.2, 0.13)], 0.032, 6);
  for (let h = y + 0.35; h < N.y + 0.7; h += 0.33) {
    b.color(PINE, 0.95); b.bar(at(h, -0.22, 0.13), at(h, 0.22, 0.13), 0.026, 0.026, 6);
    if (Math.round((h - y) / 0.33) % 5 === 0) { b.color(OAK_DARK); for (const s of [1, -1]) b.bar(at(h, s * 0.16, 0.13), at(h, s * 0.05, -0.05), 0.025, 0.025, 4, false); }
  }
  // The crow's nest.
  const planks = 16, gap = (a: number) => Math.cos(a) * L.x + Math.sin(a) * L.z > 0.88; // Room for the ladder.
  for (let i = 0; i < planks; i++) {
    const a = (i / planks) * 6.2832, c = ((i + 1) / planks) * 6.2832, from = gap((a + c) / 2) ? 0.78 : 0.12;
    const rim = (g: number, r: number, h: number): V => [Math.cos(g) * r, h, M.z + Math.sin(g) * r];
    for (const [h, n] of [[N.y, 1], [N.y - 0.09, -1]]) { b.color(n > 0 ? DECK : OAK_DARK, 0.85 + (i % 3) * 0.1); b.quad(rim(a, from, h), rim(a, N.r, h), rim(c, N.r, h), rim(c, from, h), [0, n, 0]); }
    b.color(OAK_DARK); b.quad(rim(a, N.r, N.y), rim(c, N.r, N.y), rim(c, N.r, N.y - 0.12), rim(a, N.r, N.y - 0.12), [Math.cos(a), 0, Math.sin(a)]);
    b.color(OAK_DARK); b.bar(rim(a, N.r - 0.03, N.y), rim(a, N.r + 0.03, N.y + N.rail), 0.035, 0.03, 5);
    if (i % 4 === 0) b.bar(rim(a, N.r - 0.1, N.y - 0.1), rim(a, 0.14, N.y - 0.75), 0.05, 0.05, 5);
  }
  for (const [h, t] of [[N.rail, 0.055], [N.rail * 0.5, 0.03]]) { b.color(RED); b.path(Array.from({ length: 25 }, (_, i): V => [Math.cos(i / 24 * 6.2832) * (N.r + 0.02), N.y + h, M.z + Math.sin(i / 24 * 6.2832) * (N.r + 0.02)]), t, 6); }
}
/** The second mast: a tapered pole in its iron bands, with a small platform where its topmast begins. */
function foreMast(b: Builder, m: Builder, F: Pole): void {
  const { y, stand = F.top } = F, rad = (h: number) => lerp(F.r, 0.07, clamp((h - y) / (F.top - y), 0, 1));
  b.color(PINE); b.bar([0, y, F.z], [0, F.top, F.z], F.r, 0.07, 10);
  b.color(OAK_DARK); b.spin([0, y, F.z], [0, 1, 0], [[0, F.r + 0.2], [0.18, F.r + 0.18], [0.25, F.r + 0.05]], 8);
  if (stand < F.top) { b.spin([0, stand, F.z], [0, 1, 0], [[-0.5, 0.2], [0, 0.95 * D.fit], [0.08, 0.95 * D.fit], [0.08, 0]], 10); }
  m.color(0x35353a); for (const t of [0.08, 0.3, 0.55, 0.8]) { const h = lerp(y, F.top, t); m.bar([0, h, F.z], [0, h + 0.12, F.z], rad(h) + 0.022, rad(h) + 0.022, 10); }
}
/** The gaff and boom of the sail behind the mast. They stay amidships, clear of heads. */
function gaffSpars(b: Builder): void {
  if (!R.gaff) return;
  const { tack, clew, throat, peak } = R.gaff, f = D.fit, past = (a: V, c: V, t: number): V => [0, lerp(a[1], c[1], t), lerp(a[2], c[2], t)];
  b.color(PINE, 0.7);
  b.bar(past(tack, clew, -0.03).map((v, i) => (i === 1 ? v - 0.1 * f : v)) as unknown as V, past(tack, clew, 1.08).map((v, i) => (i === 1 ? v - 0.1 * f : v)) as unknown as V, 0.11 * f, 0.08 * f, 7);
  b.bar(past(throat, peak, -0.04), past(throat, peak, 1.08), 0.1 * f, 0.06 * f, 7);
}
/** Where along her side there is room to make shrouds fast: aft of a mast, and clear of guns, ladders and whoever stands at them. */
function chains(z: number, wide: number): number {
  const taken = [...D.cannonZ.map((c) => [c - 0.62 * D.fit, c + 0.62 * D.fit]), [D.ladderZ - 0.6, D.ladderZ + 0.6]];
  for (let top = z - 0.15; top - wide > D.stern + 1; top -= 0.1) if (!taken.some(([a, c]) => top > a && top - wide < c)) return top;
  return z - 0.15;
}
/** Everything made of rope: shrouds and ratlines, stays, and the lines that swing and hoist the yards. All of it is hidden from whoever aims a gun. */
function rigging(): Ropes {
  const o = new Ropes(), f = D.fit, N = D.nest, thick = 0.02 * f;
  const rail = (s: number, z: number, out = 0.1): V => [s * (hullHalfWidth(z) + out), sheer(z) + 0.04, z];
  R.masts.forEach((m, k) => {
    const n = D.fit > 0.9 ? 5 : 4, wide = (n - 1) * 0.42 * f, z0 = chains(m.z, wide), hold = k ? m.stand! - 0.3 : N.y - 0.75, z = m.z, high = m.yards[1], last = m.yards[m.yards.length - 1];
    for (const s of [1, -1]) {
      o.shrouds(Array.from({ length: n }, (_, i) => rail(s, z0 - i * 0.42 * f)), [s * 0.16, hold, z], thick, 0.45);
      // From the platform up to the head of the topmast.
      const rim = k ? 0.9 * f : N.r * 0.8, floor = k ? m.stand! + 0.08 : N.y;
      if (high) o.shrouds([0, 0.35, 0.7].map((a): V => [s * rim, floor, z - a * f - 0.1]), [s * 0.08, high.yard - 0.2, z], thick * 0.75, 0.5);
      // Down to her quarters from the very top.
      const q = D.stern + 0.5 + k * 1.2;
      o.line(rail(s, q, -0.1), [0, m.top - 0.3, z], thick * 0.7);
      m.yards.forEach((y, i) => {
        const F = z + (i ? 0.13 : m.r) + 0.06, arm: V = [s * (y.half - 0.1), y.yard, F], up = m.yards[i + 1]?.yard ?? m.top - 0.15, a = { swing: 1 };
        o.line(arm, [0, Math.min(up - 0.2, y.yard + y.half * 0.62), z], thick * 0.55, TARRED, z, a, a);
        // Braces lead aft from the ends of the yard, the sheets of a sail to the yard below it.
        const brace: V = i ? [0, y.yard - 1.6, k ? D.mast.z + 0.2 : D.stern + 0.6] : k ? [s * 0.2, y.yard + 0.6, D.mast.z + 0.2] : rail(s, D.stern + 1.4);
        if (i < 2 && !(i && !k)) o.line(arm, brace, thick * 0.5, HEMP, z, a);
        o.line([arm[0], arm[1], arm[2]], [arm[0], arm[1] - 0.26 * f, arm[2]], 0.055 * f, BLOCK, z, a, a);
        const clew: V = [s * y.wide, y.clew, F + 0.04], lift = y.yard - 0.3 - y.clew;
        o.line(clew, [s * y.half * 0.9, y.yard - 0.1, F + 0.02], thick * 0.4, HEMP, z, { swing: 1, lift }, a);
        if (!i) o.line(clew, rail(s, Math.max(D.stern + 2, z - 2.6 * f - (k ? 1 : 0)), -0.05), thick * 0.65, HEMP, z, { swing: 1, lift });
      });
    }
    if (k) o.slack([0, last.yard + 0.5, z], [0, R.masts[0].top - 1.2, D.mast.z], 0.5, thick * 0.6, TARRED);
  });
  for (const s of R.stays) { o.line(s.from, s.to, thick * 0.9); if (s.clew) for (const side of [1, -1]) { const z = Math.min(D.bow - 3 * f, s.clew[2] - 1.2); o.line(s.clew, rail(side, z, -0.05), thick * 0.55, HEMP, 0, { loose: true }); } }
  // From the bowsprit down to the stem, and its guys to either bow.
  const B = D.bow, mid: V = [0, lerp(sheer(B - 0.1), R.tip[1], 0.92), lerp(B, R.tip[2], 0.92)];
  o.line(mid, [0, 0.6, D.bow - 0.35 * f], thick * 1.1);
  for (const s of [1, -1]) o.line(mid, rail(s, B - 2.2 * f, 0), thick * 0.8);
  if (R.gaff) { const { peak, clew } = R.gaff; o.line(peak, [0, D.nest.y - 0.3, D.mast.z], thick * 0.7); o.line(clew, [0, D.quarterdeck + D.rail, D.stern + 0.3], thick * 0.7, HEMP); }
  return o;
}

/** A post by the rail with a brass quadrant on it, for the anchor's lever. */
function anchorPost(b: Builder, m: Builder): void {
  const x = -(hullHalfWidth(D.anchorZ) - 0.42), y = deckY(D.anchorZ), z = D.anchorZ;
  b.color(OAK_DARK); b.boxAt(0.2, 0.66, 0.24, x, y + 0.33, z); b.boxAt(0.28, 0.07, 0.34, x, y + 0.035, z);
  m.color(GOLD); for (const s of [1, -1]) m.path(Array.from({ length: 9 }, (_, i): V => { const a = lerp(-0.8, 0.8, i / 8); return [x + s * 0.07, y + 0.72 + Math.cos(a) * 0.2, z + Math.sin(a) * 0.2]; }), 0.018, 5);
}
function ladders(b: Builder): void {
  for (const l of D.ladders) {
    const lip = sheer(l.z) + 0.12;
    for (let y = -1.1; y < lip - 0.2; y += 0.36) { b.color(PINE); b.boxAt(0.16, 0.08, 0.72, l.side * (sideAt(l.z, y) + 0.13), y, l.z); }
    b.color(ROPE);
    for (const s of [0.4, -0.4]) b.path(Array.from({ length: 8 }, (_, i): V => { const y = lerp(lip, -1.3, i / 7); return [l.side * (sideAt(l.z, y) + 0.2), y, l.z + s]; }), 0.035, 5);
  }
}

/** The fixed parts of one gun: its port, framed on both sides of the planking, and the lid dropped open below. */
function gunport(b: Builder, m: Builder, c: CannonSpot): void {
  if (c.kind === 'mortar') return;
  const { z, side } = c, f = D.fit, hy = c.y + 0.68 * f, wall = sideAt(z, hy), inner = c.wall - (c.y < D.deck ? 0.17 : 0.22);
  const frame = (X: number, w: number, h: number, thick: number, color: number) => {
    b.color(0x0d0907); b.boxAt(0.05, h, w, side * X, hy, z, 0, 0);
    b.color(color); for (const s of [1, -1]) { b.boxAt(thick, h + 0.12 * f, 0.08 * f, side * X, hy, z + s * w / 2); b.boxAt(thick, 0.08 * f, w + 0.12 * f, side * X, hy + s * h / 2, z); }
  };
  frame(inner, 0.6 * f, 0.5 * f, 0.09, OAK_DARK);
  frame(wall + 0.05, 0.62 * f, 0.5 * f, 0.12, D.paint.trim);
  const ly = hy - 0.56 * f, lx = sideAt(z, ly) + 0.09;
  b.color(RED); b.boxAt(0.06, 0.46 * f, 0.6 * f, side * lx, ly, z);
  m.color(0x2e3238); for (const s of [1, -1]) m.boxAt(0.05, 0.4 * f, 0.05, side * (lx + 0.03), ly + 0.05, z + s * 0.18 * f);
}

/** Two stepped cheeks, axles and small iron-shod wheels, with the breeching rope looped along it. Points along +x from its own middle. */
function carriageParts(b: Builder): void {
  const f = D.fit;
  b.color(0x55291f);
  for (const s of [1, -1]) {
    b.boxAt(1.2 * f, 0.24 * f, 0.1 * f, 0, 0.32 * f, s * 0.24 * f, 0, 0);
    b.boxAt(0.78 * f, 0.2 * f, 0.1 * f, 0.2 * f, 0.52 * f, s * 0.24 * f, 0, 0);
  }
  b.color(OAK_DARK); b.boxAt(1.1 * f, 0.08 * f, 0.4 * f, 0, 0.26 * f, 0, 0, 0);
  for (const o of [0.42, -0.42]) for (const s of [1, -1]) { b.color(0x3c3c42); b.bar([o * f, 0.17 * f, s * 0.3 * f], [o * f, 0.17 * f, s * 0.41 * f], 0.185 * f, 0.185 * f, 9); }
  b.color(ROPE);
  for (const s of [1, -1]) b.path([[-0.72 * f, 0.6 * f, 0], [-0.62 * f, 0.4 * f, s * 0.34 * f], [-0.1 * f, 0.3 * f, s * 0.4 * f], [0.55 * f, 0.44 * f, s * 0.33 * f]], 0.03 * f, 3);
}
/** The barrel, along +x with its trunnions at the origin, long enough to reach out through the ship's side. */
function barrelParts(m: Builder): void {
  const f = D.fit, k = (gunBack(D) / f + 0.5 + 0.6) / 1.52, X = -0.6 * f;
  m.color(0x2e3238);
  m.ball([X - 0.1 * f, 0, 0], 0.075 * f, 0.075 * f, 0.075 * f, 6, 4);
  const shape: [number, number][] = [[-0.06, 0.05], [0, 0.17], [0.08, 0.2], [0.5, 0.18], [0.54, 0.2], [0.62, 0.2], [0.66, 0.165], [1.25 * k, 0.13], [1.33 * k, 0.13], [1.4 * k, 0.18], [1.52 * k, 0.16], [1.52 * k, 0.085], [1.3 * k, 0.07]];
  m.spin([X, 0, 0], [1, 0, 0], shape.map(([h, r]): [number, number] => [h * f, r * f]), 11, [1, 1, 1, 1.5, 1.5, 1.5, 1, 1, 1.5, 1.5, 1.2, 0.2]);
  m.bar([0, -0.02 * f, -0.3 * f], [0, -0.02 * f, 0.3 * f], 0.06 * f, 0.06 * f, 8);
}
/** A squat pot of a gun between two cheeks, on a round bed that turns. It points along +x. */
function mortarParts(b: Builder, m: Builder): void {
  b.color(OAK_DARK); b.bar([0, 0, 0], [0, 0.14, 0], 0.62, 0.62, 18); b.color(0x55291f); b.bar([0, 0.14, 0], [0, 0.22, 0], 0.54, 0.54, 18);
  for (const s of [1, -1]) { b.color(0x55291f); b.boxAt(0.72, 0.36, 0.13, 0, 0.4, s * 0.36); b.boxAt(0.36, 0.2, 0.13, 0, 0.64, s * 0.36); }
  m.color(0x2e3238);
  m.spin([-0.3, 0, 0], [1, 0, 0], [[-0.06, 0.08], [0, 0.22], [0.1, 0.27], [0.42, 0.27], [0.46, 0.3], [0.54, 0.3], [0.58, 0.27], [0.86, 0.27], [0.9, 0.33], [1, 0.33], [1, 0.21], [0.6, 0.19]], 18, [1, 1, 1, 1, 1.5, 1.5, 1, 1, 1.5, 1.4, 0.5, 0.15]);
  m.bar([0, 0, -0.44], [0, 0, 0.44], 0.075, 0.075, 9);
}
/** From the ship's side in to the middle of a gun. */
const gunBack = (d: ShipDef): number => d.cannons[0].wall - Math.abs(d.cannons[0].x);

export function lantern(m: Builder, glow: Builder, x: number, y: number, z: number): void {
  m.color(0x3b3126);
  m.bar([x, y - 0.1, z], [x, y + 0.12, z], 0.05, 0.05, 6);
  m.spin([x, y + 0.12, z], [0, 1, 0], [[0, 0.02], [0.01, 0.17], [0.06, 0.17]], 6);
  m.spin([x, y + 0.55, z], [0, 1, 0], [[0, 0.19], [0.05, 0.17], [0.17, 0.05], [0.25, 0.03]], 6);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; m.bar([x + Math.cos(a) * 0.15, y + 0.17, z + Math.sin(a) * 0.15], [x + Math.cos(a) * 0.15, y + 0.56, z + Math.sin(a) * 0.15], 0.014, 0.014, 4, false); }
  glow.color(0xffc46a).bar([x, y + 0.19, z], [x, y + 0.54, z], 0.115, 0.115, 8);
}

export function wheelParts(b: Builder): void {
  const n = 8, r = 0.62;
  const ring = (rad: number, thick: number, seg = 24) => b.path(Array.from({ length: seg + 1 }, (_, i): V => [Math.cos(i / seg * 6.2832) * rad, Math.sin(i / seg * 6.2832) * rad, 0]), thick, 6);
  b.color(0x8a4b25); ring(r, 0.05);
  b.color(GOLD); ring(r - 0.075, 0.018);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    b.color(i === 2 ? RED : 0xb9763f); // One painted spoke marks straight ahead.
    b.bar([c * 0.1, s * 0.1, 0], [c * r, s * r, 0], 0.032, 0.026, 6);
    b.bar([c * (r + 0.03), s * (r + 0.03), 0], [c * (r + 0.12), s * (r + 0.12), 0], 0.024, 0.042, 6);
    b.bar([c * (r + 0.12), s * (r + 0.12), 0], [c * (r + 0.25), s * (r + 0.25), 0], 0.042, 0.024, 6);
  }
  b.color(GOLD); b.bar([0, 0, -0.07], [0, 0, 0.09], 0.12, 0.12, 12);
  // Axle back to the stand (turning with the wheel does not show).
  b.color(OAK_DARK); b.bar([0, 0, 0.05], [0, 0, 0.4], 0.06, 0.06, 8);
}
/** Drum with the sail's rope wound on it, and a spoked hand wheel at each end. Turns about x. */
function winchParts(b: Builder): void {
  b.color(OAK_DARK); b.bar([-0.42, 0, 0], [0.42, 0, 0], 0.035, 0.035, 8);
  b.color(OAK); b.bar([-0.2, 0, 0], [0.2, 0, 0], 0.075, 0.075, 12);
  b.color(ROPE); for (let i = 0; i < 9; i++) b.spin([-0.18 + i * 0.04, 0, 0], [1, 0, 0], [[0, 0.09], [0.012, 0.112], [0.028, 0.112], [0.04, 0.09]], 14);
  for (const s of [1, -1]) {
    const x = s * 0.4, r = 0.25;
    b.color(0x8a4b25); b.path(Array.from({ length: 21 }, (_, i): V => [x, Math.cos(i / 20 * 6.2832) * r, Math.sin(i / 20 * 6.2832) * r]), 0.028, 7);
    b.color(GOLD); b.bar([x - 0.035, 0, 0], [x + 0.035, 0, 0], 0.06, 0.06, 10);
    for (let i = 0; i < 6; i++) {
      const c = Math.cos(i / 6 * 6.2832), q = Math.sin(i / 6 * 6.2832);
      b.color(i ? 0xb9763f : RED); b.bar([x, c * 0.05, q * 0.05], [x, c * r, q * r], 0.018, 0.018, 6); b.bar([x, c * (r + 0.02), q * (r + 0.02)], [x, c * (r + 0.13), q * (r + 0.13)], 0.018, 0.026, 6);
    }
  }
}
/** Swings the yard left and right: it leans the way you push it. */
function leverParts(b: Builder): void {
  b.color(GOLD); b.bar([0, 0, -0.07], [0, 0, 0.07], 0.06, 0.06, 12);
  b.color(0x4a4d53); b.bar([0, 0, 0], [0, 0.33, 0], 0.024, 0.02, 8);
  b.color(RED); b.bar([0, 0.3, 0], [0, 0.42, 0], 0.03, 0.034, 9); b.color(GOLD); b.ball([0, 0.44, 0], 0.04, 0.04, 0.04, 9, 6);
}
function anchorParts(b: Builder): void {
  b.color(0x33363c);
  b.bar([0, 0, 0], [0, 1.5, 0], 0.08, 0.06, 8);
  for (const s of [1, -1]) {
    b.bar([0, 0, 0], [0, 0.14, s * 0.35], 0.08, 0.07, 8); b.bar([0, 0.14, s * 0.35], [0, 0.48, s * 0.6], 0.07, 0.03, 8);
    b.boxAt(0.2, 0.22, 0.1, 0, 0.38, s * 0.53);
  }
  b.path(Array.from({ length: 11 }, (_, i): V => [0, 1.62 + Math.sin(i / 10 * 6.283) * 0.13, Math.cos(i / 10 * 6.283) * 0.13]), 0.025, 5);
  b.color(0x6b3d22); b.bar([-0.42, 1.36, 0], [0.42, 1.36, 0], 0.055, 0.055, 6);
}
/** The yards of one mast: tapered spars, with the sail's ties round the largest. */
function yardParts(b: Builder, m: Pole): void {
  const f = D.fit;
  m.yards.forEach((y, i) => {
    const Y = y.yard, H = y.half, z = (i ? 0.13 : m.r) + 0.06, r = Math.min(0.17, 0.03 + H * 0.028) * f * 1.1;
    b.color(PINE, 0.6); for (const s of [1, -1]) b.bar([0, Y + 0.03, z], [s * (H + 0.15), Y - 0.03, z], r, r * 0.45, i ? 6 : 8);
    b.color(ROPE, 0.6); if (!i) for (let x = -H * 0.83; x <= H * 0.84; x += H * 0.208) b.bar([x - 0.05, Y, z], [x + 0.05, Y, z], r * 1.12, r * 1.12, 6, false);
  });
}

/** The same ship in one plain piece without her sails, which are `ShipMesh.twin`, for one seen from far off: her shape and her colours, and no guns, hold, ropes or clutter. */
export function farShip(def: ShipDef): THREE.BufferGeometry {
  const was = D, had = R, b = new Builder();
  D = def; R = rigOf(def);
  const rows = [0, 0.27, 0.46, 0.62, 0.812, 0.905, 1], zs = zRange(14);
  for (const side of [1, -1]) for (let i = 0; i + 1 < zs.length; i++) {
    const [a, c] = [zs[i], zs[i + 1]];
    for (let k = 0; k + 1 < rows.length; k++) {
      b.color(k < 2 ? TAR : k === 4 ? D.paint.band : k === 5 ? OAK_DARK : D.paint.hull, k < 4 ? 0.85 : 1);
      const p = (z: number, v: number): V => hullPoint(z, v, side, 0.04);
      b.quad(p(a, rows[k]), p(c, rows[k]), p(c, rows[k + 1]), p(a, rows[k + 1]), [side, 0, 0]);
    }
    const w = (z: number) => side * Math.max(0, hullHalfWidth(z) - 0.2);
    b.color(D.paint.inside); b.quad([w(a), deckY(a), a], [w(c), deckY(c), c], [w(c), sheer(c), c], [w(a), sheer(a), a], [-side, 0, 0]);
    b.color(CAP); b.quad([w(a), sheer(a) + 0.05, a], [w(c), sheer(c) + 0.05, c], hullPoint(c, 1, side, 0.1), hullPoint(a, 1, side, 0.1), [0, 1, 0]);
    b.color(DECK); b.quad([0, deckY(a), a], [0, deckY(c), c], [w(c), deckY(c), c], [w(a), deckY(a), a], [0, 1, 0]);
  }
  transom(b, b, b, b);
  b.color(OAK_DARK); b.boxAt(hullHalfWidth(D.quarterZ) * 2 - 0.3, D.quarterdeck - D.deck, 0.1, 0, (D.quarterdeck + D.deck) / 2, D.quarterZ, 0, 0);
  const H = sheer(D.bow - 0.1); b.bar([0, keelLine(D.bow * 0.7), D.bow * 0.7], [0, H + 0.2, D.bow + 0.2], 0.16 * D.fit, 0.16 * D.fit, 5);
  b.color(PINE, 0.62); b.bar([0, H, D.bow - 0.1], R.tip, 0.2 * D.fit, 0.09 * D.fit, 5);
  b.color(PINE); for (const m of R.masts) b.bar([0, m.y, m.z], [0, m.top, m.z], m.r, 0.06, 6);
  b.color(OAK_DARK); b.spin([0, D.nest.y, D.mast.z], [0, 1, 0], [[-0.3, 0.3], [0, D.nest.r], [0.12, D.nest.r], [0.12, 0]], 8);
  // Its railing too: against the sky that is what tells a crow's nest from a plate, and it must not spring up at the change.
  const rim = (i: number, h: number): V => [Math.cos(i * 0.7854) * D.nest.r, D.nest.y + h, D.mast.z + Math.sin(i * 0.7854) * D.nest.r];
  for (let i = 0; i < 8; i++) b.bar(rim(i, 0), rim(i, D.nest.rail), 0.045, 0.045, 3, false);
  b.color(RED); for (const [h, t] of [[D.nest.rail, 0.06], [D.nest.rail * 0.5, 0.04]]) for (let i = 0; i < 8; i++) b.bar(rim(i, h), rim(i + 1, h), t, t, 3, false);
  gaffSpars(b);
  D = was; R = had;
  return b.build();
}

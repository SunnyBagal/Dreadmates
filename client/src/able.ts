import * as THREE from 'three';
import { EYE, HERO, STATION, aimAt, mayAble, type Pose, type Sea, type ShipDef, type Vec3 } from '@dreadmates/shared';
import type { Audio } from './audio.ts';
import { Calls } from './calls.ts';
import type { Controls } from './controls.ts';
import type { Fight } from './fight.ts';
import type { GuardsView } from './guards.ts';
import { HERO_VIEWS } from './heroes/views.ts';
import type { View } from './heroes/part.ts';
import type { SilkView } from './heroes/silk.ts';
import type { SmokeView } from './heroes/smoke.ts';
import { woes } from './heroes/woes.ts';
import type { Net } from './net.ts';
import type { ArmsView } from './scene/arms.ts';
import type { CrewMesh } from './scene/crew.ts';
import type { Underworld } from './scene/deep.ts';
import type { Env } from './scene/env.ts';
import type { ShipMesh } from './scene/shipmesh.ts';
import type { Spray } from './scene/spray.ts';
import type { Wake } from './scene/wake.ts';

/** The abilities as they are seen, heard and offered on the display. What they do is in the shared rules and on the server, and how each looks is in `heroes`, one file to a hero. */
export class Abilities {
  readonly group = new THREE.Group();
  readonly calls: Calls;
  /** For whoever must know where the guardians are. */
  set guards(g: GuardsView) { this.v.guards = g; }
  /** Everybody's hands, for whatever stands about with something in them. */
  set arms(a: ArmsView) { this.silk.arms = a; }
  /** The names over Silk's doubles. */
  tags(slot: number): ReturnType<SilkView['tags']> { return this.silk.tags(slot); }
  /** How much of whoever is there smoke and fog hide from this eye, 0 to 1. */
  hides(eye: Vec3, at: Vec3): number { return (this.views[HERO.SMOKE] as SmokeView).hides(eye, at); }
  private get silk(): SilkView { return this.views[HERO.SILK] as SilkView; }
  private views: ReturnType<typeof HERO_VIEWS>;
  private v: View;
  private could = false;

  constructor(audio: Audio, spray: Spray, depths: Underworld, env: Env) {
    this.v = {
      audio, spray, depths, env, net: undefined!, def: undefined!, pose: undefined!, fight: undefined!, sea: undefined!, controls: undefined!, camera: undefined!, crew: [], wake: undefined!, feet: undefined!,
      first: false, eye: { x: 0, y: 0, z: 0 }, look: { x: 0, y: 0, z: 1 }, awake: false, press: false, ready: false, t: 0, clock: 0, dt: 0, hint: '',
    };
    this.calls = new Calls();
    this.views = HERO_VIEWS(env);
    for (const k in this.views) { this.views[k]!.make?.(env); const g = this.views[k]!.group; if (g) this.group.add(g); }
  }

  /** Is anything of this hero's to be seen now? For the tests. */
  drawn(hero: number): boolean { return this.views[hero]?.group?.children.some((o) => o.visible) ?? false; }

  /** The server's word on something, at the moment it is about. */
  told(type: string, m: any): void {
    const v = this.v;
    if (!v.net) return;
    if (type === 'hook') this.views[HERO.ROOK]!.told!('hook', m, v);
    else if (type === 'able') this.views[m.hero]?.told?.(m.k, m, v);
    else if (type === 'ult' && m.foe !== undefined) this.calls.theirs(m, v);
    else if (type === 'ult') { this.calls.ult(m, v); this.views[m.hero]?.ult?.(m.k, m, v); }
    else if (type === 'pair') this.calls.pair(m, v);
    else if (type === 'not-yet') this.calls.no(m.why);
  }

  /** Another ship under us. */
  fit(ship: ShipMesh): void { for (const k in this.views) this.views[k]!.fit?.(ship); }

  /** `feet` is where our own were drawn. `playing` is false behind a panel. */
  update(net: Net, d: ShipDef, pose: Pose, fight: Fight, sea: Sea, controls: Controls, camera: THREE.PerspectiveCamera, wake: Wake, crew: CrewMesh[], feet: THREE.Vector3, first: boolean, playing: boolean, dt: number): void {
    const v = this.v, me = net.self;
    v.net = net; v.def = d; v.pose = pose; v.fight = fight; v.sea = sea; v.controls = controls; v.camera = camera; v.wake = wake; v.crew = crew; v.feet = feet; v.first = first; v.dt = dt; v.clock += dt; v.t = net.timeline.now[0];
    v.eye.x = feet.x; v.eye.y = feet.y + EYE; v.eye.z = feet.z;
    aimAt(controls.aimYaw, controls.aimPitch, v.look);
    v.awake = playing && net.hp > 0 && me.station !== STATION.DOWN;
    // The step has run by now and may have spent this very press, so what counts is whether it could be used before that.
    const before = this.could;
    v.ready = this.could = v.awake && mayAble(me);
    v.press = v.awake && (v.ready || before) && controls.tapped('KeyQ');
    this.calls.update(v);
    v.hint = '';
    for (const k in this.views) this.views[k]!.draw?.(v);
    woes(v);
    this.calls.hint(v.hint);
  }
}

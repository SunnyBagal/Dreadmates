import type * as THREE from 'three';
import type { Pose, Sea, ShipDef, Vec3 } from '@dreadmates/shared';
import type { Audio } from '../audio.ts';
import type { Controls } from '../controls.ts';
import type { Fight } from '../fight.ts';
import type { GuardsView } from '../guards.ts';
import type { Net } from '../net.ts';
import type { CrewMesh } from '../scene/crew.ts';
import type { Underworld } from '../scene/deep.ts';
import type { Env } from '../scene/env.ts';
import type { ShipMesh } from '../scene/shipmesh.ts';
import type { Spray } from '../scene/spray.ts';
import type { Wake } from '../scene/wake.ts';

/** Everything a hero's file may look at or draw with. One object, filled again each frame. */
export interface View {
  net: Net; def: ShipDef; pose: Pose; fight: Fight; sea: Sea; controls: Controls; camera: THREE.PerspectiveCamera; crew: CrewMesh[];
  /** The guardians of the black island, as they are drawn. */
  guards?: GuardsView;
  audio: Audio; spray: Spray; wake: Wake; depths: Underworld; env: Env;
  /** Where our own feet were drawn, and whether we look out of our own eyes. */
  feet: THREE.Vector3; first: boolean;
  /** Our eyes in the world, and the way the crosshair points. */
  eye: Vec3; look: Vec3;
  /** We are up and playing, not behind a panel. */
  awake: boolean;
  /** Our own key went down this frame with a charge ready: answer at once, before the server does. */
  press: boolean;
  /** Is a charge ready now? */
  ready: boolean;
  /** The shared clock as it is drawn, the page's own seconds, and seconds since the last frame. */
  t: number; clock: number; dt: number;
  /** A word or two under our own dial: what the key would do if it went down now. Empty at the start of every frame. */
  hint: string;
}

/** One hero as they are seen and heard: a class in a file of its own. All of it draws everybody's, not only our own. */
export interface HeroView {
  /** Added to the scene once, before play, so that nothing is built in the middle of a fight. */
  readonly group?: THREE.Object3D;
  /** Once, before play: for whatever is made of the sea's own materials. */
  make?(env: Env): void;
  /** The server's word, at the moment it is about: whatever it told as `able` with this hero's number in it. `k` says which. */
  told?(k: string, m: any, v: View): void;
  /** Somebody's ultimate: `call`, `on`, `over` or `lost`. The shout and the light are already seen to. */
  ult?(k: string, m: { slot: number; x: number; y: number; z: number; t: number }, v: View): void;
  /** We have another ship under us, and this is how she looks. */
  fit?(ship: ShipMesh): void;
  /** Every frame. */
  draw?(v: View): void;
}

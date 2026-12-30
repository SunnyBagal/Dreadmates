// Heroes at sea, for the tests that play their moves.
import { BTN, FRAME, HANDS, RAIDER, STATION, deckHeight } from '@dreadmates/shared';
import { TestRoom, idle } from './room.ts';

export const Q = BTN.ABILITY, LEFT = Math.PI / 2;
/** Out at sea, a raider lying off our left side and holding her fire. */
export function sea(heroes: number[], far = 30, level = 1) {
  const r = new TestRoom({ level }), ps = heroes.map((hero, i) => r.join('abcd'[i], { hero }));
  r.cheat('a', { at: [0, 0, 0], anchor: 1, speed: 0, holdFire: true, ...(far ? { foe: { far, bearing: LEFT, heading: 0 } } : {}) });
  const f = r.room.battle.foes[0];
  if (far) Object.assign(f, { speed: 0, sail: 0, anchor: 1 });
  r.step();
  const told = (k: string) => r.sent.filter((m) => m.type === 'able' && m.m.k === k).map((m) => m.m), work = (kind: number) => r.room.state.works.find((w: any) => w.kind === kind);
  /** Call the ultimate of this one, and wait out the warning. */
  const ult = (id: string, over = {}) => { r.cheat(id, { ult: 100 }); r.step({ [id]: idle({ hands: HANDS.ULT, aimYaw: LEFT, yaw: LEFT, ...over }) }); r.run(1.75, { [id]: idle({ aimYaw: LEFT, yaw: LEFT, ...over }) }); };
  const pairs = () => r.sent.filter((m) => m.type === 'pair').map((m) => m.m.id);
  return { r, ps, p: ps[0], f, crew: f.crew, st: r.room.state, sim: r.room.sim, told, work, ult, pairs };
}
/** Point somebody's crosshair at a place in the world, as it lies now. */
export function look(w: { r: TestRoom }, p: any, x: number, y: number, z: number) {
  const eye = w.r.room.ables.kit.where(p, { x: 0, y: 0, z: 0 }), dx = x - eye.x, dy = y - eye.y - 1.55, dz = z - eye.z, yaw = Math.atan2(dx, dz);
  return { seen: Math.round(w.r.room.state.t * 60) & 0xffff, aimYaw: yaw, yaw, aimPitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}
/** Set somebody down on the raider's deck. */
export const board = (w: any, p: any, x = 0, z = 0) => Object.assign(p, { frame: FRAME.FOE, x, y: deckHeight(RAIDER, z), z, station: STATION.NONE, grounded: true, vx: 0, vy: 0, vz: 0 });

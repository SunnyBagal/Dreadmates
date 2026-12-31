import { expect, it } from 'vitest';
import { FRAME, LOOT, PIT, TREASURE, type Loot } from '@dreadmates/shared';
import { nextGoal, type Goal } from '../../client/src/goal.ts';

const goal = (captain: boolean, moored: boolean, at: { x: number; z: number }, frame: number = FRAME.SHIP): Goal => {
  const loot = [{ kind: LOOT.CHEST, deep: true, by: 0, frame: FRAME.LAND, x: TREASURE.x, y: 0, z: TREASURE.z }, ...Array.from({ length: PIT }, () => ({ kind: LOOT.NONE }))] as unknown as Loot[], me = { x: at.x, y: 2, z: at.z };
  return { ...nextGoal(loot, 0, 0, 0, frame, me, { ...me, heading: 0, pitch: 0, roll: 0 }, { title: '', text: '', x: 0, z: 0, place: '' }, captain, moored) };
};
const far = { x: 0, z: 0 }, there = { x: TREASURE.x + TREASURE.r, z: TREASURE.z };

it('sends the captain to the map, and the crew to the compass', () => {
  expect(goal(true, false, far).text).toContain(`Press M and click ${TREASURE.name}`);
  expect(goal(false, false, far).text).toContain('press T');
});
it('says to jump over the side only once she lies at anchor, and says so anew then', () => {
  expect(goal(true, false, there).text).toContain('Wait until she lies at anchor');
  expect(goal(true, true, there).text).toContain('Jump over the side');
  expect(goal(true, false, there, FRAME.LAND).text).toContain('hold F to dig');
  expect(goal(true, false, there, FRAME.WATER).text).toContain('wade ashore');
});

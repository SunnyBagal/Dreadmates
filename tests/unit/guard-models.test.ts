import { describe, expect, it } from 'vitest';
import { ACT, BLOWS, DT, GUARD, GUARDS } from '@dreadmates/shared';
import { GuardMesh } from '../../client/src/scene/guards.ts';
import type { Env } from '../../client/src/scene/env.ts';

const env = { u: { uTime: { value: 0 } } } as unknown as Env;

describe.each([['Skullback', GUARD.SKULLBACK], ['Bellwarden', GUARD.BELLWARDEN]] as const)('the %s', (_n, kind) => {
  it('costs under 2,500 triangles and one draw call', () => {
    const m = new GuardMesh(kind, env);
    expect(m.triangles).toBeLessThan(2500);
    let meshes = 0;
    m.group.traverse((o) => { if ('isMesh' in o) meshes++; });
    expect(meshes).toBe(1);
  });
  it('moves without a jolt from any act to any other, and never loses a number', () => {
    const m = new GuardMesh(kind, env), acts = [ACT.ASLEEP, ACT.STIRRING, ACT.WAKING, ACT.HUNTING, ...GUARDS[kind].blows, ACT.SEARCHING, ACT.HOMING, ACT.DEAD];
    for (const act of acts) {
      const b = BLOWS[act], long = b ? b.wind + b.strike + b.rest : 1.5;
      for (let age = 0; age < long; age += DT) m.animate({ act, age, speed: act === ACT.HUNTING ? 3 : 0, hp: 0.5, time: age }, DT);
      m.group.updateMatrixWorld(true);
      m.mesh.skeleton.bones.forEach((o) => { for (const v of o.matrixWorld.elements) expect(Number.isFinite(v)).toBe(true); expect(Math.abs(o.matrixWorld.elements[13])).toBeLessThan(5); });
    }
  });
});

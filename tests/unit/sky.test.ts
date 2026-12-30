import { expect, test } from 'vitest';
import { FLAG_BADGES, whenHour } from '@dreadmates/shared';
import { FIGURES, skyward } from '../../client/src/scene/constellations.ts';
import { Env, POLE } from '../../client/src/scene/env.ts';

const env = new Env({ add() {} } as never), DEG = Math.PI / 180;
type Turn = Env['u']['uTurn']['value'];
const turned = (hour: number, day = 0): Turn => { env.update(whenHour(hour, day * 720), 0); return env.u.uTurn.value.clone(); };
const height = (v: { y: number }): number => Math.asin(v.y) / DEG;

test('the hub of the wheel stands over true north all night, and the rest go round it from east to west', () => {
  const [wheel] = FIGURES;
  expect(wheel.stars[0]).toEqual([0, 0, 1]);
  for (let h = 20; h <= 29; h += 0.5) {
    const v = skyward(wheel.round, wheel.up).applyMatrix3(turned(h % 24));
    // North is +z, where the compass reads N.
    expect(Math.hypot(v.x, v.y - Math.sin(POLE * DEG), v.z - Math.cos(POLE * DEG))).toBeLessThan(1e-6);
  }
  // A star due south goes toward the west, which is +x.
  const south = skyward(180, 40), a = south.clone().applyMatrix3(turned(22)), b = south.clone().applyMatrix3(turned(2));
  expect(b.x - a.x).toBeGreaterThan(0.3);
});

test('every night has the same sky, and it never jumps while it can be seen', () => {
  for (const h of [22, 1, 3]) expect(turned(h, 0).elements).toEqual(turned(h, 3).elements.map((v) => expect.closeTo(v, 9)));
  let was = skyward(180, 40).applyMatrix3(turned(19.5));
  for (let h = 19.6; h < 30; h += 0.1) { const now = skyward(180, 40).applyMatrix3(turned(h % 24)); expect(now.angleTo(was) / DEG).toBeLessThan(1); was = now; }
});

test('the figures are well formed and do not lie over each other, and there are always a couple well up', () => {
  // Few and small, so that the sky is mostly plain stars.
  expect(FIGURES.length).toBeGreaterThanOrEqual(3); expect(FIGURES.length).toBeLessThanOrEqual(5);
  for (const f of FIGURES) expect(f.half, f.name).toBeLessThanOrEqual(8);
  FIGURES.forEach((f, i) => {
    expect(FLAG_BADGES).toContain(f.badge);
    const joined = new Set(f.lines.flat());
    for (const n of joined) expect(f.stars[n], `${f.name}, star ${n}`).toBeDefined();
    for (const [x, y] of f.stars) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(50);
    for (const o of FIGURES.slice(i + 1)) expect(skyward(f.round, f.up).angleTo(skyward(o.round, o.up)) / DEG, `${f.name} and ${o.name}`).toBeGreaterThan(f.half + o.half);
  });
  for (const h of [22, 23, 0, 1, 2, 3, 4]) {
    const m = turned(h), up = FIGURES.filter((f) => height(skyward(f.round, f.up).applyMatrix3(m)) > 25);
    expect(up.length, `at ${h}`).toBeGreaterThanOrEqual(2);
  }
});

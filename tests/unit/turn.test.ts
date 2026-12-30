import { expect, it } from 'vitest';
// @ts-expect-error A plain script, shared with the tools.
import { next } from '../../tools/turn.mjs';

const t = (id: string, how: string, running = false) => ({ id, how, running });
it('two browsers fit, and a third waits', () => {
  expect(next([t('a', 'share', true), t('b', 'share'), t('c', 'share')])).toEqual(['b']);
});
it('a browser leaves room for two unit runs', () => {
  expect(next([t('a', 'share', true), t('b', 'unit'), t('c', 'unit'), t('d', 'unit')])).toEqual(['b', 'c']);
});
it('nobody passes one who waits for the whole Mac, and nothing starts beside it', () => {
  expect(next([t('a', 'unit', true), t('b', 'alone'), t('c', 'unit')])).toEqual([]);
  expect(next([t('b', 'alone', true), t('c', 'unit')])).toEqual([]);
  expect(next([t('b', 'alone'), t('c', 'unit')])).toEqual(['b']);
});

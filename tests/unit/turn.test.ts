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
it('a unit run uses the room a waiting browser cannot, but not before a landing', () => {
  expect(next([t('a', 'share', true), t('b', 'unit', true), t('c', 'share'), t('d', 'unit'), t('e', 'unit')])).toEqual(['d']);
  expect(next([t('a', 'share', true), t('b', 'unit', true), t('01', 'share'), t('d', 'unit')])).toEqual([]);
  expect(next([t('a', 'share', true), t('b', 'unit', true), t('01', 'share'), t('02', 'unit'), t('d', 'unit')])).toEqual(['02']);
  // As soon as there is room for it, the browser goes first.
  expect(next([t('a', 'unit', true), t('b', 'unit', true), t('c', 'share'), t('d', 'unit')])).toEqual(['c']);
});
it('worktrees take turns, however many jobs one of them has waiting', () => {
  const j = (id: string, at: string, how = 'unit', running = false) => ({ id, how, running, at });
  expect(next([j('a', 'foes', 'unit', true), j('b', 'foes', 'unit', true), j('c', 'foes'), j('d', 'world')])).toEqual(['d']);
  expect(next([j('a', 'foes'), j('b', 'foes'), j('c', 'foes'), j('d', 'world'), j('e', 'looks')])).toEqual(['a', 'd', 'e']);
  // A second worktree of the same thread wins it nothing.
  expect(next([j('a', '/w/r7-foes-28814893cec61d61', 'unit', true), j('b', '/w/r7-foes', 'unit', true), j('c', '/w/r7-foes-base'), j('d', '/w/r7-world-1')])).toEqual(['d']);
  // A landing comes first, both halves of it.
  expect(next([j('01', 'merge'), j('02', 'merge'), j('a', 'foes'), j('b', 'world')])).toEqual(['01', '02', 'a']);
});
it('a voice model leaves room for one unit run and for no browser', () => {
  expect(next([t('a', 'model', true), t('b', 'share'), t('c', 'unit'), t('d', 'unit')])).toEqual(['c']);
  expect(next([t('a', 'share', true), t('b', 'model'), t('c', 'unit')])).toEqual([]);
});
it('a quiet Mac takes one unit run more beside a browser or a model, never beside unit runs alone', () => {
  const full = [t('a', 'model', true), t('b', 'unit', true)];
  expect(next([...full, t('c', 'share'), t('d', 'unit'), t('e', 'unit')], true)).toEqual(['d']);
  expect(next([...full, t('d', 'unit')])).toEqual([]);
  expect(next([...full, t('c', 'unit', true), t('d', 'unit')], true)).toEqual([]);
  expect(next([t('a', 'unit', true), t('b', 'unit', true), t('c', 'unit', true), t('d', 'unit')], true)).toEqual([]);
  // Nobody passes one who waits for the whole Mac or for a model, however quiet it is.
  expect(next([t('a', 'share', true), t('b', 'alone'), t('c', 'unit')], true)).toEqual([]);
  expect(next([t('a', 'share', true), t('b', 'unit', true), t('01', 'share'), t('d', 'unit')], true)).toEqual([]);
});

/**
 * Holds a page to `fps` pictures a second, as a browser does to save the battery. Give it to `addInitScript`. It goes by the clock,
 * not by leaving out frames, so it is right on a screen of any speed. `window.beats` has the time of each picture, to prove it.
 */
export const hold = (fps) => {
  const raf = window.requestAnimationFrame.bind(window), gap = 1000 / fps, beats = window.beats = [];
  let wait = [], next = 0;
  const beat = (now) => {
    raf(beat);
    if (now < next - 2 || !wait.length) return;
    next = Math.max(next + gap, now); beats.push(now);
    const all = wait; wait = [];
    for (const f of all) f(now);
  };
  raf(beat);
  window.requestAnimationFrame = (f) => wait.push(f);
};

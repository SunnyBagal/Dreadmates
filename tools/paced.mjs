// Does a page the browser holds to 30 pictures a second stay sharp, does a truly slow one step down, and is no frame ever shown empty?
//   node tools/paced.mjs http://localhost:8080 [held,blurred,chip,processor]     with a server as in docs/PLAYTEST.md
// The hold goes by the clock, for on a 120 Hz screen leaving out every second frame still gives 60. `chip` draws with no graphics chip at all, `processor` has a twentieth of ours.
// At the end of each it wipes one frame on purpose, to show that it would have noticed.
import { chromium } from '@playwright/test';
const at = process.argv[2] ?? 'http://localhost:8080', only = process.argv[3]?.split(',');
const CASES = {
  held: { gap: 1000 / 30, size: [1280, 720], scale: 2, secs: 24, good: (r) => r.sharp === 1 && r.sizes.length === 1 && r.fps > 27 && r.fps < 32 },
  // Blurred on an earlier visit: it should find its way back.
  blurred: { gap: 1000 / 30, size: [1280, 720], scale: 2, secs: 40, kept: '20', good: (r) => r.sharp === 1 && r.sizes.length === 3 && r.fps > 27 && r.fps < 32 },
  chip: { gap: 0, size: [640, 360], scale: 1, secs: 40, soft: true, good: (r) => r.sharp < 1 && r.sizes.length > 1 },
  processor: { gap: 0, size: [1280, 720], scale: 2, secs: 24, throttle: 20, good: (r) => r.shadows > 1 || r.sharp < 1 },
};
const rows = []; let bad = 0;
for (const [name, c] of Object.entries(CASES)) {
  if (only && !only.includes(name)) continue;
  const b = await chromium.launch({ channel: 'chrome', args: c.soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const p = await (await b.newContext({ viewport: { width: c.size[0], height: c.size[1] }, deviceScaleFactor: c.scale })).newPage(), faults = [];
    p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
    await p.addInitScript(({ gap, kept }) => {
      if (kept) localStorage.setItem('dm-pace', kept);
      const raf = window.requestAnimationFrame.bind(window); let wait = [], next = 0;
      const seen = window.seen = { on: false, frames: 0, empty: 0, steps: [], from: 0, longest: 0, last: 0 }, dot = new Uint8Array(4);
      // Right after the game has drawn, and before it is shown.
      const look = (now) => {
        const d = window.__dm; if (!seen.on || !d) return;
        const { renderer } = d, gl = renderer.getContext(), { width: w, height: h } = renderer.domElement, was = gl.getParameter(gl.FRAMEBUFFER_BINDING); let lit = 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        for (const [x, y] of [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.8], [0.8, 0.8]]) { gl.readPixels(Math.floor(w * x), Math.floor(h * y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); if (dot[0] + dot[1] + dot[2]) lit++; }
        gl.bindFramebuffer(gl.FRAMEBUFFER, was);
        seen.frames++; if (!lit) seen.empty++;
        if (seen.last) seen.longest = Math.max(seen.longest, now - seen.last); seen.last = now;
        const { sharp, shadows } = d.pace(), o = seen.steps.at(-1); if (!o || o.sharp !== sharp || o.shadows !== shadows || o.size !== `${w}x${h}`) seen.steps.push({ s: +((now - seen.from) / 1000).toFixed(1), sharp, shadows, size: `${w}x${h}` });
      };
      window.look = look;
      const beat = (now) => { raf(beat); if (now < next - 2) return; next = Math.max(next + gap, now); const all = wait; wait = []; for (const f of all) f(now); if (all.length) look(now); };
      raf(beat);
      window.requestAnimationFrame = (f) => wait.push(f);
    }, { gap: c.gap, kept: c.kept });
    if (c.throttle) await (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: c.throttle });
    const opened = Date.now();
    await p.goto(`${at}/?test=1&seed=5${process.env.PORT ? `&port=${process.env.PORT}` : ''}`);
    await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 150_000 });
    const ready = (Date.now() - opened) / 1000;
    await p.evaluate(() => { window.__dm.board(); seen.on = true; seen.from = performance.now(); });
    // Somebody who looks about, as anybody does.
    for (let i = 0; i < c.secs; i++) { await p.evaluate((i) => { window.__dm.controls.yaw = i * 0.4; }, i); await p.waitForTimeout(1000); }
    const r = await p.evaluate(() => { const s = window.seen, secs = (performance.now() - s.from) / 1000; s.on = false; return { fps: +(s.frames / secs).toFixed(1), frames: s.frames, empty: s.empty, longest: Math.round(s.longest), steps: s.steps, kept: localStorage.getItem('dm-pace'), ...{ sharp: window.__dm.pace().sharp, shadows: window.__dm.pace().shadows } }; });
    r.sizes = [...new Set(r.steps.map((o) => o.size))];
    const notices = await p.evaluate(() => { const s = window.seen, c = window.__dm.renderer.domElement, was = s.empty; s.on = true; c.width = c.width; window.look(performance.now()); s.on = false; return s.empty > was; });
    const ok = c.good(r) && !r.empty && r.frames > 20 && notices && !faults.length; if (!ok) bad++;
    console.log(`${ok ? 'yes' : 'NO '}  ${name}: ready in ${ready.toFixed(1)} s, ${r.fps} a second, ${r.frames} frames, ${r.empty} empty, longest ${r.longest} ms, remembers "${r.kept ?? ''}"${notices ? '' : ', WOULD NOT NOTICE AN EMPTY FRAME'}${faults.length ? `, errors: ${[...new Set(faults)].join(' | ')}` : ''}`);
    for (const o of r.steps) console.log(`       ${String(o.s).padStart(5)} s  sharp ${o.sharp}  shadows every ${o.shadows}  ${o.size}`);
  } catch (e) { bad++; console.log(`NO   ${name}: ${e.message}`); } finally { await b.close(); }
}
process.exitCode = bad ? 1 : 0;

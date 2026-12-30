// How true is a cannon's aim? Fires real shots in a real browser and compares what the aim promised with where each ball came down.
// URL=http://localhost:<client port> PORT=<server port> node tools/gunnery.mjs [ship ...]     SHOTS=2 MODES=calm-rest,storm-way
import { chromium } from '@playwright/test';
const base = process.env.URL, port = process.env.PORT, each = Number(process.env.SHOTS ?? 2), RANGES = [25, 50, 75, 100, 150];
if (!base || !port) { console.error('Say which game to measure: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const MODES = { 'calm-rest': [0, 0], 'calm-way': [0, 1], 'storm-rest': [1, 0], 'storm-way': [1, 1] };
const modes = (process.env.MODES ?? Object.keys(MODES).join()).split(','), ships = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function run(ship, mode) {
  const [storm, way] = MODES[mode], p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await p.goto(`${base}/?test=1&dpr=0.5&seed=7&storm=${storm}&ship=${ship}&port=${port}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  await p.evaluate(() => window.__dm.board());
  const out = [];
  for (const gun of [0, 1, 2, 3]) {
    await p.evaluate(([way, gun]) => window.__dm.net().room.send('test', { at: [0, 0, 0], anchor: way ? 0 : 1, sail: way, speed: way * 7, pace: way, wheel: 0, trim: 0.25, holdFire: true, station: 10 + gun }), [way, gun]);
    await p.waitForTimeout(700);
    out.push(...await p.evaluate(async ([RANGES, each, gun]) => {
      const d = window.__dm, f = d.fight(), c = d.def().cannons[gun], rows = [], frame = () => new Promise(requestAnimationFrame);
      const fired = [], landed = new Map(), was = f.receive;
      f.receive = function (type, m) { if (type === 'fire' && m.ship === 0) fired.push(m); if (type === 'hit') landed.set(m.id, m); was.call(this, type, m); };
      for (const range of RANGES) for (let n = 0; n < each; n++) {
        d.controls.yaw = c.side * Math.PI / 2 + (n % 2 ? -0.3 : 0.25);
        // Lay her as a gunner would, until the picture says `range`.
        const said = () => {
          if (f.sight) return f.sight.range;
          const s = f.aim, end = (s.vy + Math.sqrt(s.vy * s.vy + 40 * Math.max(0, s.y))) / 20;
          return Math.hypot(s.vx, s.vz) * end;
        };
        const until = performance.now() + 1500;
        while (performance.now() < until || f.loading[gun] > 0) { await frame(); d.controls.pitch += Math.max(-0.02, Math.min(0.02, (range - said()) * 0.0008)); if (performance.now() > until + 2000) break; }
        const s = f.aim, yaw = d.pose.heading + d.controls.yaw, claim = said(), T = d.net().timeline.now, from = f.sight ? { ...f.sight.from } : { x: s.x, z: s.z }, mark = f.sight ? { x: f.sight.at.x, z: f.sight.at.z } : { x: from.x + Math.sin(yaw) * claim, z: from.z + Math.cos(yaw) * claim };
        const number = f.sight ? Math.round(f.sight.range) : document.querySelector('#gauge2 > :last-child')?.textContent, before = fired.length, t0 = performance.now();
        dispatchEvent(new MouseEvent('mousedown', { button: 0 })); dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
        while (fired.length === before && performance.now() - t0 < 1500) await frame();
        const shot = fired[before];
        if (!shot) {
          const how = { loading: f.loading[gun], station: d.net().self.station, held: performance.now() < d.controls.pulled, waited: performance.now() - t0 };
          while (fired.length === before && performance.now() - t0 < 5000) await frame();
          rows.push({ range, lost: true, gun, ...how, came: fired.length > before ? performance.now() - t0 : 0 }); continue;
        }
        while (!landed.has(shot.id) && performance.now() - t0 < 9000) await frame();
        const h = landed.get(shot.id);
        if (!h || h.k !== 'sea') { rows.push({ range, struck: h?.k }); continue; }
        // As seen from our own moving deck.
        const fly = h.t - shot.t, vx = Math.sin(T[4]) * T[5], vz = Math.cos(T[4]) * T[5], lx = h.x - shot.x - vx * fly, lz = h.z - shot.z - vz * fly;
        const ex = lx - (mark.x - from.x), ez = lz - (mark.z - from.z), ux = lx / Math.hypot(lx, lz), uz = lz / Math.hypot(lx, lz);
        rows.push({ range, claim, number, fell: Math.hypot(lx, lz), long: ex * ux + ez * uz, side: ex * uz - ez * ux });
      }
      f.receive = was;
      return rows;
    }, [RANGES, each, gun]));
  }
  await p.close();
  for (const o of out) if (o.lost) console.log('no shot', ship, mode, JSON.stringify(o, (_, v) => typeof v === 'number' ? +v.toFixed(2) : v));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return RANGES.map((r) => {
    const all = out.filter((o) => o.range === r), rows = all.filter((o) => o.fell);
    if (!rows.length) return { ship, mode, range: r, shots: all.length };
    const off = rows.map((o) => Math.hypot(o.long, o.side));
    return { ship, mode, range: r, shots: rows.length, lost: all.filter((o) => o.lost).length, mean: +mean(off).toFixed(1), worst: +Math.max(...off).toFixed(1), long: +mean(rows.map((o) => o.long)).toFixed(1), side: +mean(rows.map((o) => o.side)).toFixed(1), numberOff: +mean(rows.map((o) => Math.abs(parseFloat(o.number) - o.fell))).toFixed(1), fell: rows.map((o) => o.fell.toFixed(0)).join(' ') };
  });
}
const jobs = (ships.length ? ships : [1, 2]).flatMap((s) => modes.map((m) => [s, m]));
const res = await Promise.all(jobs.map(([s, m]) => run(s, m).catch((e) => [{ ship: s, mode: m, failed: e.message.slice(0, 200) }])));
console.table(res.flat());
await browser.close();

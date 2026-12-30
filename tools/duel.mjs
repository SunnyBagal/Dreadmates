// Is the ring on the water honest about a raider who sails? A gunner who only goes by what is on screen lays it on the diamond and clicks.
// URL=http://localhost:<client port> PORT=<server port> [SECONDS=30] node tools/duel.mjs [ship ...]
import { chromium } from '@playwright/test';
const base = process.env.URL, port = process.env.PORT, seconds = Number(process.env.SECONDS ?? 30);
if (!base || !port) { console.error('Say which game: URL=http://localhost:<client port> PORT=<server port>'); process.exit(1); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function run(ship, storm, side) {
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await p.goto(`${base}/?test=1&dpr=0.5&seed=${3 + side}&storm=${storm}&ship=${ship}&port=${port}`);
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 25000 });
  const out = await p.evaluate(async ([side, seconds]) => {
    const d = window.__dm, f = d.fight(), frame = () => new Promise(requestAnimationFrame), send = (m) => d.net().room.send('test', m), w = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    d.board();
    send({ at: [0, 0, 0], anchor: 0, sail: 1, speed: 6, trim: 0.25, holdFire: true, station: side > 0 ? 12 : 13, foe: { far: 85, bearing: side * 1.3, heading: 0 } });
    await new Promise((r) => setTimeout(r, 900));
    const shots = new Map(), own = [], was = f.receive; let warm = false;
    f.receive = function (type, m) { if (type === 'fire' && m.ship === 0) { const o = own.shift(); if (o) shots.set(m.id, o); } if (type === 'hit') { const o = shots.get(m.id); if (o) o.hit = m.k === 'ship'; } was.call(this, type, m); };
    const S = f.sight, all = [], t0 = performance.now(), warms = []; let ex = 0.05, ey = 8, next = 0;
    while (performance.now() - t0 < seconds * 1000) {
      await frame();
      if (!S.leads) { if (d.net().timeline.now[12] !== 1) break; continue; }
      // A hand that wanders a little, as hands do.
      const now = performance.now();
      if (now > next) { next = now + 300 + Math.random() * 500; ex = (Math.random() - 0.5) * 0.11; ey = (Math.random() - 0.5) * 24; }
      const want = Math.atan2(S.leadAt.x - S.from.x, S.leadAt.z - S.from.z) + ex, is = Math.atan2(S.aim.vx, S.aim.vz), still = own.length > 0;
      if (!still) d.controls.yaw += w(want - is) * 0.25;
      if (!still) d.controls.pitch += Math.max(-0.01, Math.min(0.01, (S.leadRange + 3 + ey - S.reach) * 0.0006));
      warms.push(S.strikes ? 1 : 0);
      if (f.loading[d.net().self.station - 10] <= 0 && !own.length) { const o = { warm: S.strikes, far: S.leadRange }; own.push(o); all.push(o); dispatchEvent(new MouseEvent('mousedown', { button: 0 })); dispatchEvent(new MouseEvent('mouseup', { button: 0 })); await frame(); }
    }
    await new Promise((r) => setTimeout(r, 2500));
    let flips = 0; for (let i = 1; i < warms.length; i++) if (warms[i] !== warms[i - 1]) flips++;
    return { shots: all.filter((o) => o.hit !== undefined), lost: all.filter((o) => o.hit === undefined).length, flips: flips / (warms.length / 60), lag: S.lag };
  }, [side, seconds]);
  await p.close();
  const n = (w, h) => out.shots.filter((o) => o.warm === w && o.hit === h).length;
  return { ship, storm, side: side > 0 ? 'left' : 'right', shots: out.shots.length, noShot: out.lost, 'warm, hit': n(true, true), 'warm, missed': n(true, false), 'cold, hit': n(false, true), 'cold, missed': n(false, false), far: out.shots.map((o) => o.far | 0).join(' '), 'flips/s': +out.flips.toFixed(1), lag: +out.lag.toFixed(3) };
}
const ships = process.argv.slice(2).map(Number);
console.table(await Promise.all((ships.length ? ships : [1, 2]).flatMap((s) => [[s, 0, 1], [s, 0, -1], [s, 1, 1], [s, 1, -1]]).map((a) => run(...a).catch((e) => ({ job: a.join(), failed: e.message.slice(0, 300) })))));
await browser.close();

// Is this address ready for friends? Opens it as two of them would, and says what they would meet:
//   node tools/ready.mjs https://some-words.trycloudflare.com
// When the page and the server have an address each, give both, the page's first.
// It uses the address only, so it judges the tunnel or the server too. Needs Chrome. Give it before the evening, not during it.
import { chromium } from '@playwright/test';

const at = process.argv[2] ?? 'http://localhost:8080', server = process.argv[3] ?? '', faults = [];
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const say = (ok, what) => { console.log(`${ok ? 'yes' : 'NO '}  ${what}`); if (!ok) process.exitCode = 1; };
async function friend(address) {
  // Each on a machine of their own, with nothing kept from before.
  const p = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage(), wire = await p.context().newCDPSession(p), sent = { bytes: 0 };
  await wire.send('Network.enable'); wire.on('Network.loadingFinished', (e) => { sent.bytes += e.encodedDataLength; });
  p.on('pageerror', (e) => faults.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') faults.push(m.text()); });
  const began = Date.now(), u = new URL(address);
  u.searchParams.set('test', '1'); u.searchParams.set('dpr', '0.5');
  await p.goto(u.href);
  // Some free tunnels put a page of their own before ours.
  await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 60_000 }).catch(async () => { throw new Error(`The game never got ready. The page is called "${await p.title()}" and says: ${(await p.innerText('body')).slice(0, 200)}`); });
  await p.evaluate(() => window.__dm.board());
  return { p, secs: (Date.now() - began) / 1000, mb: sent.bytes / 1e6 };
}
try {
  const a = await friend(at), link = a.p.url();
  say(a.secs <= 20, `the first friend is on deck after ${a.secs.toFixed(1)} s, having fetched ${a.mb.toFixed(1)} MB`);
  say(a.mb <= 15, 'the first visit is within 15 MB');
  const b = await friend(link);
  await a.p.waitForFunction(() => window.__dm.net().crewSize === 2, null, { timeout: 10_000 }).catch(() => {});
  say(await a.p.evaluate(() => window.__dm.net().crewSize) === 2, `the second, by the first one's link, is on the same ship after ${b.secs.toFixed(1)} s`);
  const code = new URL(link).searchParams.get('room'), is = await a.p.evaluate(async ([c, server]) => { const of = async (x) => (await (await fetch(`${server}/ship/${x}`)).json()).is; return [await of(c.toLowerCase()), await of('nothing')]; }, [code, server]).catch((e) => [e.message]);
  say(is[0] === 'here' && is[1] === 'none', `the ship's code, ${code}, is known, and a wrong one is not (${is.join(', ')})`);
  await a.p.waitForTimeout(4000);
  const [ping, jitter] = await a.p.evaluate(() => { const n = window.__dm.net(); return [n.ping, n.timeline.jitter * 1000]; });
  say(ping < 150, `the line takes ${ping.toFixed(0)} ms there and back, give or take ${jitter.toFixed(0)}`);
  const before = await a.p.evaluate(() => window.__dm.net().timeline.now[10]);
  await a.p.evaluate(() => window.__dm.net().room.send('test', { anchor: 0, gold: 5000 }));
  await a.p.waitForTimeout(700);
  say(await a.p.evaluate((was) => window.__dm.net().timeline.now[10] === was && window.__dm.net().room.state.gold < 5000, before), 'nobody can cheat with the test commands');
  say(!faults.length, `no errors on either page${faults.length ? `: ${[...new Set(faults)].join(' | ')}` : ''}`);
} catch (e) { say(false, e.message); } finally { await browser.close(); }

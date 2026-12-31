// Does a blade make a sound in the built game? Draws the cutlass, cuts at the air with real clicks, and listens at the very end of the page's sound, where the speakers would be.
//   node tools/steel.mjs http://localhost:8080
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await browser.newPage({ viewport: { width: 960, height: 540 } });
await p.addInitScript(() => {
  const heard = (window.heard = { played: [], ears: undefined }), start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
  AudioBufferSourceNode.prototype.start = function (...a) { const b = this.buffer, d = b?.getChannelData(0); let peak = 0; if (d) for (let i = 0; i < d.length; i += 7) peak = Math.max(peak, Math.abs(d[i])); if (b && b.duration < 2 && !this.loop) heard.played.push({ secs: +b.duration.toFixed(2), peak: +peak.toFixed(2) }); return start.apply(this, a); };
  AudioNode.prototype.connect = function (to, ...a) { if (to === this.context.destination) { heard.ears ??= new AnalyserNode(this.context, { fftSize: 32768 }); connect.call(this, heard.ears); } return connect.call(this, to, ...a); };
});
await p.goto(`${process.argv[2] ?? 'http://localhost:8080'}/?test=1&dpr=0.5&foe=0`); await p.waitForFunction(() => window.__dm?.ready(), null, { timeout: 30_000 });
await p.evaluate(() => window.__dm.board()); await p.mouse.click(400, 300);
// The band and the sea are turned down by the sliders of the panel, so that what is left is the blade.
await p.evaluate(() => { const f = document.querySelector('#pause form'); f.elements.namedItem('music').value = '0'; f.dispatchEvent(new Event('input')); for (const e of f.elements) if (e.name === 'music') { e.value = '0'; e.dispatchEvent(new Event('input', { bubbles: true })); } });
await p.keyboard.press('Digit2'); await p.waitForTimeout(1500);
const loud = () => p.evaluate(() => { const e = window.heard.ears; if (!e) return -1; const d = new Float32Array(e.fftSize); e.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); });
const still = await loud(); await p.evaluate(() => { window.heard.played.length = 0; });
let most = 0; for (let i = 0; i < 3; i++) { await p.mouse.click(400, 300); await p.waitForTimeout(350); most = Math.max(most, await loud()); await p.waitForTimeout(400); }
const { item, played } = await p.evaluate(() => ({ item: window.__dm.self().item, played: window.heard.played }));
console.log(`cutlass in hand: ${item === 1}. Loudness standing still ${still.toFixed(4)}, cutting ${most.toFixed(4)}. Short sounds started: ${JSON.stringify(played)}`);
await browser.close(); process.exitCode = played.some((o) => o.peak > 0.05) && most > still ? 0 : 1;

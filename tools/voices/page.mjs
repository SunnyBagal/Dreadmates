// The owner's page: every take that is in the game, to be played and turned down. node tools/voices/page.mjs <folder with sheet.json and takes>
// It opens from the disk by a double click and needs nothing else.
import { readFileSync, writeFileSync } from 'node:fs';
import { called } from '../../shared/src/heroes.ts';
const dir = process.argv[2], here = new URL('.', import.meta.url).pathname, cast = JSON.parse(readFileSync(`${here}cast.json`, 'utf8')), sheet = JSON.parse(readFileSync(`${dir}/sheet.json`, 'utf8'));
const NAMES = { ult: 'Ultimate, ours', foe: 'Ultimate, an enemy', q: 'On Q', pick: 'Picked', hurt: 'Hurt', felled: 'Felled', thanks: 'Thanks', chest: 'A chest', sunk: 'Raider sunk', left: 'Left', right: 'Right', ahead: 'Ahead', behind: 'Behind', two: 'Two of them', monster: 'Monster', storm: 'Storm', tornado: 'Tornado', land: 'Land', treasure: 'Something afloat' };
const data = JSON.stringify({ sheet, names: NAMES, shown: Object.fromEntries(Object.entries(cast).map(([k, c]) => [k, c.hero ? called(c.hero) : 'Bo'])), cast: Object.fromEntries(Object.entries(cast).map(([k, c]) => [k, c.voice])) }).replace(/</g, '\\u003c');
writeFileSync(`${dir}/index.html`, `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Dreadmates: the voices</title>
<style>
:root { color-scheme: dark; --accent: #ffcb75; } * { box-sizing: border-box; }
body { margin: 0; background: #10141c; color: #f4f1ea; font: 16px/1.45 system-ui, sans-serif; } main { max-width: 1100px; margin: 0 auto; padding: 28px 20px 120px; }
h1 { margin: 0 0 6px; font-size: 30px; } h2 { margin: 34px 0 2px; font-size: 22px; text-transform: capitalize; color: var(--accent); } p { margin: 0 0 12px; color: #b9c0ca; max-width: 75ch; }
button { font: inherit; color: inherit; background: #ffffff17; border: 0; border-radius: 6px; padding: 7px 13px; cursor: pointer; } button:hover { background: #ffffff2e; } button.main { background: var(--accent); color: #1b130e; font-weight: 600; }
.row { display: grid; grid-template-columns: 150px 1fr; gap: 10px; padding: 6px 0; border-top: 1px solid #ffffff14; } .row > span { color: #b9c0ca; padding-top: 7px; } .takes { display: flex; flex-wrap: wrap; gap: 8px; }
.take { display: flex; border-radius: 6px; overflow: hidden; } .take button { border-radius: 0; } .take .no { padding: 7px 11px; color: #ff9b86; } .take.on button:first-child { background: var(--accent); color: #1b130e; } .take.out { opacity: .5; } .take.out button:first-child { text-decoration: line-through; }
#foot { position: fixed; inset: auto 0 0; background: #1a202b; border-top: 1px solid #ffffff22; padding: 12px 20px; display: flex; gap: 14px; align-items: center; justify-content: center; }
#guess, #doubt { background: #1a202b; border-radius: 10px; padding: 16px; margin: 18px 0; } #guess div, #doubt div { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; } #guess button { text-transform: capitalize; }
</style>
<main><h1>The voices</h1><p>Press a line to hear it as it sounds in the game. Press the cross to turn it down; press again to take that back. At the end, copy the list at the bottom and send it. No machine can tell whether a voice is good, so nothing here counts as finished until you have heard it.</p>
<button class="main" id="run">Play all ten ultimates</button> <button id="foes">The same ten as enemies</button>
<section id="doubt"><b>Please listen to these three</b><p>They are Tully's, and a machine wrote “Ock” for “Och” and “you” for “ye”: does he sound Scottish to you, or just unclear?</p><div></div></section>
<section id="guess"><b>With closed eyes</b> <button id="ask">Play one of them</button> <span id="score"></span><div id="who"></div></section><div id="all"></div></main>
<div id="foot"><span id="n"></span><button class="main" id="copy">Copy what I turned down</button></div>
<script>
const D = ${data}, $ = (i) => document.getElementById(i), out = new Set(JSON.parse(localStorage.getItem('dm-veto') || '[]')), a = new Audio(); let queue = [], lit, want, right = 0, asked = 0;
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; }, boxes = {};
function play(t) { lit?.classList.remove('on'); a.src = 'takes/' + t.name + '.wav'; a.play(); lit = boxes[t.name]; lit.classList.add('on'); }
a.onended = () => { lit?.classList.remove('on'); const t = queue.shift(); if (t) setTimeout(play, 350, t); };
const mark = () => { $('n').textContent = out.size ? out.size + ' turned down' : 'None turned down'; localStorage.setItem('dm-veto', JSON.stringify([...out])); };
for (const who of Object.keys(D.cast)) { const mine = D.sheet.filter((s) => s.who === who); if (!mine.length) continue; $('all').append(el('h2', '', D.shown[who]), el('p', '', D.cast[who]));
  for (const line of Object.keys(D.names)) { const ts = mine.filter((s) => s.line === line); if (!ts.length) continue; const r = el('div', 'row'), box = el('div', 'takes'); r.append(el('span', '', D.names[line]), box); $('all').append(r);
    for (const t of ts) { const b = el('div', 'take' + (out.has(t.name) ? ' out' : '')), go = el('button', '', t.text), no = el('button', 'no', '✕'); no.title = 'Turn it down'; no.setAttribute('aria-label', 'Turn down: ' + t.text); go.onclick = () => { queue = []; play(t); }; no.onclick = () => { out.has(t.name) ? out.delete(t.name) : out.add(t.name); b.classList.toggle('out'); mark(); }; b.append(go, no); box.append(b); boxes[t.name] = b; } } }
// What a machine could not settle. The cross beside the line further down turns it down.
for (const t of D.sheet.filter((s) => /^tully-(hurt-[01]|thanks-1)-/.test(s.name))) { const b = el('button', '', t.text); b.onclick = () => { queue = []; play(t); }; document.querySelector('#doubt div').append(b); }
const row = (line) => { const seen = new Set(), l = D.sheet.filter((s) => s.line === line && !seen.has(s.who) && seen.add(s.who)); queue = l.slice(1); play(l[0]); }; $('run').onclick = () => row('ult'); $('foes').onclick = () => row('foe');
$('ask').onclick = () => { queue = []; const l = D.sheet.filter((s) => s.who !== 'bo' && !['ult', 'foe'].includes(s.line)); want = l[Math.floor(Math.random() * l.length)]; a.src = 'takes/' + want.name + '.wav'; a.play(); };
for (const who of Object.keys(D.cast)) if (who !== 'bo') { const b = el('button', '', D.shown[who]); b.onclick = () => { if (!want) return; asked++; const ok = who === want.who; if (ok) right++; $('score').textContent = (ok ? 'Yes. ' : 'No, that was ' + D.shown[want.who] + '. ') + right + ' of ' + asked; want = undefined; }; $('who').append(b); }
$('copy').onclick = async () => { const t = [...out].join(', ') || 'None turned down'; try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; } catch { prompt('Copy this:', t); } }; mark();
</script></html>`);
console.log(`${dir}/index.html, ${sheet.length} takes`);

import './seachart.css';
import { BODIES, CHART, FRAME, ISLANDS, LAIR, LOOT, ROCKS, SPY, digSite, DRAWN, edgeAt, richLeft, richOf, isUnder, islandAt, isleOn, openWater, rng, windDirection, type Island, type Pose, type Vec3 } from '@dreadmates/shared';
import type { Controls } from './controls.ts';
import type { Fight } from './fight.ts';
import { glimpse, islandLabel, type Goal } from './goal.ts';
import type { Net } from './net.ts';
import type { Spyglass } from './spyglass.ts';
import { C, S } from './timeline.ts';

/** Seconds between drawings while it is open. Nothing on it moves faster than a ship. */
const PACE = 0.12;
const INK = '#3b2414', RED = '#8d1f14', SEA = '#2f5563', GOLD = '#a5670f';
const capital = (s: string): string => s[0].toUpperCase() + s.slice(1);
const far = (d: number): string => `${d < 100 ? Math.round(d) : Math.round(d / 10) * 10} m`;

/**
 * The sea chart. The land is painted once for each size of the window; what moves is drawn over it eight times a second while the chart is open, and never while it is shut.
 * It shows what this player may know and no more: raiders and cargo by the same rule as the eye and the compass, and whatever the crew have marked.
 * The mouse moves a cross over it, and the captain's click sends Bo there. The keys go on working the ship.
 */
export class SeaChart {
  open = false;
  private box = document.createElement('section'); private canvas = document.createElement('canvas'); private cross = document.createElement('i'); private says = document.createElement('p');
  private g = this.canvas.getContext('2d')!;
  private land = document.createElement('canvas');
  /** What the painted land was made for: its width, and whether the black island had its name. */
  private made = '';
  private wait = 0;
  /** Where the cross is, from 0 to 1 each way. */
  private cx = 0.5; private cy = 0.5;
  /** The voyage whose X the crew have been shown, or -1. */
  private shown = -1;
  private net: Net | undefined; private controls: Controls;
  private text = ''; private at = { x: 0, z: 0 };

  constructor(hud: HTMLElement, controls: Controls) {
    this.controls = controls;
    this.box.id = 'chart'; this.box.hidden = true; this.box.setAttribute('aria-label', 'Sea chart');
    this.box.append(this.canvas, this.says, this.cross); hud.append(this.box);
    addEventListener('mousemove', (e) => { if (this.open) this.move(e); });
  }

  show(on: boolean): void {
    if (on === this.open) return;
    this.open = on; this.box.hidden = !on; this.wait = 0;
    this.controls.lean = on ? () => {} : undefined;
    this.controls.point = on ? (button) => { if (button === 0) this.click(); } : undefined;
    if (on) { this.controls.firing = this.controls.warding = false; this.place(); }
  }

  /** A captured mouse only tells how far it went. A free one is where it is. */
  private move(e: MouseEvent): void {
    const { clientWidth: w, clientHeight: h } = this.box;
    if (document.pointerLockElement) {
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.cx += e.movementX / w; this.cy += e.movementY / h;
    } else { const r = this.box.getBoundingClientRect(); this.cx = (e.clientX - r.left) / r.width; this.cy = (e.clientY - r.top) / r.height; }
    this.cx = Math.max(0, Math.min(1, this.cx)); this.cy = Math.max(0, Math.min(1, this.cy));
    this.place(); this.wait = Math.min(this.wait, 0.04);
  }
  private place(): void { this.cross.style.transform = `translate(${(this.cx * this.box.clientWidth).toFixed(1)}px, ${(this.cy * this.box.clientHeight).toFixed(1)}px)`; }
  /** The place in the world under the cross. North is up, and x grows to the west. */
  private under(): { x: number; z: number } { this.at.x = CHART.x - (this.cx * 2 - 1) * CHART.wide; this.at.z = CHART.z - (this.cy * 2 - 1) * CHART.tall; return this.at; }
  private click(): void {
    if (!this.net?.captain) return;
    const { x, z } = this.under();
    this.net.plot(x, z); this.wait = 0;
  }

  update(net: Net, fight: Fight, glass: Spyglass, goal: Goal, ship: Pose, eye: Vec3, sight: number, feet: (i: number) => Vec3, dt: number): void {
    this.net = net;
    if (!this.open || (this.wait -= dt) > 0) return;
    this.wait = PACE;
    const c = this.canvas, v = net.voyage, T = net.timeline.now, w = Math.round(this.box.clientWidth * Math.min(2, devicePixelRatio)), h = Math.round(w * CHART.tall / CHART.wide), id = `${w} ${v.lair}`;
    if (!w) return;
    if (id !== this.made) { this.made = id; c.width = this.land.width = w; c.height = this.land.height = h; paint(this.land.getContext('2d')!, w, h, v.lair); }
    const g = this.g, u = w / 950, k = w / 2 / CHART.wide, X = (x: number) => w / 2 - (x - CHART.x) * k, Y = (z: number) => h / 2 - (z - CHART.z) * k;
    g.drawImage(this.land, 0, 0);
    g.lineCap = g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
    arrow(g, w * 0.115, h * 0.3, windDirection(T[S.t]), u);

    // The X, from when one of us has stood on that beach, for as long as the chest lies under it.
    const chest = v.loot[0], buried = !!chest && chest.kind === LOOT.CHEST && chest.deep && chest.frame === FRAME.LAND;
    if (this.shown !== v.voyage) for (let i = 0; i < BODIES; i++) if (T[S.crew + i * C.size + C.on] === 1 && islandAt(feet(i).x, feet(i).z, 20) === digSite(v.site).isle) this.shown = v.voyage;
    if (buried && this.shown === v.voyage) { const s = digSite(v.site); ink(g, RED, 3.4 * u); cross(g, X(s.x), Y(s.z), 7 * u); }
    else if (goal.title) { ink(g, GOLD, 2.4 * u); g.setLineDash([5 * u, 4 * u]); ring(g, X(goal.x), Y(goal.z), 33 * u); g.setLineDash([]); }

    // Where Bo is taking her.
    const sx = X(ship.x), sy = Y(ship.z), isle = v.bound ? ISLANDS[v.bound - 1] : undefined;
    if (isle || v.toX || v.toZ) {
      const tx = X(isle ? isle.x : v.toX), ty = Y(isle ? isle.z : v.toZ);
      ink(g, RED, 2 * u); g.setLineDash([8 * u, 6 * u]); g.beginPath(); g.moveTo(sx, sy); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      if (!isle) cross(g, tx, ty, 5 * u);
    }
    const reach = Math.min(DRAWN.afloat, sight);
    for (let i = 0; i < v.loot.length; i++) {
      const l = v.loot[i];
      if (l.kind === LOOT.NONE || l.by || l.deep || l.frame !== FRAME.WATER || Math.hypot(l.x - eye.x, l.z - eye.z) > reach) continue;
      g.fillStyle = GOLD; g.fillRect(X(l.x) - 3.5 * u, Y(l.z) - 3.5 * u, 7 * u, 7 * u);
    }
    // What the crew have found out about each island, under its name.
    for (const i of ISLANDS) { const r = v.riches[i.id], what = richOf(r); if (what) label(g, richLeft(r) ? `${what.name}, ${richLeft(r)} left` : `${what.name}, all taken`, X(i.x), Y(i.z) + i.r * k * 1.15 + 42 * u, 14 * u, richLeft(r) ? GOLD : INK); }
    // Our ship, kept on the paper when she is beyond its edge.
    const ex = Math.max(16 * u, Math.min(w - 16 * u, sx)), ey = Math.max(16 * u, Math.min(h - 16 * u, sy));
    hull(g, ex, ey, ship.heading, 11 * u, SEA);
    // Names go down in the order they matter, and one that would lie across another is left out: us, our ship, friends, what is marked, raiders.
    this.names = 0; let on = 0; const own = S.crew + net.slot * C.size, ashore = T[own + C.on] === 1 && T[own + C.frame] !== FRAME.SHIP;
    if (ashore) this.name(g, 'You', X(feet(net.slot).x), Y(feet(net.slot).z) + 14 * u, 13 * u, RED);
    for (let i = 0; i < BODIES; i++) {
      const at = S.crew + i * C.size;
      if (T[at + C.on] !== 1) continue;
      const f = feet(i), me = i === net.slot;
      if (T[at + C.frame] === FRAME.SHIP) { on++; continue; }
      if (!me && !this.afoot(T, at)) continue;
      g.fillStyle = me ? RED : INK; g.beginPath(); g.arc(X(f.x), Y(f.z), (me ? 5 : 4) * u, 0, 7); g.fill();
    }
    if (on || !ashore) this.name(g, ashore ? 'The ship' : 'You', ex, ey + 23 * u, 14 * u, SEA);
    // The mates walk in a crowd: only friends have their names written.
    for (let i = 0; i < BODIES; i++) { const at = S.crew + i * C.size; if (i !== net.slot && !net.isBot(i) && this.afoot(T, at)) this.name(g, net.nameOf(i), X(feet(i).x), Y(feet(i).z) + 14 * u, 13 * u, INK); }
    for (const f of fight.foes) if (f.is(T) === 1 && glimpse(Math.hypot(f.pose.x - eye.x, f.pose.z - eye.z), sight, f.flashed) > 0.3) this.raider(g, X(f.pose.x), Y(f.pose.z), f.pose.heading, u);
    for (const m of glass.marks) {
      if (m.what === SPY.RAIDER) { const f = fight.foes[m.id]; if (f?.is(T) === 1) this.raider(g, X(f.pose.x), Y(f.pose.z), f.pose.heading, u); }
      ink(g, SEA, 2 * u); g.beginPath(); const x = X(m.at.x), y = Y(m.at.z), r = 11 * u; g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke();
      if (m.what !== SPY.ISLAND) this.name(g, glass.name(net, m.what, m.id), x, y - 19 * u, 13 * u, SEA);
    }
    this.tell(net, ship);
  }
  private raider(g: CanvasRenderingContext2D, x: number, y: number, heading: number, u: number): void { hull(g, x, y, heading, 11 * u, RED); this.name(g, 'Raider', x, y + 21 * u, 13 * u, RED); }
  /** Off the ship and to be seen: nobody can say where a mate under water is. */
  private afoot(T: Float64Array, at: number): boolean { return T[at + C.on] === 1 && T[at + C.frame] !== FRAME.SHIP && !(T[at + C.frame] === FRAME.WATER && isUnder({ frame: FRAME.WATER, y: T[at + C.y] })); }
  /** What is written this time: the middle of each name, and half its width and height. */
  private taken = new Float64Array(4 * 24); private names = 0;
  /** Write a name, if there is room for it. */
  private name(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string): void {
    const t = this.taken; g.font = `600 ${size.toFixed(1)}px "Barlow Semi Condensed", serif`;
    const w = g.measureText(text).width / 2 + size * 0.15, h = size * 0.55;
    for (let i = 0; i < this.names; i++) if (Math.abs(t[i * 4] - x) < t[i * 4 + 2] + w && Math.abs(t[i * 4 + 1] - y) < t[i * 4 + 3] + h) return;
    if (this.names < 24) { const i = this.names++ * 4; t[i] = x; t[i + 1] = y; t[i + 2] = w; t[i + 3] = h; }
    label(g, text, x, y, size, colour);
  }

  /** The line at the foot: what is under the cross, and what a click would do. */
  private tell(net: Net, ship: Pose): void {
    const p = this.under(), isle = isleOn(p.x, p.z), at = isle ?? openWater(p.x, p.z, this.at), d = far(Math.hypot(at.x - ship.x, at.z - ship.z)), name = isle ? islandLabel(isle.id, net.voyage.lair) : '';
    const text = net.captain ? isle ? `Click: Bo sails to ${name}, ${d}` : `Click: Bo sails here, ${d}` : isle ? `${capital(name)}, ${d}. The captain sets the course` : `${d} from the ship. The captain sets the course`;
    if (text !== this.text) { this.text = text; this.says.textContent = text; }
  }
}

function ink(g: CanvasRenderingContext2D, colour: string, wide: number): void { g.strokeStyle = colour; g.lineWidth = wide; }
function ring(g: CanvasRenderingContext2D, x: number, y: number, r: number): void { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); }
function cross(g: CanvasRenderingContext2D, x: number, y: number, r: number): void { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
/** Words with the paper showing round them, so they can be read over anything. */
function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, font = '"Barlow Semi Condensed"'): void {
  g.font = `600 ${size.toFixed(1)}px ${font}, serif`; ink(g, '#e6cf9fd9', size * 0.28); g.strokeText(text, x, y); g.fillStyle = colour; g.fillText(text, x, y);
}
/** A ship from above, her bow the way she heads. Angles grow to the left, here as in the world. */
function hull(g: CanvasRenderingContext2D, x: number, y: number, heading: number, r: number, colour: string): void {
  g.save(); g.translate(x, y); g.rotate(-heading);
  g.beginPath(); g.moveTo(0, -r * 1.25); g.quadraticCurveTo(r * 0.75, -r * 0.3, r * 0.5, r); g.lineTo(-r * 0.5, r); g.quadraticCurveTo(-r * 0.75, -r * 0.3, 0, -r * 1.25); g.closePath();
  g.fillStyle = colour; g.fill(); ink(g, '#f0dcae', r * 0.16); g.stroke();
  g.restore();
}
/** The way the wind blows. */
function arrow(g: CanvasRenderingContext2D, x: number, y: number, dir: number, u: number): void {
  g.save(); g.translate(x, y); g.rotate(-dir); ink(g, SEA, 3 * u);
  g.beginPath(); g.moveTo(0, 22 * u); g.lineTo(0, -22 * u); g.moveTo(-8 * u, -12 * u); g.lineTo(0, -22 * u); g.lineTo(8 * u, -12 * u); g.moveTo(-6 * u, 22 * u); g.lineTo(0, 15 * u); g.lineTo(6 * u, 22 * u); g.stroke();
  g.restore(); label(g, 'Wind', x, y + 36 * u, 14 * u, SEA);
}

/** Everything that never moves: the parchment, the islands, the rocks, north and the scale. */
function paint(g: CanvasRenderingContext2D, w: number, h: number, found: boolean): void {
  const u = w / 950, k = w / 2 / CHART.wide, X = (x: number) => w / 2 - (x - CHART.x) * k, Y = (z: number) => h / 2 - (z - CHART.z) * k, random = rng(7);
  g.fillStyle = '#dcc08a'; g.fillRect(0, 0, w, h);
  // Blotches of age, then the fibres.
  for (let i = 0; i < 46; i++) {
    const x = random() * w, y = random() * h, r = (30 + random() * 150) * u, s = g.createRadialGradient(x, y, 0, x, y, r), dark = random() < 0.5;
    s.addColorStop(0, dark ? '#a8793a26' : '#f7e6bb38'); s.addColorStop(1, dark ? '#a8793a00' : '#f7e6bb00'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ink(g, '#7a522014', u);
  for (let i = 0; i < 420; i++) { const x = random() * w, y = random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (8 + random() * 26) * u, y + (random() - 0.5) * 5 * u); g.stroke(); }
  const edge = g.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, w * 0.64);
  edge.addColorStop(0, '#5b330e00'); edge.addColorStop(1, '#5b330ea8'); g.fillStyle = edge; g.fillRect(0, 0, w, h);
  // Two folds.
  for (const x of [w / 3, w * 2 / 3]) { const f = g.createLinearGradient(x - 9 * u, 0, x + 9 * u, 0); f.addColorStop(0, '#5b330e00'); f.addColorStop(0.5, '#5b330e2e'); f.addColorStop(0.55, '#fff2cf40'); f.addColorStop(1, '#fff2cf00'); g.fillStyle = f; g.fillRect(x - 9 * u, 0, 18 * u, h); }
  // Bearings from the rose, right across the sea.
  const rx = w * 0.115, ry = h * 0.13;
  ink(g, '#6b451c2b', u);
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + Math.sin(a) * w * 1.4, ry - Math.cos(a) * w * 1.4); g.stroke(); }
  ink(g, INK, 2 * u); g.strokeRect(9 * u, 9 * u, w - 18 * u, h - 18 * u); ink(g, INK, 0.8 * u); g.strokeRect(14 * u, 14 * u, w - 28 * u, h - 28 * u);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const r of ROCKS) {
    const x = X(r.x), y = Y(r.z), s = Math.max(5 * u, r.r * k * 1.3);
    g.beginPath(); g.moveTo(x - s, y + s * 0.6); g.lineTo(x - s * 0.3, y - s * 0.8); g.lineTo(x + s * 0.2, y - s * 0.1); g.lineTo(x + s * 0.5, y - s * 0.5); g.lineTo(x + s, y + s * 0.6); g.closePath();
    g.fillStyle = '#8f7a5a'; g.fill(); ink(g, INK, 1.2 * u); g.stroke();
  }
  for (const i of ISLANDS) island(g, i, X(i.x), Y(i.z), k, u, islandLabel(i.id, found));
  // The rose.
  g.save(); g.translate(rx, ry);
  for (let i = 0; i < 8; i++) { const r = (i % 2 ? 19 : 32) * u; g.save(); g.rotate(i * Math.PI / 4); g.beginPath(); g.moveTo(0, -r); g.lineTo(5 * u, -5 * u); g.lineTo(0, 0); g.closePath(); g.fillStyle = INK; g.fill(); g.beginPath(); g.moveTo(0, -r); g.lineTo(-5 * u, -5 * u); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#efdcae'; g.fill(); ink(g, INK, 0.8 * u); g.stroke(); g.restore(); }
  g.restore(); label(g, 'N', rx, ry - 43 * u, 21 * u, INK, 'Alegreya');
  // Two hundred metres.
  const s0 = w - 40 * u, s1 = s0 - 200 * k, sy = h * 0.075;
  ink(g, INK, 2 * u); g.beginPath(); g.moveTo(s1, sy - 5 * u); g.lineTo(s1, sy); g.lineTo(s0, sy); g.lineTo(s0, sy - 5 * u); g.stroke(); label(g, '200 m', (s0 + s1) / 2, sy + 12 * u, 13 * u, INK);
}
function island(g: CanvasRenderingContext2D, i: Island, x: number, y: number, k: number, u: number, name: string): void {
  /** Its waterline, `more` drawn units further out. */
  const shore = (more: number): void => { g.beginPath(); for (let n = 0; n <= 72; n++) { const a = n / 72 * Math.PI * 2, r = edgeAt(i, Math.sin(a), Math.cos(a)) * k + more; g.lineTo(x - Math.sin(a) * r, y - Math.cos(a) * r); } g.closePath(); };
  for (const [more, tone] of [[13, '#2f556326'], [8.5, '#2f556347'], [4.5, '#2f556370']] as const) { shore(more * u); ink(g, tone, 1.3 * u); g.stroke(); }
  shore(0); g.fillStyle = i.bleak ? '#544840' : '#c9a55c'; g.fill(); ink(g, INK, 1.8 * u); g.stroke();
  g.save(); g.translate(x, y); g.scale(0.74, 0.74); g.translate(-x, -y); shore(0); g.fillStyle = i.bleak ? '#3a302b' : '#8f9350'; g.fill(); g.restore();
  for (const m of i.hills) {
    const hx = x - m.x * k, hy = y - m.z * k, r = Math.max(4 * u, m.r * k * 0.7);
    g.beginPath(); g.moveTo(hx - r, hy + r * 0.5); g.quadraticCurveTo(hx - r * 0.2, hy - r * 1.5, hx + r, hy + r * 0.5); ink(g, i === LAIR ? '#c3ab8c' : INK, 1.2 * u); g.stroke();
  }
  label(g, capital(name), x, y + i.r * k * 1.15 + 24 * u, 19 * u, INK, 'Alegreya');
}

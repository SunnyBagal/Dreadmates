import { goalIsle, FOR_SALE, maySail, BREATH, isUnder, WRECKS, BAIL, throwsLeft, canPlank, leakage, shutSide, leftBehind, PLANKS, FRAME, GUN, LAIR, LOAD, LOOT, MORTAR, STATION, LEAK, MEN, TRADER_AT, atTrader, clamp, haulage, isBucket, holeInReach, islandAt, islandInSight, worth, reachOf, reloadOf, stationById, windDirection, windKnots, wrapAngle, KNOTS, TRIM_MAX, ITEM, type Handy, type Pose, type ShipDef, type Station, type Vec3 } from '@dreadmates/shared';
import type { Fight } from './fight.ts';
import { goods, sinks } from './goods.ts';
import { glimpse, idles, islandLabel, astray, nearestAfloat, nextGoal, type Goal } from './goal.ts';
import { Bar, bar } from './look.ts';
import type { Net } from './net.ts';
import { C, S } from './timeline.ts';
import { BODIES, HELM, HOOK, HELM_SAYS, RAIDER, foeOf } from '@dreadmates/shared';

const $ = (id: string) => document.getElementById(id)!;

/** Between two things a hint says. */
const GAP = '      ';
/** A labelled bar that only touches the page when its reading changes. */
class Meter {
  private box: HTMLElement;
  private bar: HTMLElement;
  private last = '';
  constructor(id: string) { this.box = $(id); this.bar = this.box.querySelector('b')!; }
  hide(): void { if (this.last !== '') { this.last = ''; this.box.hidden = true; } }
  show(name: string, from: number, to: number, text: string): void {
    const id = `${name}${from.toFixed(2)}${to.toFixed(2)}${text}`;
    if (id === this.last) return;
    this.last = id;
    this.box.hidden = false;
    this.box.firstElementChild!.textContent = name;
    this.box.lastElementChild!.textContent = text;
    this.bar.style.left = `${Math.min(from, to) * 100}%`;
    this.bar.style.width = `${Math.max(0.015, Math.abs(to - from)) * 100}%`;
  }
}

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
/** Compass name of a world direction. North is +z, and angles grow to the left, so east is negative. */
export const pointName = (angle: number): string => POINTS[((Math.round((-angle / Math.PI) * 4) % 8) + 8) % 8];

/** The card turns under a fixed pointer, so the letter in its ring is the way you are looking. The pale arrow on the rim is where the wind blows. */
class Dial {
  private seen = new Map<string, string>();
  /** Something to steer by: a diamond on the rim, red for the enemy, gold for where we are bound, green for a monster, cream for cargo afloat, pale blue for what the crew have spied. `at` is its direction. Pass undefined to hide it. */
  mark(id: 'foe' | 'foe2' | 'goal' | 'beast' | 'cargo' | 'spied', view: number, at: number | undefined, text: string): void {
    this.point(id, view, text ? at : undefined);
    const line = `${id}-line`;
    if (this.seen.get(line) === text) return;
    this.seen.set(line, text);
    $(line).textContent = text;
    $(line).style.display = text ? '' : 'none';
  }
  /** Only the diamond, with no line of its own. */
  point(id: string, view: number, at: number | undefined): void {
    if (at !== undefined) this.set(id, (((view - at) * 180) / Math.PI).toFixed(0), true);
    const key = `${id}-on`, on = at === undefined ? '' : 'on';
    if (this.seen.get(key) === on) return;
    this.seen.set(key, on);
    $(id).style.display = on ? '' : 'none';
  }
  /** Let a mark and its line show only as plainly as this, from 0 to 1. */
  fade(id: string, to: number): void {
    const text = to.toFixed(1), key = `${id}-fade`;
    if (this.seen.get(key) === text) return;
    this.seen.set(key, text);
    $(id).style.opacity = $(`${id}-line`).style.opacity = text;
  }
  private set(id: string, value: string, turn: boolean): void {
    if (this.seen.get(id) === value) return;
    this.seen.set(id, value);
    if (turn) $(id).setAttribute('transform', `rotate(${value})`); else $(id).textContent = value;
  }
  /** `way` is the speed of the ship we are on: our own, or one we have taken. */
  update(view: number, now: Float64Array, way: number): void {
    const wind = windDirection(now[S.t]), deg = (a: number) => (((view - a) * 180) / Math.PI).toFixed(1);
    this.set('card', deg(0), true);
    this.set('wind', deg(wind), true);
    this.set('wind-speed', `${windKnots(now[S.t], now[S.storm]).toFixed(0)} kn`, false);
    this.set('wind-to', `wind to ${pointName(wind)}`, false);
    this.set('ship-speed', `${(way * KNOTS).toFixed(0)} kn`, false);
  }
}

/** Bucketfuls left in her, in words. */
const throws = (wet: number, roomy: number): string => { const n = throwsLeft(Math.min(1, wet), roomy); return `${n} ${n === 1 ? 'bucketful' : 'bucketfuls'}`; };

const ARMS = ['', 'Cutlass', 'Pistol', 'Rifle', 'Spyglass'];
/** Seconds the next thing to do stays up. */
const TOLD = 4;
/** With a raider this near, in metres, nobody wants to hear where to sail next. */
const CLOSE = 250;

/** What to do aboard a raider who has struck. Below, nothing stands in the middle of the view until it is time to go. */
function plunder(net: Net, filling: boolean): string {
  const { frame, y } = net.self;
  if (filling) return 'She is filling! Jump for your own deck';
  if (y < RAIDER.deck - 0.5) return '';
  for (let i = 0; i < net.voyage.loot.length; i++) { const l = net.voyage.loot[i]; if (l.kind && !l.by && l.frame === frame && l.y < RAIDER.deck - 0.5) return 'Take the stairs down to her hold'; }
  return '';
}

/** Short prompts, gauges and the compass. The DOM is only touched when something changes. */
export class Hud {
  private prompt = $('prompt');
  private one = new Meter('gauge');
  private two = new Meter('gauge2');
  private hull = new Bar($('ship'));
  private health = new Bar($('health'));
  private mates = Array.from({ length: BODIES - 1 }, () => { const b = bar('mate-hp', 'Mate'); b.show(false); $('vitals').append(b.box); return b; });
  private air = new Bar($('breath'));
  private leak = '';
  private dial = new Dial();
  private told = '';
  private alarm = '';
  private last = '';
  private started = 0;

  private say(key: string, text: string, key2 = '', text2 = ''): void {
    const id = key + text + key2 + text2;
    if (id === this.last) return;
    this.last = id;
    this.prompt.classList.toggle('on', text !== '');
    if (!text) return;
    const cap = (k: string) => (k ? [Object.assign(document.createElement('kbd'), { textContent: k })] : []);
    // A key named inside the words, as in "W S  climb", is drawn as a key too.
    const words = (t: string) => t.split(/\s{5,}/).flatMap((part, i) => {
      const m = /^((?:[A-Z] )*[A-Z]|Mouse|Click) {2}(.+)$/.exec(part), said = m ? [...m[1].split(' ').flatMap(cap), m[2]] : [part];
      return i ? [GAP, ...said] : said;
    });
    this.prompt.replaceChildren(...key.split(' ').flatMap(cap), ...words(text), ...(key2 ? [GAP, ...cap(key2), ...words(text2)] : []));
  }
  /** Top left while she is leaking: what to do about it, and how long there is to do it. */
  private roomy = 1;
  private warn(open: number, wet: number, leak: number): void {
    let text = '', left = 0;
    if (open && wet < 1) {
      left = Math.ceil((1 - wet) * this.roomy / (leak * LEAK.rate) / 5) * 5;
      text = `${open} ${open === 1 ? 'hole' : 'holes'} below. Patch ${open === 1 ? 'it' : 'them'} or she sinks in ${left >= 60 ? `${Math.floor(left / 60)} min${left % 60 ? ` ${left % 60} s` : ''}` : `${left} s`}.`;
    }
    if (!open && wet >= BAIL.tide && wet < 1) text = `Too much water for the pumps, and she is slow. ${this.bailing ? 'Fill the bucket below, throw it over the side.' : 'The buckets hang on the mast.'} ${throws(wet, this.roomy)} would empty her.`;
    if (text === this.alarm) return;
    this.alarm = text;
    const box = $('alarm');
    box.hidden = !text;
    if (!text) return;
    box.classList.toggle('grave', open > 0 && left <= 45);
    box.firstElementChild!.textContent = !open ? 'Bail her out' : left <= 45 ? 'She is sinking!' : 'Repairs needed';
    // The time to sink stays on one line.
    const at = text.lastIndexOf(' in ') + 4, time = document.createElement('span');
    if (open) { time.style.whiteSpace = 'nowrap'; time.textContent = text.slice(at); box.lastElementChild!.replaceChildren(text.slice(0, at), time); }
    else box.lastElementChild!.textContent = text;
  }
  /** What it was that felled us and what to do about it, if somebody has said. Read while we lie there. */
  private felled = ''; private felledAt = 0;
  fell(why: string): void { this.felled = why; this.felledAt = performance.now(); }
  private bailing = false;
  private gunned = 0; private low = false;
  /** Words lie lower while someone works a station, clear of what they are looking at. */
  private manning(on: boolean): void { if (on !== this.low) { this.low = on; this.prompt.classList.toggle('low', on); } }
  /** At a wheel, a gun or a sail, of our own ship or of one we have taken: how it stands with it, and what the keys do. */
  private work(net: Net, s: Station, d: ShipDef, speed: number, anchor: number, heading: number, loading: readonly number[], dt: number): void {
    const c = net.value('ctl'), c2 = net.value('ctl2');
    if (s.id === STATION.HELM) {
      const v = speed / d.handling.top;
      this.two.show('Speed', 0, Math.min(1, Math.abs(v)), anchor > 0.6 ? 'anchor is down' : v < -0.02 ? 'going astern' : c2 < -0.1 ? 'braking' : v < 0.03 ? 'stopped' : c2 > 0.1 ? v > 0.8 ? 'full sail' : 'gathering speed' : 'running on');
    }
    if (s.id >= STATION.CANNON) {
      // How far she carries as she is laid, over a flat sea.
      const c = d.cannons[s.id - STATION.CANNON], left = loading[s.id - STATION.CANNON], mortar = c.kind === 'mortar', far = mortar ? c2 : reachOf(d, c2, c.y);
      this.two.show('Range', 0, clamp(far / (mortar ? MORTAR.far : GUN.far), 0, 1), `${Math.round(far / 5) * 5} m`);
      this.one.show(mortar ? 'Mortar' : 'Cannon', 0, clamp(1 - left / reloadOf(c), 0, 1), left > 0 ? 'loading' : 'ready');
    }
    else if (s.id === STATION.HELM) this.one.show('Wheel', 0.5, 0.5 + c / 2, Math.abs(c) < 0.04 ? 'straight' : c > 0 ? 'right' : 'left');
    else if (s.id === STATION.SAIL) {
      this.two.hide();
      const off = wrapAngle(windDirection(net.timeline.now[S.t]) - heading - c2 * TRIM_MAX);
      this.one.show('Sail', 0, c, c < 0.05 ? 'furled' : Math.abs(off) < 0.3 ? 'catching the wind' : off > 0 ? 'swing it left (A)' : 'swing it right (D)');
    }
    // At a gun the words would lie right across the target, so they soon go.
    // At the wheel they come to rest under the ship's own compass, and go once they have been read.
    this.gunned += dt; this.manning(true);
    const down = anchor > 0.5, lever: [string, string] = s.id === STATION.HELM ? ['C', down ? 'Raise the anchor' : 'Drop the anchor'] : ['', ''];
    // The anchor is a matter for a ship lying still, or about to.
    if (this.gunned > 8 && s.id === STATION.HELM && (down || Math.abs(speed) < 1.5)) this.say(...lever);
    else if (this.gunned > (s.id >= STATION.CANNON ? 2.5 : s.id === STATION.HELM ? 8 : 1e9)) this.say('', ''); else this.say('F', `Let go      ${s.hint}`, ...lever);
  }
  /** What Bo is up to. */
  private mate(net: Net, now: Float64Array, mine: number): void {
    let held = mine === STATION.HELM ? 'you have the wheel' : '';
    for (let i = 0; i < BODIES; i++) { const at = S.crew + i * C.size; if (i !== net.slot && now[at + C.on] && now[at + C.station] === STATION.HELM && !net.isBot(i)) held = 'a mate has the wheel'; }
    if (net.mate === HELM.GUNNING || (net.mate >= HELM.PATCHING && net.mate !== HELM.BOARDING)) held = '';
    const text = held || (net.mate !== HELM.SAILING && !(net.voyage.bound && (net.mate === HELM.WAITING || net.mate === HELM.CASTING)) ? HELM_SAYS[net.mate] : net.voyage.bound ? `bound for ${islandLabel(net.voyage.bound - 1, net.voyage.lair)}` : net.voyage.toX || net.voyage.toZ ? 'bound for the mark on the map' : `sailing ${pointName(now[S.heading])}`);
    if (text !== this.bo) { this.bo = text; $('bo').textContent = text; }
  }
  private bo = '';
  private bill = { n: 0, gold: 0 };

  private armed = '';
  /** What is in hand. `item` is an ITEM, `loaded` of `room` shots are ready, and `loading` runs from 0 to 1 while reloading. Call it as often as you like. */
  arms(item: number, loaded = 0, room = 0, loading = 0): void {
    const full = Math.round(clamp(loading, 0, 1) * 40), id = `${item} ${loaded} ${room} ${full}`;
    if (id === this.armed) return;
    this.armed = id;
    $('arms').hidden = item === ITEM.HANDS;
    if (item === ITEM.HANDS) return;
    $('arms-name').textContent = ARMS[item];
    const shots = $('shots');
    while (shots.childElementCount > room) shots.lastElementChild!.remove();
    while (shots.childElementCount < room) shots.append(document.createElement('i'));
    for (let i = 0; i < room; i++) shots.children[i].classList.toggle('in', i < loaded);
    shots.setAttribute('aria-label', room ? `${loaded} of ${room} shots loaded` : '');
    const bar = $('reload');
    bar.hidden = full === 0 || full === 40;
    (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${full / 40})`;
  }
  /** The trader's list is open. */
  trading = false;
  private stowed = 0;
  /** Barrels aboard the ship. */
  barrels(n: number): void {
    if (n === this.stowed) return;
    const e = $('barrels');
    e.textContent = `${n}`;
    if (n > this.stowed) this.leap(e);
    this.stowed = n;
  }
  private beast = { text: '', x: 0, z: 0 };
  /** A monster to beware of: a few words, and where it is in the world for the eye on the compass. Empty words clear it. */
  monster(text: string, x = 0, z = 0): void { const b = this.beast; b.text = text; b.x = x; b.z = z; }
  /** The newest thing the crew have marked with the spyglass. */
  spied(view: number, at: number | undefined, text: string): void { this.dial.mark('spied', view, at, text); }
  /** A number that has gone up jumps. */
  private leap(e: HTMLElement): void { e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); }
  private quiet(): void { this.one.hide(); this.two.hide(); }

  private afloat = new Int8Array(3);
  /** What the crew are to do next, and where. The sea chart shows it too. */
  readonly goal: Goal = { title: '', text: '', x: 0, z: 0, place: '' };
  private purse = [-1, -1, -1];
  private task = ''; private telling = 0;
  /** The next thing to do, the gold mark on the compass, and what is in the purse and the larder. */
  private voyage(net: Net, view: number, me: Vec3, ours: Pose, renewed: boolean, dt: number): void {
    const v = net.voyage, g = nextGoal(v.loot, v.site, v.bound, net.slot, net.self.frame, me, ours, this.goal, net.captain, net.timeline.now[S.anchor] > 0.6);
    // Ashore with something to do close by, that comes first. And nobody who has been felled can swim after her.
    if (v.hp[net.slot] > 0 && (net.self.frame !== FRAME.LAND || !g.title || Math.hypot(g.x - me.x, g.z - me.z) > 120)) astray(net.self.frame, me, ours, net.timeline.now[S.flood], g, renewed);
    if (this.task !== g.title + g.text) {
      this.task = g.title + g.text;
      const box = $('task');
      box.hidden = !g.title; box.classList.remove('off');
      this.telling = TOLD;
      box.firstElementChild!.textContent = g.title; box.lastElementChild!.textContent = g.text;
    }
    // It says its piece and goes. The gold mark on the compass stays. Behind the title and the choosing of heroes nobody can read it, so that time does not count.
    if (this.telling > 0 && !$('hud').hidden) {
      this.telling -= dt;
      if (this.telling <= 0) $('task').hidden = true; else if (this.telling < 0.4) $('task').classList.add('off');
    }
    const dx = g.x - me.x, dz = g.z - me.z, far = Math.hypot(dx, dz);
    this.dial.mark('goal', view, g.title ? Math.atan2(dx, dz) : undefined, g.title ? `${g.place[0].toUpperCase()}${g.place.slice(1)} ${far < 20 ? Math.round(far) : Math.round(far / 10) * 10} m` : '');
    [v.gold, v.food, v.planks].forEach((n, i) => {
      if (this.purse[i] === n) return;
      const e = $(['gold', 'food', 'planks'][i]);
      e.textContent = `${n}`;
      if (this.purse[i] >= 0 && n > this.purse[i]) this.leap(e);
      this.purse[i] = n;
    });
    let stowed = 0;
    for (let i = 0; i < v.loot.length; i++) { const l = v.loot[i]; if (l.frame === FRAME.SHIP && (l.kind === LOOT.BARREL || l.kind === LOOT.POWDER)) stowed++; }
    this.barrels(stowed);
    const eat = net.hp < 100 && net.hp > 0 && v.food > 0 && !net.self.load;
    if (eat === $('eat').hidden) $('eat').hidden = !eat;
  }
  /** What F, or E, would do here. True if there was something to say. */
  private offer(net: Net, h: Handy, ours: Pose, at: Vec3): boolean {
    const now = net.timeline.now;
    if (!h.act && net.self.load === LOAD.BUCKET && now[S.flood] > 0.02) { this.say('', `Fill the bucket below, in the hold      ${throws(now[S.flood], net.ship.roomy)} to go`); return true; }
    if (net.self.load === LOAD.BUCKET_FULL && h.act !== 'throw') { this.say('', net.self.y > net.ship.deck - 0.6 ? 'Face the side of the ship to throw it over' : 'Take it up on deck and throw it over the side'); return true; }
    const v = net.voyage, a = v.loot[h.item], load = net.self.load, thing = goods(load).the, down = sinks(load);
    const list = this.trading ? 'Close his list' : 'See what he sells';
    switch (h.act) {
      case 'bucket': this.say('F', now[S.flood] > 0.02 && now[S.flood] < 1 ? `Take a bucket      ${throws(now[S.flood], net.ship.roomy)} to empty her` : 'Take a bucket'); return true;
      case 'fill': this.say('F', `Fill the bucket      ${throws(now[S.flood], net.ship.roomy)} to go`); return true;
      case 'throw': this.say('F', `or click      Throw the water over the side      ${throws(now[S.flood], net.ship.roomy)} to go`); return true;
      case 'hang': this.say('F', 'Hang the bucket back up'); return true;
      case 'climb': this.say('F', load ? `Carry ${thing} aboard` : 'Climb aboard'); return true;
      case 'rescue':
        // A diver has better things to read.
        if (net.self.frame === FRAME.WATER && net.self.y < -3) return false;
        // Asked while there is no ship: it is kept until the next one comes.
        if (v.busy[net.slot] === 4) this.say('', 'You will be aboard the next ship as soon as she is here'); else this.say('F', now[S.flood] >= 1 ? 'Return on the next ship' : 'Return to your ship');
        return true;
      case 'ashore': this.say('F', load ? `Carry ${thing} ashore` : 'Step ashore'); return true;
      case 'stow': this.say('F', `Stow the planks below      ${v.planks} of ${PLANKS.most} in the store`); return true;
      case 'drop': this.say('F', net.self.frame === FRAME.WATER ? leftBehind(FRAME.WATER, Math.hypot(ours.x - at.x, ours.z - at.z), now[S.flood]) ? `Let go of ${thing} and return ${now[S.flood] >= 1 ? 'on the next ship' : 'to your ship'}${down ? '. It will sink' : ''}` : `Let go of ${thing}${down ? '. It will sink' : ''}` : `Put ${thing} down`); return true;
      case 'trade': if (this.trading) this.say(maySail(v.fleet, FOR_SALE) ? '1 2 3' : '1 2 3 4', 'Buy', 'F', 'Close'); else this.say('F', 'See what he sells'); return true;
      case 'sell': this.say('F', `Sell for ${worth(load, v.voyage)} gold`, 'Tab', list); return true;
      case 'sellall': {
        const b = haulage(v.loot, ours, v.voyage, this.bill);
        this.say('F', `Sell ${b.n === 1 ? 'one more thing' : `the other ${b.n} things`} from the ship for ${b.gold} gold`, 'Tab', list);
        return true;
      }
      case 'guarded': this.say('', `Beat her crew, and ${goods(a.kind).the} ${a.kind === LOOT.PLANKS ? 'are' : 'is'} yours`); return true;
      case 'lift': this.say('F', goods(a.kind).lift); return true;
      case 'hook': this.say('F', `Hook the floating ${goods(a.kind).afloat}`); return true;
      case 'dig': case 'haul':
        // A breath between finds, to see what came up.
        if (a.work < 0) { this.one.hide(); this.say('', 'Something else is down there. Hold on.'); return true; }
        this.one.show(h.act === 'dig' ? 'Digging' : 'Hauling', 0, a.work, a.work > 0.55 ? 'nearly there' : a.work > 0 ? 'keep at it' : '');
        this.say('F', h.act === 'dig' ? (h.item ? 'Hold to dig deeper' : 'Hold to dig') : `Hold to haul up ${goods(a.kind).the}`);
        return true;
      default: return false;
    }
  }

  update(net: Net, handy: Handy, me: Vec3, view: number, fight: Fight, ours: Pose, eye: Vec3, sight: number, dt: number): void {
    const p = net.self, now = net.timeline.now, d = net.ship;
    this.started += dt;
    const sailed = fight.foes.find((f) => f.ours && f.by);
    this.dial.update(view, now, now[sailed ? S.fspeed + sailed.o : S.speed]);
    this.voyage(net, view, me, ours, fight.renewed > 0, dt);
    const v = net.voyage;
    // The black island is on no chart: it shows once the crew have been there, or while it is close.
    const wide = Math.hypot(LAIR.x - me.x, LAIR.z - me.z), known = v.lair && wide > LAIR.r + 10;
    this.monster(known || (wide < 260 && wide > LAIR.r + 10) ? `${v.lair ? LAIR.name : 'Unknown island'} ${Math.round(wide / 10) * 10} m` : '', LAIR.x, LAIR.z);
    // Dark or haze that hides a raider from the eye hides her here too, and she fades in and out with it.
    for (const f of fight.foes) {
      const { o } = f, mark = f.id ? 'foe2' : 'foe', dx = now[S.fx + o] - eye.x, dz = now[S.fz + o] - eye.z, plain = f.is(now) === 0 || f.ours && f.by ? 0 : glimpse(Math.hypot(dx, dz), sight, f.flashed);
      if (plain === 0) { this.dial.mark(mark, view, undefined, ''); continue; }
      const hurt = now[S.fflood + o];
      this.dial.fade(mark, plain);
      this.dial.mark(mark, view, Math.atan2(dx, dz), hurt >= 1 ? `${f.ours ? 'Your prize' : 'Raider'} sinking` : `${f.ours ? 'Your prize' : 'Raider'} ${Math.round(Math.hypot(dx, dz) / 5) * 5} m${hurt > 0.02 ? `, ${Math.round(hurt * 100)}% flooded` : ''}`);
    }
    // What is afloat to be hooked: the nearest in words, and the two after it as smaller diamonds.
    const near3 = nearestAfloat(v.loot, me, this.afloat, fight.prizes);
    for (let k = 0; k < 3; k++) {
      const a = p.frame === FRAME.LAND ? undefined : v.loot[near3[k]], at = a && Math.atan2(a.x - me.x, a.z - me.z);
      if (k === 0) this.dial.mark('cargo', view, at, a ? `${a.deep ? 'Sunken' : 'Floating'} ${goods(a.kind).afloat} ${Math.round(Math.hypot(a.x - me.x, a.z - me.z))} m` : '');
      else this.dial.point(k === 1 ? 'cargo-2' : 'cargo-3', view, at);
    }
    const beast = this.beast;
    this.dial.mark('beast', view, beast.text ? Math.atan2(beast.x - eye.x, beast.z - eye.z) : undefined, beast.text);
    const word = net.hushed ? 'No word from the ship. Waiting for the line to come back.' : fight.news;
    if (word !== this.told) { this.told = word; $('news').textContent = this.told; $('news').classList.toggle('on', this.told !== ''); if (word) $('news').classList.toggle('long', word.length > 80); }
    let open = 0;
    for (let i = 0; i < net.holes.length; i++) if (net.holes[i].open) open++;
    const wet = now[S.flood], hp = net.hp;
    // Breath is only of interest while there is less than a full one.
    const air = net.breath, short = air <= BREATH.low && isUnder(p);
    this.air.show(air < 1); this.air.set(air);
    if (short === $('gasp').hidden) $('gasp').hidden = !short;
    const water = Math.round(clamp(wet, 0, 1) * 100);
    this.hull.set(net.voyage.hull); this.hull.water(wet); this.health.set(hp / 100);
    const hers = sailed ? Math.round(now[S.fflood + sailed.o] * 100) : 0;
    const why = wet >= 1 ? 'going down' : open ? `${open} ${open === 1 ? 'hole' : 'holes'} below` : wet >= BAIL.tide ? 'bail her out' : wet > 0.01 ? 'pumping out' : '', leak = hers > 0 ? `${hers}% water in the ship you took` : why && `${water}% water, ${why}`;
    if (leak !== this.leak) { this.leak = leak; const e = $('water'); e.hidden = !leak; e.textContent = leak; }
    let crew = 0;
    for (let i = 0; i < BODIES; i++) if (i !== net.slot && now[S.crew + i * C.size + C.on]) {
      const hp = net.voyage.hp[i] ?? 100, bot = net.isBot(i);
      // Bo's own bar is only of interest while he is hurt.
      if (bot && hp >= 100) continue;
      const b = this.mates[crew++]; b.show(true); b.set(hp / 100); b.name(net.nameOf(i) || (net.crewSize > 2 ? `Mate ${i + 1}` : 'Mate'));
    }
    for (let i = 0; i < this.mates.length; i++) if (i >= crew) this.mates[i].show(false);
    this.bailing = isBucket(p.load);
    this.roomy = net.ship.roomy;
    this.warn(open, wet, leakage(net.holes, net.voyage.hull, shutSide(net.voyage.works)));
    this.mate(net, now, p.station);
    if (p.station === STATION.DOWN) { this.quiet(); return this.say('', wet >= 1 ? 'Knocked out. You will wake on the next ship.' : `${this.felled || 'Knocked out.'}${this.felled ? '\n' : ' '}You will be back on your feet in a moment.`); }
    // The word of it may come a moment before we are seen to fall.
    if (this.felled && performance.now() - this.felledAt > 1000) this.felled = '';
    if (p.frame !== FRAME.SHIP) this.manning(false);
    if (wet >= 1 && p.frame === FRAME.SHIP) { this.quiet(); this.manning(false); return wet < 1.8 ? this.say('Space', 'Swim for it, or stay with her to the end') : this.say('', ''); }
    if (p.frame === FRAME.WATER) {
      this.quiet();
      if (this.offer(net, handy, ours, me)) return;
      if (wet >= 1) this.say('', 'Swim clear. A new ship is on its way.');
      else if (net.self.y < -2.4) this.say('C', 'down', 'Space', WRECKS.some((w) => Math.hypot(me.x - w.x, me.z - w.z) < 24) ? 'up      There is a wreck here. Look inside it' : 'up      You swim the way you look');
      else this.say('', islandAt(me.x, me.z, 12) ? 'Swim for the beach, or at the ship. Hold W and you climb her side' : 'Swim at the ship and hold W to climb her side. C dives');
      return;
    }
    if (p.station === STATION.ROPE) { this.quiet(); return this.say('Space', 'Let go', p.hook === HOOK.SWING ? 'Q' : '', 'Hold to reel in      W A S D  swing'); }
    const her = net.voyage.foes[foeOf(p.frame)];
    if (her) {
      const { o, loading } = fight.foes[foeOf(p.frame)], s = stationById(RAIDER, p.station), at = handy.act === 'station' && handy.station;
      if (s && s.id !== STATION.CLIMB_MAST) return this.work(net, s, RAIDER, now[S.fspeed + o], her.ship?.anchor ?? 0, now[S.fheading + o], loading, dt);
      this.gunned = 0; this.quiet();
      if (s) return this.say('F', `Let go      ${s.hint}`);
      if (at) return this.say('F', at.id === STATION.CAPSTAN ? ((her.ship?.anchor ?? 0) > 0.5 ? 'Raise the anchor' : 'Drop the anchor') : her.ours || at.id === STATION.CLIMB_MAST ? at.name : `${at.name}, and make her yours`);
      if (this.offer(net, handy, ours, me)) return;
      return this.say('', her.is === 3 ? plunder(net, fight.foes[foeOf(p.frame)].filling) : her.men & MEN.all ? 'Cut down her crew and she strikes her colours' : '');
    }
    if (p.frame === FRAME.LAND) {
      this.quiet();
      if (this.offer(net, handy, ours, me)) return;
      if (atTrader(me.x, me.z) || Math.hypot(me.x - TRADER_AT.x, me.z - TRADER_AT.z) < 5) return this.say('', '“Bring me a chest, or anything you fish out of the sea. I sell fruit, planks and powder.”');
      const isle = islandAt(me.x, me.z);
      if (isle && Math.hypot(now[S.x] - me.x, now[S.z] - me.z) > 110 && net.voyage.bound !== isle.id + 1) return this.say('T', 'Call Bo to bring the ship here');
      return this.say('', '');
    }
    const s = stationById(d, p.station);
    if (!s) this.manning(false);
    if (s?.id === STATION.CLIMB_MAST) { this.quiet(); return this.say('F', `Let go      ${s.hint}`); }
    if (s) {
      return this.work(net, s, d, now[S.speed], now[S.anchor], now[S.heading], fight.loading, dt);
    }
    this.gunned = 0;
    const hole = holeInReach(net.holes, { x: net.value('x'), y: net.value('y'), z: net.value('z') });
    if (hole) { this.two.hide(); this.one.show('Patch', 0, hole.mend, hole.mend > 0 ? 'hammering' : 'leaking'); const how = `Hold to patch the hole${net.voyage.planks ? '' : ' with scrap. Slow work'}`; return handy.act === 'fill' ? this.say('R', how, 'F', 'Fill the bucket') : this.say('R', how); }
    if (canPlank(d, p, net.voyage.hull, net.voyage.planks) && !handy.act) {
      const n = net.voyage.planks, done = net.voyage.repair;
      this.two.hide(); this.one.show('Hull', 0, net.voyage.hull, `${Math.round(net.voyage.hull * 100)}% sound`);
      return this.say('R', done > 0 ? `Nailing a new plank      ${Math.round(done * 100)}%` : `Hold to nail on a new plank      ${n} left`);
    }
    this.quiet();
    // Looking at an island: Bo can take her there.
    const at = now[S.anchor] > 0.6 ? islandAt(now[S.x], now[S.z], 32) : undefined, isle = islandInSight(me.x, me.z, view, goalIsle(net.voyage.loot, net.voyage.site), at), moored = isle !== undefined && isle === at;
    const there = isle && !moored && net.voyage.bound !== isle.id + 1 && !fight.foes.some((f) => f.is(now) === 1) ? `Sail to ${islandLabel(isle.id, net.voyage.lair)}` : '';
    const near = handy.act === 'station' ? handy.station : undefined;
    if (near) {
      if (near.id < STATION.CLIMB_PORT) for (let i = 0; i < BODIES; i++) {
        const at = S.crew + i * C.size;
        if (i !== net.slot && now[at + C.on] && now[at + C.station] === near.id && !net.isBot(i)) return this.say('', 'A mate has this');
      }
      return this.say('F', near.id === STATION.CAPSTAN ? (now[S.anchor] > 0.5 ? 'Raise the anchor' : 'Drop the anchor') : near.name, there && 'T', there);
    }
    if (this.offer(net, handy, ours, me)) return;
    if (open && p.y > d.deck - 0.6) this.say('', 'Water is coming in. Go down the hatch and patch the holes.');
    else if (there) this.say('T', there);
    // Not when she lies at the island the mark is on: the task says what to do there. Nor at the lair, in the middle of that fight, nor with a raider close.
    else if (now[S.anchor] > 0.6 && this.started > 2 && !fight.foes.some((f) => f.is(now) === 1 && Math.hypot(now[S.fx + f.o] - me.x, now[S.fz + f.o] - me.z) < CLOSE) && !(this.goal.title && islandAt(this.goal.x, this.goal.z, 0) === islandAt(now[S.x], now[S.z], 20)) && islandAt(now[S.x], now[S.z], 20) !== LAIR) this.say('', 'Find the gold mark on the compass, look that way and press T. Bo will take her there.');
    else if (idles(now[S.anchor], now[S.sail], now[S.speed], net.mate)) this.say('', 'The anchor is up. Take the wheel and hold W.');
    else this.say('', '');
  }
}

// THROWAWAY. One sea shared by many crews, only to find out what it costs. The game does not use it and should not grow from it.
// Moving, sailing, waves, firing, hits, digging and mending are the game's own functions, and the synced classes are the game's own.
// Left out: raiders, Bo, swords and guns, monsters, and boarding. Each would cost more on top.
import { Room } from '../../server/node_modules/@colyseus/core/build/index.mjs';
import { Encoder, StateView, schema, t } from '../../server/node_modules/@colyseus/schema/build/index.mjs';
import {
  BTN, CUTTER, FRAME, HELM_SAIL, HOLES, HP, GUN, LEAK, LOOT, MAX_CREW, PATCH_MS, PLAYER, STATION, Sea, TICK_RATE, WADE, approach, ballAt, deckHeight, digSite, groundHeight, holeFor, holeInReach,
  hullHalfWidth, inRock, isClimbing, landFloor, launch, railTop, shipPose, shipToWorld, shipsApart, siteCount, stepFlood, stepPlayer, stepShip, sweepShip, worldToShip,
} from '@dreadmates/shared';
import { freshShip } from '../../server/src/battle.ts';
import { Haul } from '../../server/src/haul.ts';
import { HoleSchema, InputSchema, LootSchema, PlayerSchema, ShipSchema } from '../../server/src/schema.ts';

// A hundred players do not fit in the default 16 KB: it overflowed, warned, and had to grow while running.
Encoder.BUFFER_SIZE = 256 * 1024;

/** Ships and people come into view inside the first distance and leave it beyond the second, in metres. */
const NEAR = { in: 250, out: 300 };
/** How often views are looked over, and how often everyone is told roughly where every sail is, in steps. */
const LOOK = 15, HORIZON = 15;
const d = CUTTER;

const Crewman = PlayerSchema.extend({ crew: t.uint8() }, 'Crewman');
const Vessel = schema({
  id: t.uint8(), ship: ShipSchema, holes: t.array(HoleSchema), hp: t.array('uint8'), busy: t.array('uint8'), loot: t.array(LootSchema),
  gold: t.uint32(), food: t.uint8(), voyage: t.uint8(), site: t.uint8(),
}, 'Vessel');
const Everything = schema({ t: t.float64(), storm: t.float32(), ships: t.map(Vessel), players: t.map(Crewman) }, 'Everything');
const Nearby = schema({ t: t.float64(), storm: t.float32(), ships: t.map(Vessel).view(), players: t.map(Crewman).view() }, 'Nearby');

/**
 * `mode`: all sends everything to everyone. near gives each crew one view of what is close to any of them, shared by the four.
 * near1 gives each player a view of their own. `layout`: spread fills the whole sea, crowd puts every ship in one battle.
 */
export function worldRoom({ mode = 'all', layout = 'spread', players = 100 }) {
  const count = Math.ceil(players / 4), tally = { fired: 0, struck: 0, sunk: 0, dug: 0, looks: 0, shipsSeen: 0, peopleSeen: 0, horizonBytes: 0 };
  return class World extends Room {
    static tally = { reset() { for (const k in tally) tally[k] = 0; }, read: () => ({ ...tally, shipsSeen: tally.shipsSeen / tally.looks || 0, peopleSeen: tally.peopleSeen / tally.looks || 0 }) };
    maxClients = players; patchRate = PATCH_MS; autoDispose = false;
    state = new (mode === 'all' ? Everything : Nearby)();
    inputs = this.defineInput(InputSchema, { bufferMaxSize: 64, sanitize: { mx: [-1, 1], mz: [-1, 1] } });
    sea = new Sea(); crews = []; shots = []; ids = 0; ticks = 0; v = { x: 0, y: 0, z: 0 }; hit = { x: 0, y: 0, z: 0 };
    chart = new Uint8Array(count * 7); chartView = new DataView(this.chart.buffer);

    onCreate() {
      this.state.t = 100; this.state.storm = 1;
      for (let i = 0; i < count; i++) {
        const s = new Vessel(), sim = freshShip();
        s.id = i; s.ship = new ShipSchema();
        for (let k = 0; k < HOLES; k++) { const h = new HoleSchema(); h.x = h.y = h.z = h.mend = 0; h.open = false; s.holes.push(h); }
        for (let k = 0; k < MAX_CREW; k++) s.hp.push(HP.full);
        // A sunflower's seeds: evenly spread, whatever the number.
        const g = i * 2.39996, far = (layout === 'crowd' ? 140 : 1000) * Math.sqrt((i + 0.5) / count);
        Object.assign(sim, { x: Math.sin(g) * far, z: Math.cos(g) * far, heading: g, anchor: 0, sail: 1, speed: 6 });
        const c = { i, s, sim, pose: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0 }, men: new Map(), clients: [], loaded: d.cannons.map(() => 0), extra: 0, view: new StateView(), seen: new Set(), down: new Float32Array(MAX_CREW) };
        // The game's own loot rules, told that this ship is the whole voyage.
        const say = (type, m) => { if (m === 'dug') tally.dug++; this.tell(type, type === 'news' ? { t: this.state.t, id: m } : m, sim.x, sim.z); }, st = this.state;
        c.haul = new Haul({ loot: s.loot, busy: s.busy, hp: s.hp, players: c.men, get t() { return st.t; },
          get gold() { return s.gold; }, set gold(v) { s.gold = v; }, get food() { return s.food; }, set food(v) { s.food = v; },
          get voyage() { return s.voyage; }, set voyage(v) { s.voyage = v; }, get site() { return s.site; }, set site(v) { s.site = v; } }, d, say);
        shipPose(d, sim, 0, this.sea, c.pose);
        this.crews.push(c); this.copy(s.ship, sim); this.state.ships.set(String(i), s);
      }
      this.setFixedTimestep((ctx) => this.step(ctx.dt), TICK_RATE);
    }
    onJoin(client, { crew, slot }) {
      const c = this.crews[crew], p = new Crewman();
      p.crew = crew; p.slot = slot;
      p.yaw = p.pitch = p.ctl = p.ctl2 = p.held = p.load = 0;
      c.men.set(client.sessionId, p); c.clients.push(client);
      this.post(c, p);
      this.state.players.set(client.sessionId, p);
      if (mode === 'all') return;
      client.view = mode === 'near1' ? new StateView() : c.view;
      client.userData = { p, seen: mode === 'near1' ? new Set() : c.seen };
      this.see(client.view, client.userData.seen, c.s, true); this.see(client.view, client.userData.seen, p, true);
    }
    onLeave(client) { for (const c of this.crews) { c.men.delete(client.sessionId); c.clients = c.clients.filter((o) => o !== client); } this.state.players.delete(client.sessionId); }

    /** Everyone to work: the wheel, a gun, the deck. The fourth hand of one crew in five is ashore, digging. */
    post(c, p) {
      const at = d.spawns[p.slot];
      p.vx = p.vy = p.vz = 0; p.grounded = true; p.frame = FRAME.SHIP; p.x = at.x; p.y = d.deck; p.z = at.z;
      p.station = p.slot === 0 ? STATION.HELM : p.slot === 1 ? STATION.CANNON : STATION.NONE;
      if (layout === 'spread' && p.slot === 3 && c.i % 5 === 0) { const s = digSite(c.s.site); p.frame = FRAME.LAND; p.x = s.x + 0.8; p.z = s.z; p.y = landFloor(p.x, p.z, 9, 9); }
    }
    copy(a, b) { a.x = b.x; a.z = b.z; a.heading = b.heading; a.speed = b.speed; a.flood = b.flood; a.wheel = b.wheel; a.sail = b.sail; a.trim = b.trim; a.anchor = b.anchor; a.pace = b.pace; }
    /** Shots and news go to everyone, or only to crews near enough to care. */
    tell(type, m, x, z) {
      if (mode === 'all') return this.broadcast(type, m);
      for (const c of this.crews) if (Math.hypot(c.sim.x - x, c.sim.z - z) < NEAR.out) for (const k of c.clients) k.send(type, m);
    }

    step(dt) {
      const st = this.state, crews = this.crews;
      st.t += dt; this.sea.set(st.t, st.storm); this.ticks++;
      for (const c of crews) {
        const s = c.s, sim = c.sim;
        for (const [id, p] of c.men) {
          let n = 0;
          for (const i of this.inputs.get(id)) {
            const pressed = i.buttons & ~p.held;
            stepPlayer(d, p, i, dt);
            if (p.station === STATION.NONE && p.frame === FRAME.SHIP && i.buttons & BTN.MEND) { const h = holeInReach(s.holes, p); if (h && (h.mend += dt * (1 / LEAK.mend + 0.25)) >= 1) { h.open = false; h.mend = 0; } }
            c.haul.work(p, i.buttons, pressed, c.pose, this.sea, dt);
            const gun = p.station - STATION.CANNON;
            if (i.buttons & BTN.FIRE && d.cannons[gun] && c.loaded[gun] <= 0) this.fire(c, gun, p.ctl, p.ctl2);
            if (++n >= 4) break;
          }
          if (p.station === STATION.HELM) { sim.wheel = p.ctl; sim.pace = p.ctl2; }
        }
        if (sim.pace > 0.1) sim.sail = approach(sim.sail, 1, HELM_SAIL.out * dt);
        for (let g = 0; g < c.loaded.length; g++) c.loaded[g] = Math.max(0, c.loaded[g] - dt);
        stepShip(d, sim, st.t, st.storm, dt);
        shipPose(d, sim, sim.turn, this.sea, c.pose);
      }
      for (let i = 0; i < crews.length; i++) for (let j = i + 1; j < crews.length; j++) {
        const a = crews[i].sim, b = crews[j].sim, dx = a.x - b.x, dz = a.z - b.z;
        if (dx * dx + dz * dz < 900) shipsApart(d, a, d, b);
      }
      this.fly(dt);
      for (const c of crews) {
        const s = c.s, sim = c.sim;
        let open = 0;
        for (const h of s.holes) if (h.open) { open++; if (h.mend > 0) h.mend = Math.max(0, h.mend - dt * 0.25); }
        sim.flood = stepFlood(sim.flood, open, dt);
        // A lost ship is mended on the spot, so the fight never thins out.
        if (sim.flood >= 1) { tally.sunk++; sim.flood = 0; for (const h of s.holes) { h.open = false; h.mend = 0; } }
        c.haul.step(sim, c.pose, dt);
        for (const p of c.men.values()) {
          if (s.hp[p.slot] <= 0) { p.station = STATION.DOWN; if ((c.down[p.slot] -= dt) <= 0) { s.hp[p.slot] = HP.full; this.post(c, p); } }
          this.changeFrame(c, p);
          // Ashore with the chest up: a new one is buried. Washed off the deck: back to work after a while.
          if (p.frame === FRAME.LAND && !c.haul.chest.deep) { c.haul.bury((s.site + 1) % siteCount); this.post(c, p); }
          if (p.frame === FRAME.WATER && this.ticks % 300 === 0) this.post(c, p);
        }
        this.copy(s.ship, sim);
      }
      if (mode === 'all') return;
      if (this.ticks % LOOK === 0) this.look();
      if (this.ticks % HORIZON === 0) this.horizon();
    }
    fire(c, gun, traverse, range) {
      c.loaded[gun] = GUN.reload; tally.fired++;
      const s = { id: ++this.ids, ship: c.i, gun, t: this.state.t, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
      launch(d, c.pose, gun, traverse, range, s);
      this.shots.push({ s, age: 0 });
      this.tell('fire', s, s.x, s.z);
    }
    fly(dt) {
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const shot = this.shots[i], s = shot.s, from = shot.age, to = (shot.age += dt), p = ballAt(s, to, this.v);
        let k = '', struck;
        for (const c of this.crews) {
          if (c.i === s.ship || Math.abs(c.sim.x - p.x) > 22 || Math.abs(c.sim.z - p.z) > 22) continue;
          if (sweepShip(d, c.pose, s, from, to, this.hit) >= 0) { k = 'ship'; struck = c; break; }
        }
        if (!k && inRock(p)) k = 'rock';
        if (!k && p.y < this.sea.height(p.x, p.z)) k = 'sea';
        if (!k && to < 9) continue;
        this.shots.splice(i, 1);
        const at = struck ? this.hit : p;
        this.tell('hit', { id: s.id, t: s.t + to, k: k || 'sea', ship: struck ? struck.i : -1, x: at.x, y: at.y, z: at.z }, p.x, p.z);
        if (!struck) continue;
        tally.struck++;
        const h = struck.s.holes.find((o) => !o.open);
        if (h) { holeFor(d, at.x, at.z, Math.random(), this.v); h.x = this.v.x; h.y = this.v.y; h.z = this.v.z; h.mend = 0; h.open = true; }
        for (const o of struck.men.values()) {
          if (o.frame !== FRAME.SHIP || Math.hypot(o.x - at.x, o.y + 0.9 - at.y, o.z - at.z) > HP.radius) continue;
          const hp = struck.s.hp[o.slot] = Math.max(0, struck.s.hp[o.slot] - HP.blast);
          if (!hp && struck.down[o.slot] <= 0) struck.down[o.slot] = HP.down;
        }
      }
    }
    /** The room's own rules for going between deck, water and shore, without the hand-over of speed. */
    changeFrame(c, p) {
      if (p.frame === FRAME.SHIP) {
        if (isClimbing(p.station) || (Math.abs(p.x) <= hullHalfWidth(d, p.z) + 0.15 && p.z >= d.stern && p.z <= d.bow)) return;
        const w = shipToWorld(c.pose, p.x, p.y, p.z, this.v), y = w.y - this.sea.height(w.x, w.z), land = landFloor(w.x, w.z, w.y) > WADE.float;
        if (!land && (p.y > railTop(d, p.z) || y > 0.1)) return;
        p.frame = land ? FRAME.LAND : FRAME.WATER; p.x = w.x; p.y = land ? w.y : y; p.z = w.z; p.station = STATION.NONE; p.grounded = false;
      } else if (p.frame === FRAME.LAND) {
        if (p.y < -0.9 && landFloor(p.x, p.z, p.y) < WADE.float) { p.frame = FRAME.WATER; p.y -= this.sea.height(p.x, p.z); p.grounded = false; return; }
        if (p.vy > 0 || p.grounded) return;
        const l = worldToShip(c.pose, p.x, p.y, p.z, this.v);
        if (l.z < d.stern + 0.4 || l.z > d.bow - 0.8 || Math.abs(l.x) > hullHalfWidth(d, l.z) - 0.25 || l.y < deckHeight(d, l.z) - 0.6) return;
        p.frame = FRAME.SHIP; p.x = l.x; p.y = l.y; p.z = l.z;
      } else if (groundHeight(p.x, p.z) > WADE.stand) { p.frame = FRAME.LAND; p.y += this.sea.height(p.x, p.z); }
      else {
        const l = worldToShip(c.pose, p.x, p.y + this.sea.height(p.x, p.z), p.z, this.v), w = hullHalfWidth(d, l.z) + PLAYER.radius + 0.1;
        if (l.z > d.stern && l.z < d.bow && Math.abs(l.x) < w && l.y < 2.5) { const push = (l.x < 0 ? -1 : 1) * 0.1; p.x += Math.cos(c.sim.heading) * push; p.z -= Math.sin(c.sim.heading) * push; }
      }
    }

    see(view, seen, o, on) { if (on === seen.has(o)) return; if (on) { view.add(o); seen.add(o); } else { view.remove(o); seen.delete(o); } }
    /** Bring what is near into each view, and let go of what is not. Someone aboard goes with their ship; anyone else counts by themselves. */
    look() {
      const all = (view, seen, c, men) => {
        const spots = [c.sim];
        for (const p of men) if (p.frame !== FRAME.SHIP) spots.push(p);
        const near = (x, z, was) => { const r = was ? NEAR.out : NEAR.in; for (const s of spots) if ((s.x - x) ** 2 + (s.z - z) ** 2 < r * r) return true; return false; };
        let ships = 0, people = 0;
        for (const o of this.crews) {
          const with_ = o === c || near(o.sim.x, o.sim.z, seen.has(o.s));
          this.see(view, seen, o.s, with_);
          if (with_) ships++;
          for (const p of o.men.values()) { const on = o === c || (p.frame === FRAME.SHIP ? with_ : near(p.x, p.z, seen.has(p))); this.see(view, seen, p, on); if (on) people++; }
        }
        tally.looks++; tally.shipsSeen += ships; tally.peopleSeen += people;
      };
      for (const c of this.crews) {
        if (mode === 'near') { if (c.men.size) all(c.view, c.seen, c, c.men.values()); }
        else for (const k of c.clients) all(k.view, k.userData.seen, c, [k.userData.p]);
      }
    }
    /** Seven bytes a ship, four times a second: enough to draw a sail far off. */
    horizon() {
      this.crews.forEach((c, i) => { const v = this.chartView, at = i * 7; v.setUint8(at, i); v.setInt16(at + 1, c.sim.x * 20); v.setInt16(at + 3, c.sim.z * 20); v.setUint8(at + 5, ((c.sim.heading / 6.2832 + 1) % 1) * 255); v.setUint8(at + 6, c.sim.sail * 255); });
      this.broadcastBytes('horizon', this.chart, {});
      tally.horizonBytes += this.chart.length;
    }
  };
}

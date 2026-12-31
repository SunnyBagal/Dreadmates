import { FOE_MEN, FRAME, ITEM, MEN, RAIDER, RAIDERS, RAIDER_POSTS, STATION, approach, sidestep, clamp, wrapAngle } from '@dreadmates/shared';
import { M } from '../timeline.ts';
import type { CrewMesh, CrewView } from './crew.ts';

const POSTS = RAIDER_POSTS(RAIDER);
/** Someone who has moved further than this in a frame was put there. He does not slide. */
const LEAP = 2.5;

/** Where one raider's men are and what they are at: at their posts from one synced byte, and from the timeline once they draw steel. */
export class RaiderCrew {
  /** The byte itself. See `MEN` in the shared rules. */
  bits: number = MEN.all;
  /** Seconds since each last fired or began a stroke. */
  readonly since = POSTS.map(() => 9);
  /** Struck just now: 1 at the blow, dying away. */
  readonly flinch = POSTS.map(() => 0);
  /** Whose blade is up, which stroke each is at, and who has begun one since anybody last looked. */
  readonly guards = POSTS.map(() => false);
  readonly cut = POSTS.map(() => 0);
  readonly began = POSTS.map(() => false);
  /** What each has gone to do about her side: 1 hammering, 2 at the pump. */
  readonly work = POSTS.map(() => 0);
  /** Who stands on our deck, placed in our ship's space, and whose head is down. */
  readonly over = POSTS.map(() => false);
  /** Who is at his captain's trick, or -1, and what his hands are at. */
  trick = -1; pose = 0;
  private low = POSTS.map(() => false);
  /** Seconds since one was thrown over the side, or below zero, and which way in her own space. */
  private flown = POSTS.map(() => -1); private way = POSTS.map(() => ({ x: 0, z: 0 }));
  private armed = POSTS.map(() => false);
  private blows = POSTS.map(() => -1);
  private at = POSTS.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  private yaw = POSTS.map(() => 0);
  private pace = POSTS.map(() => 0);
  /** The captain's musket: 3 in his hands, 4 levelled, 0 for none. */
  private gun = 0;
  /** Which raider's they are. */
  private id: number;
  constructor(id: number) { this.id = id; }
  /** Clean over the side, this way in the world, with her heading so. */
  overboard(i: number, dx: number, dz: number, heading: number): void { const s = Math.sin(heading), c = Math.cos(heading); this.flown[i] = 0; this.way[i].x = c * dx - s * dz; this.way[i].z = s * dx + c * dz; }
  /** `to` is the direction of our ship from hers, against her own heading. `v` is scratch and `T` the moment being shown. */
  update(crew: CrewMesh[], v: CrewView, wheel: number, to: number, t: number, T: Float64Array, dt: number): void {
    const side = this.bits & MEN.port ? 1 : -1, still = 1 - Math.exp(-dt * 8);
    crew.forEach((c, i) => {
      const post = POSTS[i], up = (this.bits >> i & 1) === 1, m = M.at + (this.id * FOE_MEN + i) * M.size, loose = T[m + M.loose] === 1, at = this.at[i];
      this.since[i] += dt;
      let walking = false, forward = 1, speed = 0;
      this.work[i] = up && loose ? T[m + M.work] : 0; if (this.work[i] > 2) this.work[i] = 0; if (!i) this.gun = up && T[m + M.work] > 2 ? T[m + M.work] : 0; this.armed[i] = up && loose && T[m + M.armed] === 1; this.guards[i] = up && loose && T[m + M.guard] === 1;
      const over = loose && T[m + M.over] === 1; if (over !== this.over[i]) {
        this.over[i] = over; at.x = T[m + M.x]; at.y = T[m + M.y]; at.z = T[m + M.z];
        // Another crew stands where the last one had a man on our deck: he starts at his post, and does not walk to it over the sea.
        if (!loose) { at.x = post.crosses ? post.x * side : post.x; at.y = post.y; at.z = post.z; }
      }
      this.low[i] = up && !loose && i > 0 && (this.bits & MEN.duck << (i - 1)) !== 0;
      if (loose) {
        const x = T[m + M.x], y = T[m + M.y], z = T[m + M.z], dx = x - at.x, dz = z - at.z, far = Math.hypot(dx, dz);
        // Where the server has him, with the last of a step out of his post eased away.
        const k = far > LEAP ? 1 : 1 - Math.exp(-dt * 30);
        at.x += dx * k; at.y += (y - at.y) * k; at.z += dz * k;
        if (up) this.yaw[i] += wrapAngle(T[m + M.yaw] - this.yaw[i]) * (1 - Math.exp(-dt * 22));
        if (far < LEAP) this.pace[i] += (far * k / Math.max(dt, 1e-3) - this.pace[i]) * (1 - Math.exp(-dt * 10));
        speed = up && this.pace[i] > 0.25 ? this.pace[i] : 0;
        forward = dx * Math.sin(this.yaw[i]) + dz * Math.cos(this.yaw[i]) < -0.002 ? -1 : 1;
        const blows = T[m + M.blows];
        if (up && blows !== this.blows[i] && this.blows[i] >= 0) { this.since[i] = 0; this.cut[i] = T[m + M.cut]; this.began[i] = true; }
        this.blows[i] = blows;
      } else {
        const goal = post.crosses ? post.x * side : post.x, off = goal - at.x, spot = post.z + sidestep(this.id, i, t), aside = spot - at.z;
        this.blows[i] = -1; walking = up && Math.abs(off) > 0.01;
        if (up) { at.x = approach(at.x, goal, RAIDERS.walk * dt); at.y = post.y; if (!this.low[i]) at.z = approach(at.z, spot, RAIDERS.walk * 0.6 * dt); }
        speed = walking ? RAIDERS.walk : up && !this.low[i] && Math.abs(aside) > 0.03 ? RAIDERS.walk * 0.6 : 0;
        const face = !post.crosses ? (this.gun ? to : 0) : walking ? Math.sign(off) * Math.PI / 2 : to;
        if (up) this.yaw[i] += wrapAngle(face - this.yaw[i]) * still;
      }
      c.group.position.set(at.x, at.y, at.z); c.group.rotation.set(0, this.yaw[i], 0);
      if (this.flown[i] >= 0) {
        // Up, over and heels first into the sea. He is not seen again until another stands in his place.
        const s = (this.flown[i] += dt);
        c.group.position.x += this.way[i].x * s * 7.5; c.group.position.z += this.way[i].z * s * 7.5; c.group.position.y += 6 * s - 7.5 * s * s;
        c.group.rotation.x = -s * 5.2; c.group.visible = c.group.position.y > -2.2;
        if (up && s > 1.5) { this.flown[i] = -1; c.group.visible = true; }
      }
      v.frame = FRAME.SHIP; v.grounded = true; v.forward = forward; v.speed = speed; v.time = t + i * 2; v.ctl = wheel; v.pitch = 0;
      v.station = !up ? STATION.DOWN : post.crosses || loose || this.gun || this.trick === i ? STATION.NONE : STATION.HELM;
      v.item = this.item(i); v.busy = up && this.trick === i ? this.pose : this.low[i] ? 7 : this.work[i] === 1 || this.work[i] === 2 ? 4 + this.work[i] : 0;
      v.aim = i > 0 ? (this.bits & MEN.aim << (i - 1)) !== 0 : this.gun === 4;
      v.blow = this.since[i]; v.cut = this.cut[i]; v.guard = this.guards[i] ? 1 : 0; v.raider = true;
      v.charge = this.armed[i] || v.aim ? 0 : clamp(this.since[i] / 2.5, 0, 1) % 1;
      c.animate(v, dt);
      const hit = (this.flinch[i] *= Math.exp(-dt * 7));
      c.recoil(up ? hit : 0);
    });
  }
  /** Is he on his feet, and still aboard one ship or the other? */
  stands(i: number): boolean { return (this.bits >> i & 1) === 1 && this.flown[i] < 0; }
  /** Where he stands, in her space. */
  place(i: number): { x: number; y: number; z: number } { return this.at[i]; }
  /** What each has in hand, for the mesh. */
  item(i: number): number { return !(this.bits >> i & 1) || this.work[i] || this.trick === i ? ITEM.HANDS : this.armed[i] ? ITEM.SWORD : POSTS[i].crosses || this.gun ? ITEM.RIFLE : ITEM.HANDS; }
}

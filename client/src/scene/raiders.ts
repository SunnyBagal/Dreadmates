import { FRAME, ITEM, MEN, RAIDER, RAIDERS, RAIDER_POSTS, STATION, approach, clamp, wrapAngle } from '@dreadmates/shared';
import type { CrewMesh, CrewView } from './crew.ts';

const POSTS = RAIDER_POSTS(RAIDER);

/** Where the raider's men are and what they are at, worked out from one synced byte. */
export class RaiderCrew {
  /** The byte itself. See `MEN` in the shared rules. */
  bits: number = MEN.all;
  /** Seconds since each last fired. */
  readonly since = POSTS.map(() => 9);
  /** Struck just now: 1 at the blow, dying away. */
  readonly flinch = POSTS.map(() => 0);
  private x = POSTS.map((p) => p.x);
  private yaw = POSTS.map(() => 0);
  /** `to` is the direction of our ship from hers, against her own heading. `v` is scratch. */
  update(crew: CrewMesh[], v: CrewView, wheel: number, to: number, t: number, dt: number): void {
    const side = this.bits & MEN.port ? 1 : -1, still = 1 - Math.exp(-dt * 8);
    crew.forEach((c, i) => {
      const post = POSTS[i], up = (this.bits >> i & 1) === 1, goal = post.crosses ? post.x * side : post.x, off = goal - this.x[i], walking = up && Math.abs(off) > 0.01;
      this.since[i] += dt;
      if (up) this.x[i] = approach(this.x[i], goal, RAIDERS.walk * dt);
      const face = !post.crosses ? 0 : walking ? Math.sign(off) * Math.PI / 2 : to;
      if (up) this.yaw[i] += wrapAngle(face - this.yaw[i]) * still;
      c.group.position.set(this.x[i], post.y, post.z); c.group.rotation.y = this.yaw[i];
      v.frame = FRAME.SHIP; v.grounded = true; v.forward = 1; v.speed = walking ? RAIDERS.walk : 0; v.time = t + i * 2; v.ctl = wheel; v.pitch = 0;
      v.station = !up ? STATION.DOWN : post.crosses ? STATION.NONE : STATION.HELM;
      v.item = up && post.crosses ? ITEM.RIFLE : ITEM.HANDS;
      v.aim = i > 0 && (this.bits & MEN.aim << (i - 1)) !== 0;
      v.blow = this.since[i];
      v.charge = v.aim ? 0 : clamp(this.since[i] / 2.5, 0, 1) % 1;
      c.animate(v, dt);
      const hit = (this.flinch[i] *= Math.exp(-dt * 7));
      c.recoil(up ? hit : 0);
    });
    v.item = ITEM.HANDS;
  }
  /** What each has in hand, for the mesh. */
  item(i: number): number { return POSTS[i].crosses && this.bits >> i & 1 ? ITEM.RIFLE : ITEM.HANDS; }
}
